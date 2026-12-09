import { distanceTransform } from './edt';

export interface OutlineOptions {
  width: number;
  color: string;
  smooth: number;
  outlineWidth: number;
  outlineColor: string;
  shadow: boolean;
  /** factor de escala: las medidas de arriba están en px de diseño */
  scale: number;
}

export interface OutlineResult {
  canvas: HTMLCanvasElement;
  /** cuánto se agregó a cada lado (px reales) */
  pad: number;
}

const ALPHA_THRESHOLD = 90;

function parseColor(hex: string): [number, number, number] {
  const c = document.createElement('canvas').getContext('2d')!;
  c.fillStyle = hex;
  const v = c.fillStyle as string; // normalizado a #rrggbb
  if (v.startsWith('#')) {
    return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  }
  const m = v.match(/\d+(\.\d+)?/g)?.map(Number) ?? [255, 255, 255];
  return [m[0], m[1], m[2]];
}

/** Alfa (0..1) de la región "contenido dilatado R px, con cierre de radio s" */
function regionAlpha(d1: Float32Array, w: number, h: number, R: number, s: number): Float32Array {
  const n = w * h;
  const out = new Float32Array(n);
  if (s <= 0.01) {
    for (let i = 0; i < n; i++) {
      const a = R + 0.5 - d1[i];
      out[i] = a <= 0 ? 0 : a >= 1 ? 1 : a;
    }
    return out;
  }
  // cierre morfológico: dilatar R+s y erosionar s → contorno redondeado sin huecos
  const outside = new Uint8Array(n);
  const lim = R + s;
  for (let i = 0; i < n; i++) outside[i] = d1[i] > lim ? 1 : 0;
  const d2 = distanceTransform(outside, w, h);
  for (let i = 0; i < n; i++) {
    const a = d2[i] - s + 0.5;
    out[i] = a <= 0 ? 0 : a >= 1 ? 1 : a;
  }
  return out;
}

/**
 * Toma un canvas con el contenido (cara + accesorios, fondo transparente)
 * y devuelve un canvas nuevo con el borde troquelado por debajo.
 */
export function addOutline(content: HTMLCanvasElement, o: OutlineOptions): OutlineResult {
  const bw = Math.max(0, o.width * o.scale);
  const ow = Math.max(0, o.outlineWidth * o.scale);
  const sm = Math.max(0, o.smooth * o.scale);
  const shadowPad = o.shadow ? Math.ceil(14 * o.scale) : 0;
  // el cierre (suavizado) dilata R + s antes de erosionar: necesita ese margen libre
  const pad = Math.ceil(bw + ow + (bw + ow > 0.01 ? sm : 0) + 3) + shadowPad;

  const w = content.width + pad * 2;
  const h = content.height + pad * 2;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;

  if (bw + ow > 0.01) {
    // máscara del contenido
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
    tctx.drawImage(content, pad, pad);
    const src = tctx.getImageData(0, 0, w, h).data;
    const seeds = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) seeds[i] = src[i * 4 + 3] > ALPHA_THRESHOLD ? 1 : 0;
    const d1 = distanceTransform(seeds, w, h);

    const img = tctx.createImageData(w, h);
    const px = img.data;
    const [r1, g1, b1] = parseColor(o.color);
    const inner = regionAlpha(d1, w, h, bw, sm);
    let outer: Float32Array | null = null;
    let r2 = 0, g2 = 0, b2 = 0;
    if (ow > 0.01) {
      outer = regionAlpha(d1, w, h, bw + ow, sm);
      [r2, g2, b2] = parseColor(o.outlineColor);
    }
    for (let i = 0; i < w * h; i++) {
      const a1 = inner[i];
      const a2 = outer ? outer[i] : 0;
      // inner sobre outer (source-over)
      const a = a1 + a2 * (1 - a1);
      if (a <= 0) continue;
      const j = i * 4;
      px[j] = (r1 * a1 + r2 * a2 * (1 - a1)) / a;
      px[j + 1] = (g1 * a1 + g2 * a2 * (1 - a1)) / a;
      px[j + 2] = (b1 * a1 + b2 * a2 * (1 - a1)) / a;
      px[j + 3] = a * 255;
    }
    tctx.putImageData(img, 0, 0);

    if (o.shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(60, 40, 40, 0.35)';
      ctx.shadowBlur = 10 * o.scale;
      ctx.shadowOffsetY = 4 * o.scale;
      ctx.drawImage(tmp, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(tmp, 0, 0);
    }
  }

  ctx.drawImage(content, pad, pad);
  return { canvas: out, pad };
}

/** Caja que encierra los píxeles visibles. */
export function alphaBounds(canvas: HTMLCanvasElement, threshold = 8) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function trimCanvas(canvas: HTMLCanvasElement, margin = 0): HTMLCanvasElement {
  const b = alphaBounds(canvas);
  if (!b) return canvas;
  const out = document.createElement('canvas');
  out.width = b.width + margin * 2;
  out.height = b.height + margin * 2;
  out.getContext('2d')!.drawImage(canvas, b.x, b.y, b.width, b.height, margin, margin, b.width, b.height);
  return out;
}
