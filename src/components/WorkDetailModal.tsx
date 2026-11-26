import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FlipHorizontal2,
  Pencil,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CurrencyCode, WorkPiece, WorkView } from '../types/work';
import { auth } from '../firebase';
import { subscribeToWorkViews } from '../services/workSync';
import { formatWorkPrice } from '../utils/imageBackground';
import { StudioImageStage } from './StudioImageStage';

interface WorkDetailModalProps {
  work: WorkPiece | null;
  currency: CurrencyCode;
  onClose: () => void;
  onEdit: (work: WorkPiece) => void;
  onDelete: (id: string) => void;
}

export function WorkDetailModal({
  work,
  currency,
  onClose,
  onEdit,
  onDelete,
}: WorkDetailModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [activeViewIdx, setActiveViewIdx] = useState(0);
  const [mirrorView, setMirrorView] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [syncedViews, setSyncedViews] = useState<WorkView[]>([]);

  useEffect(() => {
    if (!work?.id || !auth.currentUser) {
      setSyncedViews([]);
      return;
    }
    const unsub = subscribeToWorkViews(work.id, (fetchedViews) => {
      setSyncedViews(fetchedViews);
    });
    return () => unsub();
  }, [work?.id]);

  const views =
    syncedViews.length > 0
      ? syncedViews
      : work?.views && work.views.length > 0
      ? work.views
      : work
      ? [{ id: 'primary', label: 'Studio View', imageUrl: work.imageUrl }]
      : [];

  useEffect(() => {
    setConfirmingDelete(false);
    setActiveViewIdx(0);
    setMirrorView(false);
    setZoomed(false);
  }, [work?.id]);

  useEffect(() => {
    if (!work) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (views.length > 1) {
        if (e.key === 'ArrowRight') {
          setActiveViewIdx((i) => (i + 1) % views.length);
        } else if (e.key === 'ArrowLeft') {
          setActiveViewIdx((i) => (i - 1 + views.length) % views.length);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [work, views.length, onClose]);

  if (!work || views.length === 0) return null;

  const safeIdx = activeViewIdx < views.length ? activeViewIdx : 0;
  const currentView = views[safeIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#141916]/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-detail-title"
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#141916]/10 shadow-2xl grid grid-cols-1 md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/90 border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141916]"
          aria-label="Close piece view"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left: All Views Interactive Studio Gallery */}
        <div className="p-4 sm:p-6 flex flex-col justify-between bg-white gap-3">
          <div className="relative w-full aspect-square rounded-2xl overflow-hidden">
            <StudioImageStage
              src={currentView.imageUrl}
              alt={`${work.title} — ${currentView.label}`}
              className="w-full h-full"
              imageClassName={`p-6 transition-transform duration-200 ${
                mirrorView ? '-scale-x-100' : ''
              } ${zoomed ? 'scale-125' : 'scale-100'}`}
            />

            {/* View label & Flip/Zoom overlay controls */}
            <div className="absolute top-3 left-3 z-20 px-3 py-1 rounded-full bg-white/85 backdrop-blur-xs text-xs font-medium text-[#141916]">
              {currentView.label}
            </div>

            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMirrorView((v) => !v)}
                className={`h-8 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1 border transition-colors ${
                  mirrorView
                    ? 'bg-[#141916] text-white border-[#141916]'
                    : 'bg-white/90 text-[#141916] border-[#141916]/10 hover:bg-white'
                }`}
                title="Flip angle left/right"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className={`h-8 w-8 rounded-full inline-flex items-center justify-center border transition-colors ${
                  zoomed
                    ? 'bg-[#141916] text-white border-[#141916]'
                    : 'bg-white/90 text-[#141916] border-[#141916]/10 hover:bg-white'
                }`}
                aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              </button>
            </div>

            {views.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveViewIdx((i) => (i - 1 + views.length) % views.length)
                  }
                  aria-label="Previous view"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveViewIdx((i) => (i + 1) % views.length)}
                  aria-label="Next view"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* All Views Thumbnail Selector */}
          {views.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {views.map((view, idx) => {
                const isActive = idx === safeIdx;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => setActiveViewIdx(idx)}
                    className={`group relative flex flex-col items-center shrink-0 rounded-xl p-1 border transition-all ${
                      isActive
                        ? 'border-[#141916] bg-white'
                        : 'border-transparent bg-white/60 hover:bg-white'
                    }`}
                  >
                    <StudioImageStage
                      src={view.imageUrl}
                      alt={view.label}
                      className="w-14 h-14 rounded-lg"
                      imageClassName="p-1"
                    />
                    <span className="mt-1 text-[10px] font-medium text-[#141916] max-w-[60px] truncate">
                      {view.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Reference information */}
        <div className="p-6 sm:p-10 flex flex-col justify-between border-t md:border-t-0 md:border-l border-[#141916]/[0.08]">
          <div>
            <div className="flex items-center gap-2 text-[13px] text-[#5b655e]">
              <span>{work.furnitureType || work.category}</span>
              <span aria-hidden="true">·</span>
              <span>{work.category}</span>
              <span aria-hidden="true">·</span>
              <span>Archive {work.year}</span>
            </div>

            <h2
              id="work-detail-title"
              className="mt-2 text-2xl sm:text-3xl font-semibold text-[#141916] tracking-tight"
            >
              {work.title}
            </h2>

            <p className="mt-3 text-3xl font-bold text-[#141916] tabular-nums tracking-tight">
              {formatWorkPrice(work.price, currency)}
            </p>

            {work.notes && (
              <p className="mt-5 text-[15px] leading-relaxed text-[#464f49]">
                {work.notes}
              </p>
            )}

            <dl className="mt-6 pt-6 border-t border-[#141916]/[0.08] space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#5b655e] shrink-0">Materials</dt>
                <dd className="text-[#141916] font-medium text-right">
                  {work.materials || 'Custom studio finish'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#5b655e] shrink-0">Dimensions</dt>
                <dd className="text-[#141916] font-medium tabular-nums text-right">
                  {work.dimensions || 'Made to order'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#5b655e] shrink-0">Studio Views</dt>
                <dd className="text-[#141916] font-medium tabular-nums text-right">
                  {views.length} {views.length === 1 ? 'angle' : 'angles'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Office management actions */}
          <div className="mt-8 pt-6 border-t border-[#141916]/[0.08] flex flex-wrap items-center justify-between gap-3">
            {!confirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(work)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#141916] text-white hover:bg-[#27302a] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141916]"
                >
                  <Pencil className="w-4 h-4" />
                  Edit / Add Views
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-[#5b655e] hover:text-[#b42318] hover:bg-[#fef3f2] transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove
                </button>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3 bg-[#fef3f2] border border-[#fecdca] rounded-xl px-4 py-2.5">
                <span className="text-xs font-medium text-[#b42318]">
                  Remove this piece from catalog?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-1.5 text-xs font-medium text-[#464f49] hover:text-[#141916] rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(work.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-[#b42318] text-white rounded-lg hover:bg-[#912018]"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
