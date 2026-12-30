import { t } from '../i18n';
import type { BackdropPalette, BackdropPattern, BackgroundSettings } from '../types';

export const PATTERNS: { id: BackdropPattern; label: string }[] = [
  { id: 'confeti', label: t.background.patterns.confeti },
  { id: 'flores', label: t.background.patterns.flores },
  { id: 'estrellas', label: t.background.patterns.estrellas },
  { id: 'destellos', label: t.background.patterns.destellos },
  { id: 'corazones', label: t.background.patterns.corazones },
  { id: 'lunares', label: t.background.patterns.lunares },
  { id: 'burbujas', label: t.background.patterns.burbujas },
  { id: 'mariposas', label: t.background.patterns.mariposas },
  { id: 'notas', label: t.background.patterns.notas },
  { id: 'mezcla', label: t.background.patterns.mezcla },
];

export const PALETTES: { id: BackdropPalette; label: string; colors: string[] }[] = [
  { id: 'pastel', label: t.background.palettes.pastel, colors: ['#f7a8b8', '#9fd8e0', '#f9d77e', '#b8e0b0', '#c9b6f2', '#f9c08f'] },
  { id: 'arcoiris', label: t.background.palettes.arcoiris, colors: ['#ff5d73', '#ff9f43', '#ffd93d', '#4cd388', '#4ab3ff', '#9b6dff'] },
  { id: 'dorado', label: t.background.palettes.dorado, colors: ['#f9d77e', '#e8b04a', '#fff1bf', '#d9a033', '#ffffff'] },
  { id: 'frio', label: t.background.palettes.frio, colors: ['#9fd8e0', '#b9c8f5', '#c9b6f2', '#d7f1ee', '#ffffff'] },
  { id: 'color', label: t.background.palettes.color, colors: [] },
];

export const BACKDROP_DEFAULTS = { pattern: 'confeti' as BackdropPattern, palette: 'pastel' as BackdropPalette, patternColor: '#ffffff', patternCount: 46, patternSize: 100 };

export function backdropSettings(bg: BackgroundSettings) {
  return {
    pattern: bg.pattern ?? BACKDROP_DEFAULTS.pattern,
    palette: bg.palette ?? BACKDROP_DEFAULTS.palette,
    patternColor: bg.patternColor ?? BACKDROP_DEFAULTS.patternColor,
    patternCount: bg.patternCount ?? BACKDROP_DEFAULTS.patternCount,
    patternSize: bg.patternSize ?? BACKDROP_DEFAULTS.patternSize,
  };
}

export type PieceKind = Exclude<BackdropPattern, 'mezcla'>;
const MIX: PieceKind[] = ['confeti', 'flores', 'estrellas', 'destellos', 'corazones', 'lunares'];

export interface Piece {
  kind: PieceKind;
  x: number;
  y: number;
  /** tamaño base en px de diseño (≈ ancho) */
  size: number;
  rotation: number;
  color: string;
  /** segundo valor aleatorio estable, para variar formas (confeti, etc.) */
  v: number;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tamaño típico (px de diseño) de cada motivo antes del ajuste del usuario */
const BASE_SIZE: Record<PieceKind, number> = {
  confeti: 16,
  flores: 26,
  estrellas: 24,
  destellos: 24,
  corazones: 22,
  lunares: 14,
  burbujas: 26,
  mariposas: 28,
  notas: 24,
};

/** Candidatos que se prueban por pieza: más = mejor separación */
const CANDIDATES = 40;
/** Pasadas para separar superposiciones y espacio mínimo deseado entre piezas (px de diseño) */
const RELAX_STEPS = 60;
const GAP = 3;
/** Radio de separación de referencia: el del motivo más grande, así las posiciones no dependen del motivo */
const SPACING_BASE = Math.max(...Object.values(BASE_SIZE)) * 0.6;

/**
 * Genera las piezas de forma determinística a partir de la semilla.
 * Ubicación por "mejor candidato" (Mitchell): cada pieza prueba varios lugares al azar
 * dentro del círculo y se queda con el que más lejos queda de las demás, descontando
 * los tamaños. Así se separan lo más posible y, si hay lugar, no se tocan.
 */
export function makePieces(bg: BackgroundSettings): Piece[] {
  const o = backdropSettings(bg);
  const rnd = mulberry32(bg.confettiSeed);
  const palette = o.palette === 'color' ? [o.patternColor] : PALETTES.find((p) => p.id === o.palette)!.colors;
  const count = Math.max(0, Math.min(200, Math.round(o.patternCount)));
  const k = o.patternSize / 100;
  const R = bg.radius * 0.9;

  // atributos primero (siempre la misma cantidad de llamadas a rnd():
  // cambiar el motivo no mueve las piezas)
  const attrs = Array.from({ length: count }, () => {
    const sz = 0.7 + rnd() * 0.6;
    const rot = rnd() * 360;
    const c = palette[Math.floor(rnd() * palette.length)];
    const v = rnd();
    const m = rnd();
    return { sz, rot, c, v, m, r: SPACING_BASE * sz * k };
  });
  // las grandes primero: se acomodan mejor
  const order = attrs.map((_, i) => i).sort((a, b) => attrs[b].r - attrs[a].r);

  const placed: { x: number; y: number; r: number }[] = [];
  const pos: { x: number; y: number }[] = new Array(count);
  for (const i of order) {
    const r = attrs[i].r;
    const lim = Math.max(0, R - r); // que no se salga del círculo
    let best = { x: 0, y: 0, score: -Infinity };
    for (let t = 0; t < CANDIDATES; t++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * lim;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      let score = Infinity;
      for (const p of placed) {
        const gap = Math.hypot(x - p.x, y - p.y) - r - p.r;
        if (gap < score) score = gap;
      }
      if (score > best.score) best = { x, y, score };
    }
    placed.push({ x: best.x, y: best.y, r });
    pos[i] = best;
  }

  // relajación: si quedaron piezas superpuestas (muchas o muy grandes), se empujan
  // de a pares hasta separarlas, sin salirse del círculo
  const pts = order.map((i) => ({ i, x: pos[i].x, y: pos[i].y, r: attrs[i].r }));
  for (let it = 0; it < RELAX_STEPS; it++) {
    let moved = false;
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const p = pts[a], q = pts[b];
        const dx = q.x - p.x, dy = q.y - p.y;
        const dist = Math.hypot(dx, dy) || 1e-3;
        const overlap = p.r + q.r + GAP - dist;
        if (overlap <= 0) continue;
        const ux = dx / dist, uy = dy / dist;
        p.x -= (ux * overlap) / 2;
        p.y -= (uy * overlap) / 2;
        q.x += (ux * overlap) / 2;
        q.y += (uy * overlap) / 2;
        moved = true;
      }
    }
    for (const p of pts) {
      const lim = Math.max(0, R - p.r);
      const d = Math.hypot(p.x, p.y);
      if (d > lim) {
        p.x *= lim / d;
        p.y *= lim / d;
      }
    }
    if (!moved) break;
  }
  for (const p of pts) pos[p.i] = p;

  return attrs.map((at, i) => {
    const kind = o.pattern === 'mezcla' ? MIX[Math.floor(at.m * MIX.length)] : o.pattern;
    return { kind, x: pos[i].x, y: pos[i].y, size: BASE_SIZE[kind] * at.sz * k, rotation: at.rot, color: at.c, v: at.v };
  });
}

/* ---------- formas (path SVG centrado en 0,0, ancho ≈ 2) ---------- */

export function heartPath(s = 1) {
  const t = -s * 0.55;
  return `M 0 ${s * 0.85} C ${-s * 0.2} ${s * 0.65} ${-s} ${s * 0.15} ${-s} ${t + s * 0.35} C ${-s} ${t - s * 0.2} ${-s * 0.35} ${t - s * 0.35} 0 ${t + s * 0.1} C ${s * 0.35} ${t - s * 0.35} ${s} ${t - s * 0.2} ${s} ${t + s * 0.35} C ${s} ${s * 0.15} ${s * 0.2} ${s * 0.65} 0 ${s * 0.85} Z`;
}

export function starPath(R = 1, r = R * 0.48, n = 5) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = (Math.PI / n) * i - Math.PI / 2;
    d += `${i === 0 ? 'M' : 'L'} ${(rad * Math.cos(a)).toFixed(3)} ${(rad * Math.sin(a)).toFixed(3)} `;
  }
  return d + 'Z';
}

export function sparklePath(r = 1) {
  const k = r * 0.18;
  return `M 0 ${-r} Q ${k} ${-k} ${r} 0 Q ${k} ${k} 0 ${r} Q ${-k} ${k} ${-r} 0 Q ${-k} ${-k} 0 ${-r} Z`;
}

export const BUTTERFLY_PATH =
  'M 0 -0.35 C -0.35 -1.05 -1.05 -0.85 -0.95 -0.25 C -0.9 0.1 -0.4 0.12 0 0 C -0.4 0.15 -0.8 0.55 -0.55 0.85 C -0.3 1.05 -0.08 0.55 0 0.15 C 0.08 0.55 0.3 1.05 0.55 0.85 C 0.8 0.55 0.4 0.15 0 0 C 0.4 0.12 0.9 0.1 0.95 -0.25 C 1.05 -0.85 0.35 -1.05 0 -0.35 Z';

export const NOTE_PATH =
  'M -0.15 -0.95 L 0.85 -1.15 L 0.85 0.45 A 0.36 0.28 0 1 1 0.68 0.18 L 0.68 -0.55 L 0.02 -0.42 L 0.02 0.65 A 0.36 0.28 0 1 1 -0.15 0.38 Z';
