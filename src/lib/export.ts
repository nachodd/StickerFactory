import type { StickerCanvasHandle } from '../components/StickerCanvas';
import { canvasToBlob } from './image';

export const DPI = 300;
export const cmToPx = (cm: number, dpi = DPI) => Math.round((cm / 2.54) * dpi);

/** Renderiza el sticker para que su lado más largo mida `targetPx`. */
export function renderAtSize(h: StickerCanvasHandle, targetPx: number): HTMLCanvasElement | null {
  const probe = h.render(1);
  if (!probe) return null;
  const longest = Math.max(probe.width, probe.height);
  // el borde se escala junto con el contenido, así que la proporción se mantiene
  return h.render(targetPx / longest);
}

/** Lado más largo máximo al guardar en la colección (límites de memoria del navegador). */
const ORIGINAL_MAX_PX = 6000;
const ORIGINAL_MIN_PX = 1800;

/**
 * Renderiza el sticker a la resolución original de la foto: la cara queda 1:1 con
 * los píxeles del recorte (sin achicarla), con un tope de seguridad.
 */
export function renderOriginal(h: StickerCanvasHandle, faceScale: number): HTMLCanvasElement | null {
  const probe = h.render(1, { border: false });
  if (!probe) return null;
  const longest = Math.max(probe.width, probe.height);
  const native = longest / Math.max(1e-6, Math.abs(faceScale));
  return renderAtSize(h, Math.round(Math.min(ORIGINAL_MAX_PX, Math.max(ORIGINAL_MIN_PX, native))));
}

/** PNG para imprimir: incrusta 300 dpi en el archivo para que se imprima a la medida justa. */
export async function exportPrintPng(h: StickerCanvasHandle, longestCm: number): Promise<Blob | null> {
  const c = renderAtSize(h, cmToPx(longestCm));
  if (!c) return null;
  return setPngDpi(await canvasToBlob(c), DPI);
}

/** Sticker de WhatsApp: 512×512 WebP, 16px de margen, menos de 100 KB. */
export async function exportWhatsApp(h: StickerCanvasHandle): Promise<Blob | null> {
  const c = renderAtSize(h, 512 - 32);
  if (!c) return null;
  const out = document.createElement('canvas');
  out.width = 512;
  out.height = 512;
  out.getContext('2d')!.drawImage(c, (512 - c.width) / 2, (512 - c.height) / 2);
  for (const q of [0.92, 0.85, 0.75, 0.6, 0.45]) {
    const b = await canvasToBlob(out, 'image/webp', q);
    if (b.type !== 'image/webp') return canvasToBlob(out, 'image/png'); // navegador sin WebP
    if (b.size < 100 * 1024) return b;
  }
  return canvasToBlob(out, 'image/webp', 0.35);
}

// ---------- DPI en PNG (chunk pHYs) ----------
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function setPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  // firma (8) + IHDR (4 len + 4 tipo + 13 data + 4 crc) = 33
  const insertAt = 33;
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1; // metros
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(buf.subarray(insertAt), insertAt + chunk.length);
  return new Blob([out], { type: 'image/png' });
}
