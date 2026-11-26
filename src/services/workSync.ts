import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_WORKS } from '../data/initialWorks';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { WorkCategory, WorkPiece, WorkView } from '../types/work';

export const WORKSPACE_ID = 'laaroussi-studio';
export const SHARED_APP_URL =
  'https://ais-pre-mpbhxcb7d5acuziocor4lz-652434676181.europe-west2.run.app';

const MAX_IMAGE_CHARS = 420000;

const VALID_CATEGORIES = new Set<string>([
  WorkCategory.Chairs,
  WorkCategory.Tables,
  WorkCategory.Sofas,
  WorkCategory.Desks,
  WorkCategory.Storage,
  WorkCategory.Beds,
  WorkCategory.Lighting,
  WorkCategory.Decor,
]);

function sanitizeCategory(
  category: string
): Exclude<WorkCategory, WorkCategory.All> {
  if (VALID_CATEGORIES.has(category)) {
    return category as Exclude<WorkCategory, WorkCategory.All>;
  }
  return WorkCategory.Chairs;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 110);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export async function ensureFirestoreImageSize(imageUrl: string): Promise<string> {
  if (!imageUrl || !imageUrl.startsWith('data:') || imageUrl.length <= MAX_IMAGE_CHARS) {
    return imageUrl.slice(0, MAX_IMAGE_CHARS);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let maxDim = 960;
      let quality = 0.86;
      const isTransparent =
        imageUrl.startsWith('data:image/png') || imageUrl.startsWith('data:image/webp');

      for (let attempt = 0; attempt < 5; attempt++) {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, w, h);

        const candidate = isTransparent
          ? canvas.toDataURL('image/webp', quality)
          : canvas.toDataURL('image/jpeg', quality);

        if (candidate.length <= MAX_IMAGE_CHARS) {
          resolve(candidate);
          return;
        }
        maxDim = Math.round(maxDim * 0.78);
        quality = Math.max(0.5, quality - 0.1);
      }

      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 480, 480);
        resolve(canvas.toDataURL('image/jpeg', 0.72).slice(0, MAX_IMAGE_CHARS));
      } else {
        resolve(imageUrl.slice(0, MAX_IMAGE_CHARS));
      }
    };
    img.onerror = () => resolve(imageUrl.slice(0, MAX_IMAGE_CHARS));
    img.src = imageUrl;
  });
}

let seededAttempted = false;

export async function seedInitialWorksIfEmpty(user: User): Promise<void> {
  if (seededAttempted) return;
  seededAttempted = true;

  try {
    const q = query(
      collection(db, 'works'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const snap = await getDocs(q);
    if (!snap.empty) return;

    const batch = writeBatch(db);
    for (const item of INITIAL_WORKS) {
      const workRef = doc(db, 'works', item.id);
      batch.set(workRef, {
        workspaceId: WORKSPACE_ID,
        title: item.title.slice(0, 160),
        category: sanitizeCategory(item.category),
        furnitureType: (item.furnitureType || '').slice(0, 80),
        price: Math.max(0, Math.min(100000000, Math.round(item.price))),
        imageUrl: item.imageUrl.slice(0, 450000),
        dimensions: item.dimensions.slice(0, 120),
        materials: item.materials.slice(0, 200),
        notes: item.notes.slice(0, 1000),
        year: (item.year || '2026').slice(0, 16),
        createdByUid: user.uid,
        updatedByUid: user.uid,
        updatedByName: (user.displayName || user.email || 'Studio Member').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'works');
  }
}

export function subscribeToSharedWorks(
  user: User,
  onWorks: (works: WorkPiece[]) => void,
  onError: (error: Error) => void
): () => void {
  const path = 'works';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        void seedInitialWorksIfEmpty(user);
      }

      const items: WorkPiece[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: typeof d.title === 'string' ? d.title : 'Untitled Piece',
          category: sanitizeCategory(String(d.category || WorkCategory.Chairs)),
          furnitureType: typeof d.furnitureType === 'string' ? d.furnitureType : undefined,
          price: typeof d.price === 'number' ? d.price : 0,
          imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
          dimensions: typeof d.dimensions === 'string' ? d.dimensions : '',
          materials: typeof d.materials === 'string' ? d.materials : '',
          notes: typeof d.notes === 'string' ? d.notes : '',
          year: typeof d.year === 'string' ? d.year : '2026',
        };
      });

      onWorks(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToWorkViews(
  workId: string,
  onViews: (views: WorkView[]) => void
): () => void {
  const path = `works/${workId}/views`;
  const q = query(
    collection(db, 'works', workId, 'views'),
    where('workspaceId', '==', WORKSPACE_ID)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const views = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            label: typeof d.label === 'string' ? d.label : 'View',
            imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
            sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 0,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(({ id, label, imageUrl }) => ({ id, label, imageUrl }));

      onViews(views);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveSharedWork(
  work: WorkPiece,
  isExisting: boolean,
  user: User
): Promise<void> {
  const workId = sanitizeId(work.id, 'work');
  const workPath = `works/${workId}`;
  const compressedPrimary = await ensureFirestoreImageSize(work.imageUrl);
  const updaterName = (user.displayName || user.email || 'Coworker').slice(0, 120);

  const basePayload = {
    title: work.title.trim().slice(0, 160) || 'Untitled Piece',
    category: sanitizeCategory(work.category),
    furnitureType: (work.furnitureType || '').trim().slice(0, 80),
    price: Math.max(0, Math.min(100000000, Math.round(work.price || 0))),
    imageUrl: compressedPrimary,
    dimensions: (work.dimensions || '').trim().slice(0, 120),
    materials: (work.materials || '').trim().slice(0, 200),
    notes: (work.notes || '').trim().slice(0, 1000),
    year: (work.year || '2026').trim().slice(0, 16) || '2026',
    updatedByUid: user.uid,
    updatedByName: updaterName,
    updatedAt: serverTimestamp(),
  };

  try {
    const workRef = doc(db, 'works', workId);
    if (isExisting) {
      await updateDoc(workRef, basePayload);
    } else {
      await setDoc(workRef, {
        ...basePayload,
        workspaceId: WORKSPACE_ID,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      workPath
    );
  }

  // Sync subcollection views so all coworkers see every angle in real time
  const desiredViews =
    work.views && work.views.length > 0
      ? work.views
      : [{ id: 'view-front', label: 'Front', imageUrl: compressedPrimary }];

  const viewsCollectionPath = `works/${workId}/views`;
  try {
    const existingViewsSnap = await getDocs(
      query(
        collection(db, 'works', workId, 'views'),
        where('workspaceId', '==', WORKSPACE_ID)
      )
    );

    const existingIds = new Set(existingViewsSnap.docs.map((d) => d.id));
    const desiredIds = new Set<string>();

    for (let idx = 0; idx < desiredViews.length; idx++) {
      const view = desiredViews[idx];
      const viewId = sanitizeId(view.id, `view-${idx}`);
      desiredIds.add(viewId);
      const viewImg = await ensureFirestoreImageSize(view.imageUrl);
      const viewRef = doc(db, 'works', workId, 'views', viewId);

      if (existingIds.has(viewId)) {
        await updateDoc(viewRef, {
          label: (view.label || `View ${idx + 1}`).trim().slice(0, 60),
          imageUrl: viewImg,
          sortOrder: idx,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(viewRef, {
          workspaceId: WORKSPACE_ID,
          label: (view.label || `View ${idx + 1}`).trim().slice(0, 60),
          imageUrl: viewImg,
          sortOrder: idx,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const oldDoc of existingViewsSnap.docs) {
      if (!desiredIds.has(oldDoc.id)) {
        await deleteDoc(doc(db, 'works', workId, 'views', oldDoc.id));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, viewsCollectionPath);
  }
}

export async function deleteSharedWork(workId: string): Promise<void> {
  const safeId = sanitizeId(workId, 'work');
  try {
    const viewsSnap = await getDocs(
      query(
        collection(db, 'works', safeId, 'views'),
        where('workspaceId', '==', WORKSPACE_ID)
      )
    );
    for (const vDoc of viewsSnap.docs) {
      await deleteDoc(doc(db, 'works', safeId, 'views', vDoc.id));
    }
    await deleteDoc(doc(db, 'works', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `works/${safeId}`);
  }
}

export async function restoreSharedDefaultWorks(user: User): Promise<void> {
  try {
    const updaterName = (user.displayName || user.email || 'Studio Member').slice(0, 120);
    for (const item of INITIAL_WORKS) {
      const workRef = doc(db, 'works', item.id);
      await setDoc(workRef, {
        workspaceId: WORKSPACE_ID,
        title: item.title.slice(0, 160),
        category: sanitizeCategory(item.category),
        furnitureType: (item.furnitureType || '').slice(0, 80),
        price: Math.max(0, Math.min(100000000, Math.round(item.price))),
        imageUrl: item.imageUrl.slice(0, 450000),
        dimensions: item.dimensions.slice(0, 120),
        materials: item.materials.slice(0, 200),
        notes: item.notes.slice(0, 1000),
        year: (item.year || '2026').slice(0, 16),
        createdByUid: user.uid,
        updatedByUid: user.uid,
        updatedByName: updaterName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'works');
  }
}
