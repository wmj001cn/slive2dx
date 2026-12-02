import type { FaceAnalysisResult, SavedPortrait } from '../types';
import { cloneLandmarks, isValidLandmarks } from './anchorStorage';

const DB_NAME = 'voxframe_portraits_db';
const DB_VERSION = 1;
const STORE_NAME = 'portraits';
const FALLBACK_STORAGE_KEY = 'voxframe_saved_portraits_fallback_v1';
const MAX_SAVED_PORTRAITS = 24;

function openPortraitsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function sanitizeSavedPortrait(item: unknown): item is SavedPortrait {
  if (!item || typeof item !== 'object') return false;
  const p = item as Partial<SavedPortrait>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.imageDataUrl === 'string' &&
    p.imageDataUrl.startsWith('data:image/') &&
    !!p.analysis &&
    isValidLandmarks(p.analysis.landmarks)
  );
}

export async function loadSavedPortraits(): Promise<SavedPortrait[]> {
  try {
    const db = await openPortraitsDb();
    const items = await new Promise<SavedPortrait[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result)
          ? req.result.filter(sanitizeSavedPortrait)
          : [];
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => reject(req.error || new Error('Failed to read portraits'));
    });
    db.close();
    return items;
  } catch {
    try {
      const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(sanitizeSavedPortrait).sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }
}

async function persistAllPortraits(list: SavedPortrait[]): Promise<void> {
  const trimmed = list.slice(0, MAX_SAVED_PORTRAITS);
  try {
    const db = await openPortraitsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const item of trimmed) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save portraits'));
    });
    db.close();
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota failure in fallback mode
    }
  }
}

export async function compressPortraitForStorage(
  srcDataUrl: string,
  maxDim = 1024
): Promise<{ imageDataUrl: string; thumbnailDataUrl?: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.max(1, img.naturalWidth);
      const h = Math.max(1, img.naturalHeight);
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const outW = Math.max(1, Math.round(w * scale));
      const outH = Math.max(1, Math.round(h * scale));

      const isAlphaFormat =
        srcDataUrl.startsWith('data:image/png') ||
        srcDataUrl.startsWith('data:image/webp');
      let imageDataUrl = srcDataUrl;
      if (scale < 1 || srcDataUrl.length > 900_000) {
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, outW, outH);
          imageDataUrl = isAlphaFormat
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.9);
        }
      }

      let thumbnailDataUrl: string | undefined;
      try {
        const thumb = document.createElement('canvas');
        thumb.width = 112;
        thumb.height = 112;
        const tctx = thumb.getContext('2d');
        if (tctx) {
          const minSide = Math.min(w, h);
          const sx = (w - minSide) * 0.5;
          const sy = Math.max(0, (h - minSide) * 0.25);
          tctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 112, 112);
          thumbnailDataUrl = isAlphaFormat
            ? thumb.toDataURL('image/png')
            : thumb.toDataURL('image/jpeg', 0.78);
        }
      } catch {
        thumbnailDataUrl = undefined;
      }

      resolve({ imageDataUrl, thumbnailDataUrl });
    };
    img.onerror = () => resolve({ imageDataUrl: srcDataUrl });
    img.src = srcDataUrl;
  });
}

export async function upsertSavedPortrait(
  existing: SavedPortrait[],
  entry: {
    id?: string;
    name: string;
    imageDataUrl: string;
    thumbnailDataUrl?: string;
    analysis: FaceAnalysisResult;
  }
): Promise<SavedPortrait[]> {
  const now = Date.now();
  const cleanName = entry.name.trim() || 'Uploaded Portrait';
  const match = entry.id
    ? existing.find((item) => item.id === entry.id)
    : existing.find(
        (item) => item.name.toLowerCase() === cleanName.toLowerCase()
      );

  const nextItem: SavedPortrait = {
    id: match?.id || `portrait-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    imageDataUrl: entry.imageDataUrl,
    thumbnailDataUrl: entry.thumbnailDataUrl,
    analysis: {
      ...entry.analysis,
      landmarks: cloneLandmarks(entry.analysis.landmarks),
    },
    updatedAt: now,
  };

  const next = [nextItem, ...existing.filter((item) => item.id !== nextItem.id)];
  await persistAllPortraits(next);
  return next;
}

export async function removeSavedPortrait(
  existing: SavedPortrait[],
  id: string
): Promise<SavedPortrait[]> {
  const next = existing.filter((item) => item.id !== id);
  await persistAllPortraits(next);
  return next;
}
