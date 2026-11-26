import { CurrencyCode } from '../types/work';

export interface SegmentationHint {
  title?: string;
  furnitureType?: string;
  materials?: string;
  boundingBox?: { ymin: number; xmin: number; ymax: number; xmax: number };
  polygon?: Array<{ x: number; y: number }>;
  backgroundPoints?: Array<{ x: number; y: number }>;
}

const cutoutCache = new Map<string, string>();

export function formatWorkPrice(amount: number, currency: CurrencyCode): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (currency === CurrencyCode.EUR) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(safeAmount);
  }

  if (currency === CurrencyCode.MAD) {
    return `${new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
    }).format(safeAmount)} DH`;
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = src;
  });
}

function canvasToTransparentUrl(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.92);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/png');
}

/**
 * Converts a studio photo on a white background into a clean transparent cutout
 * while protecting bright white/ivory furniture interiors and preserving soft
 * natural contact shadows so it blends realistically onto STUDIO_BACKDROP_URL.
 */
export async function extractStudioWhiteCutout(imageUrl: string): Promise<string> {
  if (!imageUrl) return imageUrl;
  if (
    imageUrl.startsWith('data:image/png') ||
    imageUrl.startsWith('data:image/webp')
  ) {
    return imageUrl;
  }

  const cached = cutoutCache.get(imageUrl);
  if (cached) return cached;

  const img = await loadImage(imageUrl);
  const maxDim = 760;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageUrl;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Edge-seeded BFS through neutral light background pixels
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const p = idx * 4;
    const r = d[p];
    const g = d[p + 1];
    const b = d[p + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    return lum >= 218 && chroma <= 24;
  };

  const trySeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (!visited[idx] && isBgPixel(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;

    const p = idx * 4;
    const lumCur = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];

    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];

    for (let n = 0; n < 4; n++) {
      const nIdx = neighbors[n];
      if (nIdx < 0 || visited[nIdx]) continue;

      const np = nIdx * 4;
      const r = d[np];
      const g = d[np + 1];
      const b = d[np + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      // Stop if we hit a sharp darker object boundary (protects bright ivory sofas/cushions)
      if (lum >= 224 && chroma <= 22 && Math.abs(lum - lumCur) <= 26) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      } else if (lum >= 198 && chroma <= 16 && lumCur >= 210 && Math.abs(lum - lumCur) <= 18) {
        // Walk gently across soft neutral studio contact shadows
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  for (let idx = 0; idx < w * h; idx++) {
    if (!visited[idx]) continue;
    const p = idx * 4;
    const r = d[p];
    const g = d[p + 1];
    const b = d[p + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    if (lum >= 246) {
      d[p + 3] = 0;
    } else {
      // Preserve soft neutral studio floor shadows as translucent dark tint
      const shadowStrength = Math.max(0, Math.min(1, (246 - lum) / 56));
      d[p] = 28;
      d[p + 1] = 22;
      d[p + 2] = 18;
      d[p + 3] = Math.round(shadowStrength * 90);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const resultUrl = canvasToTransparentUrl(canvas);
  cutoutCache.set(imageUrl, resultUrl);
  return resultUrl;
}

/**
 * Resizes an uploaded image to a clean JPEG base64 payload for server analysis.
 */
export async function prepareUploadForAnalysis(dataUrl: string): Promise<{
  resizedDataUrl: string;
  base64: string;
  mimeType: string;
}> {
  const img = await loadImage(dataUrl);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const [, base64 = ''] = dataUrl.split(',');
    return { resizedDataUrl: dataUrl, base64, mimeType: 'image/jpeg' };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const resizedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const base64 = resizedDataUrl.split(',')[1] ?? '';
  return { resizedDataUrl, base64, mimeType: 'image/jpeg' };
}

/**
 * Requests server-side furniture subject isolation metadata (polygon + gap points + metadata).
 */
export async function analyzeUploadedFurniture(
  dataUrl: string
): Promise<SegmentationHint | null> {
  try {
    const { base64, mimeType } = await prepareUploadForAnalysis(dataUrl);
    const res = await fetch('/api/isolate-furniture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { fallback?: boolean; data?: SegmentationHint };
    if (json.fallback || !json.data) return null;
    return json.data;
  } catch {
    return null;
  }
}

function pointInPolygon(x: number, y: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Isolates ONLY the main furniture piece onto a transparent background with a soft
 * studio shadow, using AI polygon/gap hints when available plus local color-edge cleanup.
 */
export async function buildIsolatedFurnitureCutout(
  sourceDataUrl: string,
  options: {
    hint?: SegmentationHint | null;
    edgeTightness: number; // 15..75
  }
): Promise<string> {
  const img = await loadImage(sourceDataUrl);
  const maxDim = 760;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceDataUrl;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const hint = options.hint;
  const hasPolygon = Boolean(hint?.polygon && hint.polygon.length >= 4);

  // Convert normalized 0..1000 polygon into pixel coords
  const pixelPoly = hasPolygon
    ? hint!.polygon!.map((pt) => ({
        x: (pt.x / 1000) * w,
        y: (pt.y / 1000) * h,
      }))
    : [];

  // Mask of pixels marked as background (1 = remove, 0 = keep)
  const bgMask = new Uint8Array(w * h);

  if (hasPolygon) {
    // 1. Everything outside the polygon is immediately marked background (removes clutter/other objects)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!pointInPolygon(x + 0.5, y + 0.5, pixelPoly)) {
          bgMask[y * w + x] = 1;
        }
      }
    }
  } else if (hint?.boundingBox) {
    const ymin = (hint.boundingBox.ymin / 1000) * h;
    const xmin = (hint.boundingBox.xmin / 1000) * w;
    const ymax = (hint.boundingBox.ymax / 1000) * h;
    const xmax = (hint.boundingBox.xmax / 1000) * w;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x < xmin || x > xmax || y < ymin || y > ymax) {
          bgMask[y * w + x] = 1;
        }
      }
    }
  }

  // 2. Flood-fill background pockets along the boundary & inside open gaps (e.g. between legs)
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const visited = new Uint8Array(w * h);

  // Seed from pixels adjacent to masked outer region (or image borders if no polygon)
  if (hasPolygon || hint?.boundingBox) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (bgMask[idx] === 1) {
          visited[idx] = 1;
          // Check neighbors that are inside the polygon
          const nbs = [idx - 1, idx + 1, idx - w, idx + w];
          for (const n of nbs) {
            if (bgMask[n] === 0 && !visited[n]) {
              visited[n] = 1;
              queue[tail++] = n;
            }
          }
        }
      }
    }
  } else {
    for (let x = 0; x < w; x++) {
      const top = x;
      const bot = (h - 1) * w + x;
      visited[top] = 1;
      bgMask[top] = 1;
      queue[tail++] = top;
      if (!visited[bot]) {
        visited[bot] = 1;
        bgMask[bot] = 1;
        queue[tail++] = bot;
      }
    }
    for (let y = 0; y < h; y++) {
      const left = y * w;
      const right = y * w + (w - 1);
      if (!visited[left]) {
        visited[left] = 1;
        bgMask[left] = 1;
        queue[tail++] = left;
      }
      if (!visited[right]) {
        visited[right] = 1;
        bgMask[right] = 1;
        queue[tail++] = right;
      }
    }
  }

  // Also seed from explicit interior backgroundPoints (e.g., between chair legs)
  if (hint?.backgroundPoints) {
    for (const pt of hint.backgroundPoints) {
      const px = Math.max(0, Math.min(w - 1, Math.round((pt.x / 1000) * w)));
      const py = Math.max(0, Math.min(h - 1, Math.round((pt.y / 1000) * h)));
      const idx = py * w + px;
      if (!visited[idx]) {
        visited[idx] = 1;
        bgMask[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }

  // Sample average border background color for fallback stability
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sampleCount = 0;
  for (let i = 0; i < tail; i++) {
    const p = queue[i] * 4;
    sumR += d[p];
    sumG += d[p + 1];
    sumB += d[p + 2];
    sampleCount++;
  }
  const refR = sampleCount ? sumR / sampleCount : 240;
  const refG = sampleCount ? sumG / sampleCount : 240;
  const refB = sampleCount ? sumB / sampleCount : 240;

  // Color distance tolerance controlled by edgeTightness slider
  const stepTol = Math.max(12, Math.min(58, options.edgeTightness * 0.72));
  const refTol = Math.max(24, Math.min(115, options.edgeTightness * 1.65));

  // If AI polygon is already tight, keep BFS walk shallow inside polygon unless color clearly matches outer bg
  const maxStepFromBoundary = hasPolygon ? Math.round(options.edgeTightness * 0.85) : 999;
  const distFromSeed = new Int16Array(w * h);

  while (head < tail) {
    const idx = queue[head++];
    const curStep = distFromSeed[idx];
    if (curStep > maxStepFromBoundary) continue;

    const p = idx * 4;
    const cr = d[p];
    const cg = d[p + 1];
    const cb = d[p + 2];

    const x = idx % w;
    const y = (idx - x) / w;
    const nbs = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const nIdx = nbs[k];
      if (nIdx < 0 || visited[nIdx] || bgMask[nIdx] === 1) continue;

      const np = nIdx * 4;
      const nr = d[np];
      const ng = d[np + 1];
      const nb = d[np + 2];

      const localDiff = Math.hypot(nr - cr, ng - cg, nb - cb);
      const refDiff = Math.hypot(nr - refR, ng - refG, nb - refB);

      if (localDiff <= stepTol && (refDiff <= refTol || !hasPolygon)) {
        visited[nIdx] = 1;
        bgMask[nIdx] = 1;
        distFromSeed[nIdx] = curStep + 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Apply transparent alpha + 1px anti-alias feathering on foreground boundary
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (bgMask[idx] === 1) {
        d[p + 3] = 0;
      } else {
        // Count how many 4-neighbors are background to gently feather edges
        let bgN = 0;
        if (x > 0 && bgMask[idx - 1] === 1) bgN++;
        if (x < w - 1 && bgMask[idx + 1] === 1) bgN++;
        if (y > 0 && bgMask[idx - w] === 1) bgN++;
        if (y < h - 1 && bgMask[idx + w] === 1) bgN++;

        if (bgN >= 3) {
          d[p + 3] = 95;
        } else if (bgN === 2) {
          d[p + 3] = 185;
        } else if (bgN === 1) {
          d[p + 3] = 230;
        } else {
          d[p + 3] = 255;
        }

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // If cropping box is valid, auto-center the isolated furniture cleanly into a 720x720 studio canvas
  if (maxX > minX + 10 && maxY > minY + 10) {
    const outSize = 720;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      const subjW = maxX - minX + 1;
      const subjH = maxY - minY + 1;
      const padding = outSize * 0.11;
      const avail = outSize - padding * 2;
      const fitScale = Math.min(avail / subjW, avail / subjH);
      const drawW = subjW * fitScale;
      const drawH = subjH * fitScale;
      const drawX = (outSize - drawW) / 2;
      const drawY = (outSize - drawH) / 2 - outSize * 0.02;

      // Soft natural contact shadow beneath the isolated furniture
      outCtx.save();
      const shadowCx = outSize / 2;
      const shadowCy = drawY + drawH - 4;
      const shadowRx = drawW * 0.44;
      const shadowRy = Math.max(10, drawH * 0.055);
      const grad = outCtx.createRadialGradient(
        shadowCx,
        shadowCy,
        shadowRx * 0.1,
        shadowCx,
        shadowCy,
        shadowRx
      );
      grad.addColorStop(0, 'rgba(28, 22, 18, 0.24)');
      grad.addColorStop(0.55, 'rgba(28, 22, 18, 0.11)');
      grad.addColorStop(1, 'rgba(28, 22, 18, 0)');
      outCtx.fillStyle = grad;
      outCtx.beginPath();
      outCtx.ellipse(shadowCx, shadowCy, shadowRx, shadowRy, 0, 0, Math.PI * 2);
      outCtx.fill();
      outCtx.restore();

      outCtx.drawImage(
        canvas,
        minX,
        minY,
        subjW,
        subjH,
        drawX,
        drawY,
        drawW,
        drawH
      );
      return canvasToTransparentUrl(outCanvas);
    }
  }

  return canvasToTransparentUrl(canvas);
}

/**
 * Applies flip horizontal, rotation (90-degree increments), or zoom scaling
 * to an existing transparent furniture cutout and returns a clean 680x680 WebP cutout.
 */
export async function transformCutoutView(
  imageUrl: string,
  options: {
    flipX?: boolean;
    rotateDeg?: number;
    zoom?: number;
  }
): Promise<string> {
  const img = await loadImage(imageUrl);
  const outSize = 680;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageUrl;

  const zoom = Math.max(0.65, Math.min(1.45, options.zoom ?? 1));
  const rad = ((options.rotateDeg ?? 0) * Math.PI) / 180;
  const fitScale = Math.min(outSize / img.width, outSize / img.height) * zoom;

  ctx.save();
  ctx.translate(outSize / 2, outSize / 2);
  if (options.flipX) {
    ctx.scale(-1, 1);
  }
  if (rad !== 0) {
    ctx.rotate(rad);
  }
  ctx.drawImage(
    img,
    (-img.width * fitScale) / 2,
    (-img.height * fitScale) / 2,
    img.width * fitScale,
    img.height * fitScale
  );
  ctx.restore();

  return canvasToTransparentUrl(canvas);
}

