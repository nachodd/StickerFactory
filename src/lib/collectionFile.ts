import type { CustomAccessory, SavedSticker } from '../types';
import { t } from '../i18n';
import { fileToDataUrl } from './image';

/** Archivo de respaldo de la colección: stickers (PNG + diseño editable) y accesorios propios. */
const FORMAT = 'fabrica-stickers/coleccion';
const VERSION = 1;

interface CollectionFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  stickers: (Omit<SavedSticker, 'png'> & { png: string })[];
  accessories: CustomAccessory[];
}

export async function exportCollection(stickers: SavedSticker[], accessories: CustomAccessory[]): Promise<Blob> {
  const file: CollectionFile = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    stickers: await Promise.all(stickers.map(async (s) => ({ ...s, png: await fileToDataUrl(s.png) }))),
    accessories,
  };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export async function parseCollection(file: File): Promise<{ stickers: SavedSticker[]; accessories: CustomAccessory[] }> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(t.errors.invalidFile);
  }
  if (!isObj(data) || data.format !== FORMAT || !Array.isArray(data.stickers)) {
    throw new Error(t.errors.notACollection);
  }
  if (typeof data.version === 'number' && data.version > VERSION) {
    throw new Error(t.errors.newerVersion);
  }

  const stickers: SavedSticker[] = [];
  for (const s of data.stickers) {
    if (!isObj(s) || typeof s.id !== 'string' || typeof s.png !== 'string' || !s.png.startsWith('data:image/') || !isObj(s.design)) continue;
    const png = await (await fetch(s.png)).blob();
    stickers.push({ ...(s as unknown as SavedSticker), png });
  }

  const accessories: CustomAccessory[] = [];
  for (const a of Array.isArray(data.accessories) ? data.accessories : []) {
    if (isObj(a) && typeof a.id === 'string' && typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:image/')) {
      accessories.push(a as unknown as CustomAccessory);
    }
  }
  return { stickers, accessories };
}
