import { ChangeEvent, FormEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_FURNITURE_TYPES,
  inferCategoryFromFurnitureType,
} from '../data/furnitureDirectory';
import { auth } from '../firebase';
import { subscribeToWorkViews } from '../services/workSync';
import { WorkCategory, WorkPiece, WorkView } from '../types/work';
import {
  SegmentationHint,
  analyzeUploadedFurniture,
  buildIsolatedFurnitureCutout,
  transformCutoutView,
} from '../utils/imageBackground';

interface WorkFormModalProps {
  isOpen: boolean;
  editingWork: WorkPiece | null;
  presetFurnitureType?: string;
  onClose: () => void;
  onSave: (work: WorkPiece) => Promise<void> | void;
}

interface ViewSlotDraft {
  id: string;
  label: string;
  rawImageUrl: string;
  previewImageUrl: string;
  hint: SegmentationHint | null;
  edgeTightness: number;
  bgRemoved: boolean;
  history: string[];
}

const DEFAULT_VIEW_LABELS = ['Front', '3/4 Angle', 'Side', 'Back', 'Detail'];

const EDITABLE_CATEGORIES: Exclude<WorkCategory, WorkCategory.All>[] = [
  WorkCategory.Chairs,
  WorkCategory.Tables,
  WorkCategory.Sofas,
  WorkCategory.Desks,
  WorkCategory.Storage,
  WorkCategory.Beds,
  WorkCategory.Lighting,
  WorkCategory.Decor,
];

function downscaleOnlyIfHuge(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
      if (Math.max(img.width, img.height) <= maxDim && dataUrl.length < 1_000_000) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const isPng = dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
      if (isPng) {
        const webp = canvas.toDataURL('image/webp', 0.9);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'));
      } else {
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function createInitialSlots(editingWork: WorkPiece | null): {
  slots: ViewSlotDraft[];
  activeId: string;
  primaryId: string;
} {
  if (editingWork) {
    const existingViews: WorkView[] =
      editingWork.views && editingWork.views.length > 0
        ? editingWork.views
        : [
            {
              id: 'view-front',
              label: 'Front',
              imageUrl: editingWork.imageUrl,
            },
          ];

    const slots: ViewSlotDraft[] = existingViews.map((v, idx) => ({
      id: v.id || `view-${idx}`,
      label: v.label || `View ${idx + 1}`,
      rawImageUrl: v.imageUrl,
      previewImageUrl: v.imageUrl,
      hint: null,
      edgeTightness: 36,
      bgRemoved: false,
      history: [],
    }));

    for (const defaultLabel of DEFAULT_VIEW_LABELS) {
      const hasLabel = slots.some(
        (s) => s.label.toLowerCase() === defaultLabel.toLowerCase()
      );
      if (!hasLabel && slots.length < 5) {
        slots.push({
          id: `view-slot-${defaultLabel.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now()}-${slots.length}`,
          label: defaultLabel,
          rawImageUrl: '',
          previewImageUrl: '',
          hint: null,
          edgeTightness: 36,
          bgRemoved: false,
          history: [],
        });
      }
    }

    const primaryMatch =
      slots.find((s) => s.previewImageUrl === editingWork.imageUrl) || slots[0];

    return {
      slots,
      activeId: primaryMatch.id,
      primaryId: primaryMatch.id,
    };
  }

  const slots: ViewSlotDraft[] = DEFAULT_VIEW_LABELS.map((label, idx) => ({
    id: `view-init-${idx}`,
    label,
    rawImageUrl: '',
    previewImageUrl: '',
    hint: null,
    edgeTightness: 36,
    bgRemoved: false,
    history: [],
  }));

  return {
    slots,
    activeId: slots[0].id,
    primaryId: slots[0].id,
  };
}

export function WorkFormModal({
  isOpen,
  editingWork,
  presetFurnitureType,
  onClose,
  onSave,
}: WorkFormModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<WorkCategory, WorkCategory.All>>(
    WorkCategory.Chairs
  );
  const [furnitureType, setFurnitureType] = useState('Chair');
  const [price, setPrice] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [materials, setMaterials] = useState('');
  const [notes, setNotes] = useState('');
  const [year, setYear] = useState('2026');

  const [viewSlots, setViewSlots] = useState<ViewSlotDraft[]>([]);
  const [activeSlotId, setActiveSlotId] = useState('');
  const [primarySlotId, setPrimarySlotId] = useState('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Interactive Touch-up Eraser Brush state
  const [eraserActive, setEraserActive] = useState(false);
  const [brushSize, setBrushSize] = useState(26);
  const isDrawingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setEraserActive(false);
    setIsProcessing(false);
    setIsSaving(false);
    setFormError('');

    const { slots, activeId, primaryId } = createInitialSlots(editingWork);
    setViewSlots(slots);
    setActiveSlotId(activeId);
    setPrimarySlotId(primaryId);

    if (editingWork) {
      setTitle(editingWork.title);
      setCategory(editingWork.category);
      setFurnitureType(editingWork.furnitureType || '');
      setPrice(String(editingWork.price));
      setDimensions(editingWork.dimensions);
      setMaterials(editingWork.materials);
      setNotes(editingWork.notes);
      setYear(editingWork.year || '2026');
    } else {
      const initialType = presetFurnitureType?.trim() || 'Chair';
      setTitle('');
      setFurnitureType(initialType);
      setCategory(inferCategoryFromFurnitureType(initialType));
      setPrice('');
      setDimensions('');
      setMaterials('');
      setNotes('');
      setYear('2026');
    }
  }, [isOpen, editingWork, presetFurnitureType]);

  // Load any stored multi-angle views from Firestore when editing
  useEffect(() => {
    if (!isOpen || !editingWork?.id || !auth.currentUser) return;
    const unsub = subscribeToWorkViews(editingWork.id, (fetchedViews) => {
      if (fetchedViews.length === 0) return;
      const merged: ViewSlotDraft[] = fetchedViews.map((v, idx) => ({
        id: v.id || `view-${idx}`,
        label: v.label || `View ${idx + 1}`,
        rawImageUrl: v.imageUrl,
        previewImageUrl: v.imageUrl,
        hint: null,
        edgeTightness: 36,
        bgRemoved: false,
        history: [],
      }));
      for (const defaultLabel of DEFAULT_VIEW_LABELS) {
        const hasLabel = merged.some(
          (s) => s.label.toLowerCase() === defaultLabel.toLowerCase()
        );
        if (!hasLabel && merged.length < 5) {
          merged.push({
            id: `view-slot-${defaultLabel.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${merged.length}`,
            label: defaultLabel,
            rawImageUrl: '',
            previewImageUrl: '',
            hint: null,
            edgeTightness: 36,
            bgRemoved: false,
            history: [],
          });
        }
      }
      setViewSlots(merged);
      setActiveSlotId(merged[0].id);
      setPrimarySlotId(merged[0].id);
    });
    return () => unsub();
  }, [isOpen, editingWork?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeSlot = viewSlots.find((s) => s.id === activeSlotId) || viewSlots[0];

  useEffect(() => {
    if (!eraserActive || !activeSlot?.previewImageUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = img.width || 680;
      canvas.height = img.height || 680;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = activeSlot.previewImageUrl;
  }, [eraserActive, activeSlot?.id, activeSlot?.previewImageUrl]);

  if (!isOpen || !activeSlot) return null;

  const updateSlot = (slotId: string, updater: (prev: ViewSlotDraft) => ViewSlotDraft) => {
    setViewSlots((prev) => prev.map((s) => (s.id === slotId ? updater(s) : s)));
  };

  // Keep uploaded photo exactly as added
  const processSingleFile = (file: File, targetSlotId: string) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const cleanOriginal = await downscaleOnlyIfHuge(reader.result);

      updateSlot(targetSlotId, (s) => ({
        ...s,
        rawImageUrl: cleanOriginal,
        previewImageUrl: cleanOriginal,
        hint: null,
        bgRemoved: false,
        history: [],
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const validFiles = files.filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      setFormError('Please select valid image files (PNG, JPG, or WebP).');
      return;
    }

    setFormError('');
    setEraserActive(false);

    processSingleFile(validFiles[0], activeSlot.id);

    if (validFiles.length > 1) {
      const extraFiles = validFiles.slice(1);
      const emptySlots = viewSlots.filter(
        (s) => s.id !== activeSlot.id && !s.previewImageUrl
      );

      extraFiles.forEach((extraFile, idx) => {
        if (idx < emptySlots.length) {
          processSingleFile(extraFile, emptySlots[idx].id);
        } else {
          const newId = `view-extra-${Date.now()}-${idx}`;
          const newSlot: ViewSlotDraft = {
            id: newId,
            label: `Angle ${viewSlots.length + idx + 1}`,
            rawImageUrl: '',
            previewImageUrl: '',
            hint: null,
            edgeTightness: 36,
            bgRemoved: false,
            history: [],
          };
          setViewSlots((prev) => [...prev, newSlot]);
          processSingleFile(extraFile, newId);
        }
      });
    }

    if (!viewSlots.find((s) => s.id === primarySlotId)?.previewImageUrl) {
      setPrimarySlotId(activeSlot.id);
    }

    e.target.value = '';
  };

  const handleAddViewSlot = () => {
    const newId = `view-custom-${Date.now()}`;
    const nextNum = viewSlots.length + 1;
    const newSlot: ViewSlotDraft = {
      id: newId,
      label: `Angle ${nextNum}`,
      rawImageUrl: '',
      previewImageUrl: '',
      hint: null,
      edgeTightness: 36,
      bgRemoved: false,
      history: [],
    };
    setViewSlots((prev) => [...prev, newSlot]);
    setActiveSlotId(newId);
    setEraserActive(false);
  };

  const handleRemoveSlotImage = (slotId: string) => {
    updateSlot(slotId, (s) => ({
      ...s,
      rawImageUrl: '',
      previewImageUrl: '',
      hint: null,
      bgRemoved: false,
      history: [],
    }));
    if (primarySlotId === slotId) {
      const fallback = viewSlots.find(
        (s) => s.id !== slotId && Boolean(s.previewImageUrl)
      );
      if (fallback) setPrimarySlotId(fallback.id);
    }
    setEraserActive(false);
  };

  const handleOptionalRemoveBg = async () => {
    if (!activeSlot.rawImageUrl) return;
    setIsProcessing(true);
    try {
      const hint = activeSlot.hint ?? (await analyzeUploadedFurniture(activeSlot.rawImageUrl));
      const isolated = await buildIsolatedFurnitureCutout(activeSlot.rawImageUrl, {
        hint,
        edgeTightness: activeSlot.edgeTightness,
      });
      updateSlot(activeSlot.id, (s) => ({
        ...s,
        hint,
        bgRemoved: true,
        history: [...s.history.slice(-8), s.previewImageUrl],
        previewImageUrl: isolated,
      }));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTightnessChange = async (newVal: number) => {
    updateSlot(activeSlot.id, (s) => ({ ...s, edgeTightness: newVal }));
    if (activeSlot.bgRemoved && activeSlot.rawImageUrl) {
      setIsProcessing(true);
      try {
        const isolated = await buildIsolatedFurnitureCutout(activeSlot.rawImageUrl, {
          hint: activeSlot.hint,
          edgeTightness: newVal,
        });
        updateSlot(activeSlot.id, (s) => ({
          ...s,
          previewImageUrl: isolated,
        }));
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const handleResetToOriginal = () => {
    if (!activeSlot.rawImageUrl) return;
    setEraserActive(false);
    updateSlot(activeSlot.id, (s) => ({
      ...s,
      previewImageUrl: s.rawImageUrl,
      bgRemoved: false,
      history: [],
    }));
  };

  const handleTransformActive = async (opts: {
    flipX?: boolean;
    rotateDeg?: number;
    zoom?: number;
  }) => {
    if (!activeSlot.previewImageUrl) return;
    setIsProcessing(true);
    try {
      const transformed = await transformCutoutView(activeSlot.previewImageUrl, opts);
      updateSlot(activeSlot.id, (s) => ({
        ...s,
        history: [...s.history.slice(-8), s.previewImageUrl],
        previewImageUrl: transformed,
      }));
    } finally {
      setIsProcessing(false);
    }
  };

  const eraseAtPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, brushSize * scaleX * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!eraserActive || !canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const snapshot = canvasRef.current.toDataURL('image/png');
    updateSlot(activeSlot.id, (s) => ({
      ...s,
      history: [...s.history.slice(-8), snapshot],
    }));
    isDrawingRef.current = true;
    eraseAtPoint(e);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !eraserActive) return;
    eraseAtPoint(e);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !canvasRef.current) return;
    isDrawingRef.current = false;
    const webp = canvasRef.current.toDataURL('image/webp', 0.9);
    const nextUrl = webp.startsWith('data:image/webp')
      ? webp
      : canvasRef.current.toDataURL('image/png');
    updateSlot(activeSlot.id, (s) => ({ ...s, previewImageUrl: nextUrl }));
  };

  const handleUndoActive = () => {
    if (activeSlot.history.length === 0) return;
    const previous = activeSlot.history[activeSlot.history.length - 1];
    updateSlot(activeSlot.id, (s) => ({
      ...s,
      previewImageUrl: previous,
      history: s.history.slice(0, -1),
    }));
  };

  const handleFurnitureTypeChange = (val: string) => {
    setFurnitureType(val);
    const matched = ALL_FURNITURE_TYPES.find(
      (t) => t.toLowerCase() === val.trim().toLowerCase()
    );
    if (matched) {
      setCategory(inferCategoryFromFurnitureType(matched));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const numericPrice = Number(price);

    const populatedSlots = viewSlots.filter((s) => Boolean(s.previewImageUrl));
    if (!trimmedTitle) {
      setFormError('Please enter a name for this work piece.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || price.trim() === '') {
      setFormError('Please enter a valid reference price.');
      return;
    }
    if (populatedSlots.length === 0) {
      setFormError('Please upload at least one furniture photo.');
      return;
    }

    const primarySlot =
      populatedSlots.find((s) => s.id === primarySlotId) || populatedSlots[0];

    const orderedViews: WorkView[] = [
      {
        id: primarySlot.id,
        label: primarySlot.label.trim() || 'Front',
        imageUrl: primarySlot.previewImageUrl,
      },
      ...populatedSlots
        .filter((s) => s.id !== primarySlot.id)
        .map((s, idx) => ({
          id: s.id,
          label: s.label.trim() || `View ${idx + 2}`,
          imageUrl: s.previewImageUrl,
        })),
    ];

    setIsSaving(true);
    setFormError('');
    try {
      await onSave({
        id: editingWork ? editingWork.id : `work-custom-${Date.now()}`,
        title: trimmedTitle,
        category,
        furnitureType: furnitureType.trim() || undefined,
        price: Math.round(numericPrice),
        imageUrl: primarySlot.previewImageUrl,
        views: orderedViews,
        dimensions: dimensions.trim(),
        materials: materials.trim(),
        notes: notes.trim(),
        year: year.trim() || '2026',
        isCustom: editingWork ? editingWork.isCustom : true,
      });
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save to shared team workspace.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const uploadedCount = viewSlots.filter((s) => Boolean(s.previewImageUrl)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#141916]/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-form-title"
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#141916]/10 shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#141916]/[0.08]">
          <div>
            <h2 id="work-form-title" className="text-xl font-semibold text-[#141916]">
              {editingWork ? 'Edit Furniture & Views' : 'Add Furniture — All Views'}
            </h2>
            <p className="mt-1 text-sm text-[#5b655e]">
              Upload photos from any angle — kept exactly as added unless you choose to adjust or remove background.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Multi-View Switcher, Clean Empty Preview & Optional Angle Adjustments */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#141916]">
                Furniture Views ({uploadedCount} added)
              </span>
              <button
                type="button"
                onClick={handleAddViewSlot}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#141916] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Angle
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2">
              {viewSlots.map((slot) => {
                const isActive = slot.id === activeSlot.id;
                const hasImg = Boolean(slot.previewImageUrl);
                const isPrimary = slot.id === primarySlotId && hasImg;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setActiveSlotId(slot.id);
                      setEraserActive(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#141916] text-white'
                        : hasImg
                        ? 'bg-[#f4f5f4] text-[#141916] hover:bg-[#e8eae8]'
                        : 'bg-white text-[#5b655e] border border-[#141916]/10 hover:text-[#141916]'
                    }`}
                  >
                    <span>{slot.label}</span>
                    {hasImg && (
                      <Check
                        className={`w-3 h-3 ${
                          isPrimary
                            ? isActive
                              ? 'text-[#e5c78d]'
                              : 'text-[#141916]'
                            : 'opacity-70'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Clean Empty Preview Box */}
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden border border-[#141916]/10 bg-white">
              {!activeSlot.previewImageUrl ? (
                <label className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center p-6 cursor-pointer hover:bg-[#fafafa] transition-colors">
                  <div className="w-12 h-12 rounded-full bg-[#f4f5f4] flex items-center justify-center mb-3">
                    <ImagePlus className="w-6 h-6 text-[#141916] stroke-[1.6]" />
                  </div>
                  <span className="text-sm font-semibold text-[#141916]">
                    Upload {activeSlot.label} View
                  </span>
                  <span className="mt-1 text-xs text-[#5b655e] max-w-[230px]">
                    Select one or multiple angle photos — kept exactly as added
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              ) : eraserActive ? (
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="relative z-10 w-full h-full object-contain cursor-crosshair touch-none"
                />
              ) : (
                <img
                  src={activeSlot.previewImageUrl}
                  alt={`${activeSlot.label} view preview`}
                  className={`relative z-10 w-full h-full object-contain p-3 transition-opacity ${
                    isProcessing ? 'opacity-45' : 'opacity-100'
                  }`}
                />
              )}

              {isProcessing && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[2px] text-center px-4">
                  <Loader2 className="w-6 h-6 animate-spin text-[#141916] mb-2" />
                  <span className="text-xs font-semibold text-[#141916]">
                    Updating view...
                  </span>
                </div>
              )}
            </div>

            {activeSlot.previewImageUrl && (
              <div className="mt-3 p-3.5 rounded-xl bg-[#f8f9f8] border border-[#141916]/[0.06] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={activeSlot.label}
                      onChange={(e) =>
                        updateSlot(activeSlot.id, (s) => ({
                          ...s,
                          label: e.target.value,
                        }))
                      }
                      aria-label="View angle label"
                      className="w-28 px-2.5 py-1 rounded-lg bg-white border border-[#141916]/15 text-xs font-medium text-[#141916] focus:outline-none focus:border-[#141916]"
                    />

                    <button
                      type="button"
                      onClick={() => setPrimarySlotId(activeSlot.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        primarySlotId === activeSlot.id
                          ? 'bg-[#141916] text-white'
                          : 'bg-white border border-[#141916]/10 text-[#464f49] hover:text-[#141916]'
                      }`}
                    >
                      {primarySlotId === activeSlot.id ? 'Main Card View' : 'Set as Main'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-[#141916] underline underline-offset-4 cursor-pointer hover:text-[#464f49]">
                      Replace
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveSlotImage(activeSlot.id)}
                      className="p-1 text-[#5b655e] hover:text-[#b42318]"
                      title="Remove this view photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Orientation & Optional Background Removal Tools */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#141916]/[0.06]">
                  <button
                    type="button"
                    onClick={() => void handleTransformActive({ flipX: true })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                    title="Flip view left/right"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    Flip
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTransformActive({ rotateDeg: 90 })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                    title="Rotate 90 degrees"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotate
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTransformActive({ zoom: 0.88 })}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTransformActive({ zoom: 1.14 })}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOptionalRemoveBg()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                    title="Optional: strip background"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Cutout
                  </button>
                  <button
                    type="button"
                    onClick={() => setEraserActive((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      eraserActive
                        ? 'bg-[#141916] text-white'
                        : 'bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    {eraserActive ? 'Done' : 'Erase'}
                  </button>
                  {activeSlot.history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndoActive}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#141916] hover:bg-[#f1f2f1]"
                      title="Undo last edit"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {activeSlot.rawImageUrl &&
                    activeSlot.previewImageUrl !== activeSlot.rawImageUrl && (
                      <button
                        type="button"
                        onClick={handleResetToOriginal}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#141916]/10 text-[#5b655e] hover:text-[#141916]"
                        title="Keep exact original uploaded photo"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                </div>

                {activeSlot.bgRemoved && activeSlot.rawImageUrl && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-[#5b655e] mb-1">
                      <span className="font-medium text-[#141916]">Cutout Tightness</span>
                      <span className="tabular-nums">{activeSlot.edgeTightness}</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={72}
                      value={activeSlot.edgeTightness}
                      onChange={(e) => void handleTightnessChange(Number(e.target.value))}
                      className="w-full accent-[#141916]"
                    />
                  </div>
                )}

                {eraserActive && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-[#5b655e] mb-1">
                      <span>Brush Size — drag over spots to erase</span>
                      <span className="tabular-nums">{brushSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={60}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-[#141916]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Metadata Fields */}
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label htmlFor="work-title" className="block text-xs font-semibold text-[#141916] mb-1.5">
                Piece Name
              </label>
              <input
                id="work-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Laaroussi Carved Cedar Armchair"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="work-furniture-type" className="block text-xs font-semibold text-[#141916] mb-1.5">
                  Furniture Type (A–W)
                </label>
                <input
                  id="work-furniture-type"
                  type="text"
                  list="furniture-type-options"
                  value={furnitureType}
                  onChange={(e) => handleFurnitureTypeChange(e.target.value)}
                  placeholder="e.g., Armchair, Credenza..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]"
                />
                <datalist id="furniture-type-options">
                  {ALL_FURNITURE_TYPES.map((typeName) => (
                    <option key={typeName} value={typeName} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="work-category" className="block text-xs font-semibold text-[#141916] mb-1.5">
                  Category
                </label>
                <select
                  id="work-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as Exclude<WorkCategory, WorkCategory.All>)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] bg-white focus:outline-none focus:border-[#141916]"
                >
                  {EDITABLE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="work-price" className="block text-xs font-semibold text-[#141916] mb-1.5">
                  Reference Price
                </label>
                <input
                  id="work-price"
                  type="number"
                  min={0}
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="450"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] tabular-nums placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]"
                />
              </div>

              <div>
                <label htmlFor="work-dimensions" className="block text-xs font-semibold text-[#141916] mb-1.5">
                  Dimensions
                </label>
                <input
                  id="work-dimensions"
                  type="text"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="120 × 60 × 75 cm"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] tabular-nums placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="work-materials" className="block text-xs font-semibold text-[#141916] mb-1.5">
                Materials
              </label>
              <input
                id="work-materials"
                type="text"
                value={materials}
                onChange={(e) => setMaterials(e.target.value)}
                placeholder="Solid Cedar · Handwoven Wool"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]"
              />
            </div>

            <div>
              <label htmlFor="work-notes" className="block text-xs font-semibold text-[#141916] mb-1.5">
                Studio Notes
              </label>
              <textarea
                id="work-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Craftsmanship details, finish options, or room placement notes..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#141916]/15 text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916] resize-none"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-[#b42318]" role="alert">
                {formError}
              </p>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#464f49] hover:text-[#141916] hover:bg-[#f4f5f4] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing || isSaving}
                className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#141916] text-white hover:bg-[#27302a] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isSaving
                  ? 'Syncing...'
                  : editingWork
                  ? 'Save Changes'
                  : 'Save Furniture'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
