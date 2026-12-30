import { t } from '../i18n';
import type { PropValue } from '../types';

export type Field =
  | { key: string; label: string; type: 'color' }
  | { key: string; label: string; type: 'text'; maxLength?: number }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[] }
  | { key: string; label: string; type: 'range'; min: number; max: number; step?: number; unit?: string };

export type Category = 'cabeza' | 'anteojos' | 'otros';
export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'cabeza', label: t.categories.cabeza },
  { id: 'anteojos', label: t.categories.anteojos },
  { id: 'otros', label: t.categories.otros },
];

export interface AccessoryDef {
  id: string;
  name: string;
  category: Category;
  /** tamaño natural (viewBox) en px de diseño */
  width: number;
  height: number;
  /** dónde ubicarlo por defecto, relativo a la caja de la cara (0..1) */
  anchor: { x: number; y: number; scale: number; rotation: number };
  defaults: Record<string, PropValue>;
  fields: Field[];
  svg: (p: Record<string, PropValue>) => string;
}

const FONT = `'Arial Rounded MT Bold','Avenir Next','Trebuchet MS','Helvetica Neue',Arial,sans-serif`;
const RENDER_SCALE = 3;

const esc = (s: PropValue) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function wrap(w: number, h: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * RENDER_SCALE}" height="${h * RENDER_SCALE}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

/** Corazón centrado en (cx, cy), ancho ≈ 2s */
function heartPath(cx: number, cy: number, s: number) {
  const t = cy - s * 0.55;
  return `M ${cx} ${cy + s * 0.85}
    C ${cx - s * 0.2} ${cy + s * 0.65}, ${cx - s} ${cy + s * 0.15}, ${cx - s} ${t + s * 0.35}
    C ${cx - s} ${t - s * 0.2}, ${cx - s * 0.35} ${t - s * 0.35}, ${cx} ${t + s * 0.1}
    C ${cx + s * 0.35} ${t - s * 0.35}, ${cx + s} ${t - s * 0.2}, ${cx + s} ${t + s * 0.35}
    C ${cx + s} ${cy + s * 0.15}, ${cx + s * 0.2} ${cy + s * 0.65}, ${cx} ${cy + s * 0.85} Z`;
}

function starPath(cx: number, cy: number, R: number, r = R * 0.48, n = 5) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = (Math.PI / n) * i - Math.PI / 2;
    d += `${i === 0 ? 'M' : 'L'} ${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)} `;
  }
  return d + 'Z';
}

function tip(style: PropValue, cx: number, cy: number, s: number, color: PropValue) {
  if (style === 'corazon') return `<path d="${heartPath(cx, cy, s)}" fill="${color}"/>`;
  if (style === 'estrella') return `<path d="${starPath(cx, cy, s * 1.1)}" fill="${color}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
  if (style === 'flor') {
    let petals = '';
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      petals += `<ellipse cx="${cx + Math.cos(a) * s * 0.7}" cy="${cy + Math.sin(a) * s * 0.7}" rx="${s * 0.5}" ry="${s * 0.32}" transform="rotate(${(a * 180) / Math.PI} ${cx + Math.cos(a) * s * 0.7} ${cy + Math.sin(a) * s * 0.7})" fill="${color}"/>`;
    }
    return `${petals}<circle cx="${cx}" cy="${cy}" r="${s * 0.42}" fill="#fff" opacity="0.85"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${s}" fill="${color}"/>`;
}

function patternFill(id: string, pattern: PropValue, c2: PropValue, w: number, h: number) {
  if (pattern === 'rayas') {
    let s = '';
    for (let x = -h; x < w + h; x += 36) s += `<rect x="${x}" y="-40" width="16" height="${h + 80}" fill="${c2}" transform="rotate(28 ${x} 0)"/>`;
    return `<g clip-path="url(#${id})">${s}</g>`;
  }
  if (pattern === 'lunares') {
    let s = '';
    let row = 0;
    for (let y = 10; y < h; y += 30, row++) {
      for (let x = row % 2 ? 22 : 7; x < w; x += 30) s += `<circle cx="${x}" cy="${y}" r="7" fill="${c2}"/>`;
    }
    return `<g clip-path="url(#${id})">${s}</g>`;
  }
  return '';
}

/** Opacidad del vidrio: el valor se guarda en % (0–100). */
const lensAlpha = (v: PropValue) => Math.max(0, Math.min(100, Number(v))) / 100;

const lensFields: Field[] = [
  { key: 'frameColor', label: t.fields.frame, type: 'color' },
  { key: 'lensColor', label: t.fields.lensTop, type: 'color' },
  { key: 'lensColor2', label: t.fields.lensBottom, type: 'color' },
  { key: 'lensOpacity', label: t.fields.lensOpacity, type: 'range', min: 0, max: 100, step: 5, unit: '%' },
];

/** Degradé del vidrio (dos tonos, corte duro o suave) con la opacidad elegida. */
function lensGradient(p: Record<string, PropValue>, soft = false) {
  const a = lensAlpha(p.lensOpacity);
  const mid = soft ? '' : `<stop offset="0.5" stop-color="${p.lensColor}" stop-opacity="${a}"/><stop offset="0.5" stop-color="${p.lensColor2}" stop-opacity="${a}"/>`;
  const ends = `<stop offset="0" stop-color="${p.lensColor}" stop-opacity="${a}"/>${mid}<stop offset="1" stop-color="${p.lensColor2}" stop-opacity="${a}"/>`;
  return `<linearGradient id="lens" x1="0" y1="0" x2="0" y2="1">${ends}</linearGradient>`;
}

/** Reflejo blanco sobre el vidrio (más visible cuanto más transparente). */
const shine = (d: string) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="7" stroke-linecap="round"/>`;

/** Brillito de 4 puntas centrado en (cx, cy) */
function sparklePath(cx: number, cy: number, r: number) {
  const k = r * 0.18;
  return `M ${cx} ${cy - r} Q ${cx + k} ${cy - k} ${cx + r} ${cy} Q ${cx + k} ${cy + k} ${cx} ${cy + r} Q ${cx - k} ${cy + k} ${cx - r} ${cy} Q ${cx - k} ${cy - k} ${cx} ${cy - r} Z`;
}

function crown(id: string, name: string, text: string): AccessoryDef {
  return {
    id,
    name,
    category: 'cabeza',
    width: 260,
    height: 190,
    anchor: { x: 0.5, y: -0.08, scale: 0.75, rotation: 0 },
    defaults: { color: '#f9c08f', tipStyle: 'corazon', tipColor: '#f4a6b7', text, textColor: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'text', label: t.fields.textOrNumber, type: 'text', maxLength: 6 },
      { key: 'textColor', label: t.fields.textColor, type: 'color' },
      { key: 'tipStyle', label: t.fields.tips, type: 'select', options: tipOptions },
      { key: 'tipColor', label: t.fields.tipsColor, type: 'color' },
    ],
    svg: (p) => {
      const len = String(p.text).length || 1;
      const fs = Math.min(70, 150 / len);
      return wrap(
        260,
        190,
        `<path d="M24 178 L24 74 L80 122 L130 40 L180 122 L236 74 L236 178 Z" fill="${p.color}" stroke="${p.color}" stroke-width="14" stroke-linejoin="round"/>
        <path d="M24 178 L236 178" stroke="#000" stroke-opacity="0.06" stroke-width="10"/>
        ${tip(p.tipStyle, 24, 58, 17, p.tipColor)}${tip(p.tipStyle, 130, 24, 19, p.tipColor)}${tip(p.tipStyle, 236, 58, 17, p.tipColor)}
        <text x="130" y="${150 + fs * 0.05}" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs}" fill="${p.textColor}">${esc(p.text)}</text>`,
      );
    },
  };
}

const tipOptions = [
  { value: 'bola', label: t.options.pompom },
  { value: 'corazon', label: t.options.heart },
  { value: 'estrella', label: t.options.star },
  { value: 'flor', label: t.options.flower },
];
const patternOptions = [
  { value: 'rayas', label: t.options.stripes },
  { value: 'lunares', label: t.options.dots },
  { value: 'liso', label: t.options.plain },
];

export const ACCESSORIES: AccessoryDef[] = [
  {
    id: 'bonete',
    category: 'cabeza',
    name: t.accessories.partyHat,
    width: 200,
    height: 250,
    anchor: { x: 0.62, y: 0.02, scale: 0.55, rotation: 18 },
    defaults: { color: '#f7a8b8', color2: '#fde3e8', pattern: 'rayas', tipStyle: 'bola', tipColor: '#f9c88b' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'pattern', label: t.fields.pattern, type: 'select', options: patternOptions },
      { key: 'color2', label: t.fields.patternColor, type: 'color' },
      { key: 'tipStyle', label: t.fields.tip, type: 'select', options: tipOptions },
      { key: 'tipColor', label: t.fields.tipColor, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        200,
        250,
        `<defs><clipPath id="cone"><path d="M100 38 L182 232 Q100 250 18 232 Z"/></clipPath></defs>
        <path d="M100 38 L182 232 Q100 250 18 232 Z" fill="${p.color}" stroke="${p.color}" stroke-width="6" stroke-linejoin="round"/>
        ${patternFill('cone', p.pattern, p.color2, 200, 250)}
        <path d="M100 38 L60 140" stroke="#fff" stroke-opacity="0.35" stroke-width="10" stroke-linecap="round"/>
        ${tip(p.tipStyle, 100, 30, 24, p.tipColor)}`,
      ),
  },
  crown('corona', t.accessories.crown('2'), '2'),
  crown('corona-1', t.accessories.crown('1'), '1'),
  {
    id: 'anteojos-corazon',
    category: 'anteojos',
    name: t.accessories.heartGlasses,
    width: 330,
    height: 140,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: -4 },
    defaults: { frameColor: '#9fd8e0', lensColor: '#fbd3dc', lensColor2: '#fbe6bf', lensOpacity: 100, text1: 'MATI', text2: 'LDE', textColor: '#f4a6b7' },
    fields: [
      ...lensFields,
      { key: 'text1', label: t.fields.leftText, type: 'text', maxLength: 6 },
      { key: 'text2', label: t.fields.rightText, type: 'text', maxLength: 6 },
      { key: 'textColor', label: t.fields.textColor, type: 'color' },
    ],
    svg: (p) => {
      const fs = (t: PropValue) => Math.min(30, 110 / Math.max(1, String(t).length));
      return wrap(
        330,
        140,
        `<defs>${lensGradient(p)}</defs>
        <path d="M14 48 L0 40" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M316 48 L330 40" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M140 60 Q165 44 190 60" fill="none" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="${heartPath(80, 70, 66)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <path d="${heartPath(250, 70, 66)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <text x="80" y="62" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs(p.text1)}" fill="${p.textColor}" transform="rotate(-8 80 62)">${esc(p.text1)}</text>
        <text x="250" y="62" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs(p.text2)}" fill="${p.textColor}" transform="rotate(-8 250 62)">${esc(p.text2)}</text>`,
      );
    },
  },
  {
    id: 'anteojos-estrella',
    category: 'anteojos',
    name: t.accessories.starGlasses,
    width: 330,
    height: 150,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: 0 },
    defaults: { frameColor: '#f7c948', lensColor: '#fff3c4', lensColor2: '#ffe08a', lensOpacity: 100 },
    fields: lensFields,
    svg: (p) =>
      wrap(
        330,
        150,
        `<defs>${lensGradient(p)}</defs>
        <path d="M14 60 L0 52" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M316 60 L330 52" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M145 70 Q165 56 185 70" fill="none" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="${starPath(82, 80, 72, 38)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <path d="${starPath(248, 80, 72, 38)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>`,
      ),
  },
  {
    id: 'mono',
    category: 'otros',
    name: t.accessories.bow,
    width: 240,
    height: 170,
    anchor: { x: 0.78, y: 0.1, scale: 0.5, rotation: 15 },
    defaults: { color: '#f7a8b8', color2: '#ffffff', pattern: 'liso' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'pattern', label: t.fields.pattern, type: 'select', options: patternOptions },
      { key: 'color2', label: t.fields.patternColor, type: 'color' },
    ],
    svg: (p) => {
      const bow = `M120 72 C 90 20, 20 10, 14 52 C 8 96, 80 112, 120 86 Z M120 72 C 150 20, 220 10, 226 52 C 232 96, 160 112, 120 86 Z
        M110 90 L 70 160 L 92 150 L 100 166 L 118 96 Z M130 90 L 170 160 L 148 150 L 140 166 L 122 96 Z`;
      return wrap(
        240,
        170,
        `<defs><clipPath id="bow"><path d="${bow}"/></clipPath></defs>
        <path d="${bow}" fill="${p.color}" stroke="${p.color}" stroke-width="6" stroke-linejoin="round"/>
        ${patternFill('bow', p.pattern, p.color2, 240, 170)}
        <path d="M40 48 C 60 34, 90 44, 104 66" fill="none" stroke="#000" stroke-opacity="0.08" stroke-width="6" stroke-linecap="round"/>
        <path d="M200 48 C 180 34, 150 44, 136 66" fill="none" stroke="#000" stroke-opacity="0.08" stroke-width="6" stroke-linecap="round"/>
        <ellipse cx="120" cy="80" rx="20" ry="22" fill="${p.color}" stroke="#000" stroke-opacity="0.1" stroke-width="3"/>`,
      );
    },
  },
  {
    id: 'flor',
    category: 'otros',
    name: t.accessories.flower,
    width: 160,
    height: 160,
    anchor: { x: 0.2, y: 0.12, scale: 0.4, rotation: 0 },
    defaults: { color: '#f9b4c6', center: '#f9d77e' },
    fields: [
      { key: 'color', label: t.fields.petals, type: 'color' },
      { key: 'center', label: t.fields.center, type: 'color' },
    ],
    svg: (p) => {
      let petals = '';
      for (let i = 0; i < 6; i++) {
        const a = (360 / 6) * i;
        petals += `<ellipse cx="80" cy="38" rx="28" ry="38" fill="${p.color}" transform="rotate(${a} 80 80)"/>`;
      }
      return wrap(160, 160, `${petals}<circle cx="80" cy="80" r="26" fill="${p.center}"/><circle cx="72" cy="72" r="7" fill="#fff" opacity="0.6"/>`);
    },
  },
  {
    id: 'texto',
    category: 'otros',
    name: t.accessories.text,
    width: 320,
    height: 110,
    anchor: { x: 0.5, y: 0.95, scale: 0.8, rotation: -6 },
    defaults: { text: t.defaultText, color: '#f27a9b', stroke: '#ffffff' },
    fields: [
      { key: 'text', label: t.fields.text, type: 'text', maxLength: 24 },
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'stroke', label: t.fields.outline, type: 'color' },
    ],
    svg: (p) => {
      const len = Math.max(1, String(p.text).length);
      const fs = Math.min(72, 560 / len);
      return wrap(
        320,
        110,
        `<text x="160" y="58" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs}" fill="${p.color}" stroke="${p.stroke}" stroke-width="${fs * 0.18}" stroke-linejoin="round" paint-order="stroke">${esc(p.text)}</text>`,
      );
    },
  },
  /* ---------- gorros y coronas ---------- */
  {
    id: 'gorro-lana',
    name: t.accessories.beanie,
    category: 'cabeza',
    width: 240,
    height: 220,
    anchor: { x: 0.5, y: 0.0, scale: 0.9, rotation: 0 },
    defaults: { color: '#9fd8e0', color2: '#ffffff', pattern: 'liso', band: '#f7a8b8', tipStyle: 'bola', tipColor: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'pattern', label: t.fields.pattern, type: 'select', options: patternOptions },
      { key: 'color2', label: t.fields.patternColor, type: 'color' },
      { key: 'band', label: t.fields.cuff, type: 'color' },
      { key: 'tipStyle', label: t.fields.pompom, type: 'select', options: tipOptions },
      { key: 'tipColor', label: t.fields.pompomColor, type: 'color' },
    ],
    svg: (p) => {
      let ribs = '';
      for (let x = 26; x < 220; x += 16) ribs += `<path d="M${x} 162 L${x} 202" stroke="#000" stroke-opacity="0.09" stroke-width="5" stroke-linecap="round"/>`;
      return wrap(
        240,
        220,
        `<defs><clipPath id="dome"><path d="M22 170 C 22 90, 60 44, 120 44 C 180 44, 218 90, 218 170 Z"/></clipPath></defs>
        <path d="M22 170 C 22 90, 60 44, 120 44 C 180 44, 218 90, 218 170 Z" fill="${p.color}"/>
        ${patternFill('dome', p.pattern, p.color2, 240, 220)}
        <path d="M60 140 C 60 100, 80 72, 110 62" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="10" stroke-linecap="round"/>
        <rect x="10" y="152" width="220" height="58" rx="26" fill="${p.band}"/>
        ${ribs}
        ${tip(p.tipStyle, 120, 34, 30, p.tipColor)}`,
      );
    },
  },
  {
    id: 'gorra',
    name: t.accessories.cap,
    category: 'cabeza',
    width: 280,
    height: 170,
    anchor: { x: 0.5, y: -0.06, scale: 0.95, rotation: -4 },
    defaults: { color: '#f7a8b8', visor: '#f27a9b', text: '1', textColor: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'visor', label: t.fields.visor, type: 'color' },
      { key: 'text', label: t.fields.textOrNumber, type: 'text', maxLength: 5 },
      { key: 'textColor', label: t.fields.textColor, type: 'color' },
    ],
    svg: (p) => {
      const len = Math.max(1, String(p.text).length);
      const fs = Math.min(64, 150 / len);
      return wrap(
        280,
        170,
        `<path d="M30 132 C 30 60, 70 22, 140 22 C 210 22, 250 60, 250 132 Z" fill="${p.color}"/>
        <path d="M140 22 L140 132" stroke="#000" stroke-opacity="0.08" stroke-width="4"/>
        <path d="M78 36 C 96 60, 100 100, 98 132 M202 36 C 184 60, 180 100, 182 132" fill="none" stroke="#000" stroke-opacity="0.06" stroke-width="4"/>
        <circle cx="140" cy="22" r="10" fill="${p.visor}"/>
        <path d="M18 128 C 80 112, 200 112, 262 128 C 268 150, 250 162, 220 160 C 170 150, 110 150, 60 160 C 30 162, 12 150, 18 128 Z" fill="${p.visor}"/>
        <text x="140" y="${84 + fs * 0.05}" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs}" fill="${p.textColor}">${esc(p.text)}</text>`,
      );
    },
  },
  {
    id: 'galera',
    name: t.accessories.topHat,
    category: 'cabeza',
    width: 240,
    height: 230,
    anchor: { x: 0.55, y: -0.06, scale: 0.7, rotation: 8 },
    defaults: { color: '#3d3546', band: '#f7a8b8' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'band', label: t.fields.band, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        240,
        230,
        `<ellipse cx="120" cy="204" rx="112" ry="22" fill="${p.color}"/>
        <path d="M52 22 Q120 8 188 22 L178 200 Q120 212 62 200 Z" fill="${p.color}"/>
        <path d="M58 150 Q120 162 182 150 L179 186 Q120 198 61 186 Z" fill="${p.band}"/>
        <path d="M76 34 L72 140" stroke="#fff" stroke-opacity="0.16" stroke-width="12" stroke-linecap="round"/>
        <ellipse cx="120" cy="22" rx="68" ry="12" fill="#000" fill-opacity="0.15"/>`,
      ),
  },
  {
    id: 'gorro-navidad',
    name: t.accessories.santaHat,
    category: 'cabeza',
    width: 280,
    height: 230,
    anchor: { x: 0.55, y: 0.0, scale: 0.95, rotation: 6 },
    defaults: { color: '#e5484d', fur: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'fur', label: t.fields.fur, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        280,
        230,
        `<path d="M24 186 C 40 90, 100 30, 170 30 C 230 30, 262 80, 250 150 C 240 120, 222 96, 200 100 C 180 104, 196 150, 226 186 Z" fill="${p.color}"/>
        <path d="M70 140 C 90 90, 130 56, 170 50" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="12" stroke-linecap="round"/>
        <rect x="10" y="168" width="232" height="50" rx="25" fill="${p.fur}" stroke="#000" stroke-opacity="0.06" stroke-width="3"/>
        <circle cx="248" cy="160" r="26" fill="${p.fur}" stroke="#000" stroke-opacity="0.06" stroke-width="3"/>`,
      ),
  },
  {
    id: 'tiara',
    name: t.accessories.tiara,
    category: 'cabeza',
    width: 260,
    height: 140,
    anchor: { x: 0.5, y: 0.02, scale: 0.7, rotation: 0 },
    defaults: { color: '#f9d77e', gem: '#f4a6b7', gem2: '#9fd8e0' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'gem', label: t.fields.centerGem, type: 'color' },
      { key: 'gem2', label: t.fields.sideGems, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        260,
        140,
        `<path d="M12 128 Q130 100 248 128 L248 112 L206 76 L182 96 L130 22 L78 96 L54 76 L12 112 Z" fill="${p.color}" stroke="${p.color}" stroke-width="10" stroke-linejoin="round"/>
        <path d="M20 120 Q130 96 240 120" fill="none" stroke="#000" stroke-opacity="0.08" stroke-width="5"/>
        <path d="${heartPath(130, 72, 17)}" fill="${p.gem}"/>
        <circle cx="64" cy="100" r="9" fill="${p.gem2}"/><circle cx="196" cy="100" r="9" fill="${p.gem2}"/>
        <circle cx="130" cy="18" r="8" fill="${p.gem2}"/>
        <path d="${sparklePath(100, 60, 9)}" fill="#fff"/>`,
      ),
  },
  {
    id: 'orejas',
    name: t.accessories.ears,
    category: 'cabeza',
    width: 280,
    height: 220,
    anchor: { x: 0.5, y: 0.05, scale: 1.0, rotation: 0 },
    defaults: { kind: 'gato', color: '#f7a8b8', inner: '#fde3e8' },
    fields: [
      {
        key: 'kind',
        label: t.fields.animal,
        type: 'select',
        options: [
          { value: 'gato', label: t.options.cat },
          { value: 'conejo', label: t.options.bunny },
          { value: 'oso', label: t.options.bear },
        ],
      },
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'inner', label: t.fields.inner, type: 'color' },
    ],
    svg: (p) => {
      let ears = '';
      if (p.kind === 'conejo') {
        ears = `<ellipse cx="92" cy="80" rx="28" ry="74" fill="${p.color}" transform="rotate(-14 92 80)"/>
          <ellipse cx="92" cy="84" rx="13" ry="54" fill="${p.inner}" transform="rotate(-14 92 84)"/>
          <ellipse cx="188" cy="80" rx="28" ry="74" fill="${p.color}" transform="rotate(14 188 80)"/>
          <ellipse cx="188" cy="84" rx="13" ry="54" fill="${p.inner}" transform="rotate(14 188 84)"/>`;
      } else if (p.kind === 'oso') {
        ears = `<circle cx="72" cy="118" r="44" fill="${p.color}"/><circle cx="72" cy="118" r="24" fill="${p.inner}"/>
          <circle cx="208" cy="118" r="44" fill="${p.color}"/><circle cx="208" cy="118" r="24" fill="${p.inner}"/>`;
      } else {
        ears = `<path d="M36 170 L58 46 L128 128 Z" fill="${p.color}" stroke="${p.color}" stroke-width="12" stroke-linejoin="round"/>
          <path d="M58 146 L66 80 L106 128 Z" fill="${p.inner}" stroke="${p.inner}" stroke-width="6" stroke-linejoin="round"/>
          <path d="M244 170 L222 46 L152 128 Z" fill="${p.color}" stroke="${p.color}" stroke-width="12" stroke-linejoin="round"/>
          <path d="M222 146 L214 80 L174 128 Z" fill="${p.inner}" stroke="${p.inner}" stroke-width="6" stroke-linejoin="round"/>`;
      }
      return wrap(280, 220, `${ears}<path d="M16 212 Q140 64 264 212" fill="none" stroke="${p.color}" stroke-width="16" stroke-linecap="round"/>`);
    },
  },

  /* ---------- anteojos ---------- */
  {
    id: 'anteojos-redondos',
    name: t.accessories.roundGlasses,
    category: 'anteojos',
    width: 330,
    height: 140,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: 0 },
    defaults: { frameColor: '#c58b5c', lensColor: '#d9f1f5', lensColor2: '#bfe6ee', lensOpacity: 30 },
    fields: lensFields,
    svg: (p) =>
      wrap(
        330,
        140,
        `<defs>${lensGradient(p, true)}</defs>
        <path d="M24 58 L2 48 M306 58 L328 48" stroke="${p.frameColor}" stroke-width="8" stroke-linecap="round"/>
        <path d="M140 66 Q165 50 190 66" fill="none" stroke="${p.frameColor}" stroke-width="8" stroke-linecap="round"/>
        <circle cx="84" cy="74" r="58" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="9"/>
        <circle cx="246" cy="74" r="58" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="9"/>
        ${shine('M52 58 Q60 40 78 36')}${shine('M214 58 Q222 40 240 36')}`,
      ),
  },
  {
    id: 'anteojos-sol',
    name: t.accessories.sunglasses,
    category: 'anteojos',
    width: 330,
    height: 140,
    anchor: { x: 0.5, y: 0.46, scale: 0.88, rotation: 0 },
    defaults: { frameColor: '#d9b45a', lensColor: '#3d3546', lensColor2: '#8a6f8f', lensOpacity: 80 },
    fields: lensFields,
    svg: (p) => {
      const lens = 'M24 36 Q86 24 148 38 Q156 96 118 120 Q74 136 44 108 Q18 82 24 36 Z';
      return wrap(
        330,
        140,
        `<defs>${lensGradient(p, true)}</defs>
        <path d="M24 40 L2 34 M306 40 L328 34" stroke="${p.frameColor}" stroke-width="7" stroke-linecap="round"/>
        <path d="M148 40 Q165 32 182 40 M150 56 Q165 50 180 56" fill="none" stroke="${p.frameColor}" stroke-width="6" stroke-linecap="round"/>
        <path d="${lens}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="7" stroke-linejoin="round"/>
        <path d="${lens}" transform="translate(330 0) scale(-1 1)" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="7" stroke-linejoin="round"/>
        ${shine('M44 56 Q52 44 70 42')}${shine('M206 56 Q214 44 232 42')}`,
      );
    },
  },
  {
    id: 'anteojos-retro',
    name: t.accessories.retroGlasses,
    category: 'anteojos',
    width: 330,
    height: 130,
    anchor: { x: 0.5, y: 0.47, scale: 0.88, rotation: 0 },
    defaults: { frameColor: '#f27a9b', lensColor: '#fde3e8', lensColor2: '#fbd3dc', lensOpacity: 35 },
    fields: lensFields,
    svg: (p) => {
      const lens = 'M10 22 Q44 30 80 34 L150 42 Q154 80 130 100 Q100 118 64 110 Q30 102 22 66 Q18 44 10 22 Z';
      return wrap(
        330,
        130,
        `<defs>${lensGradient(p, true)}</defs>
        <path d="M150 50 Q165 40 180 50" fill="none" stroke="${p.frameColor}" stroke-width="9" stroke-linecap="round"/>
        <path d="${lens}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <path d="${lens}" transform="translate(330 0) scale(-1 1)" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <path d="${sparklePath(14, 24, 11)}" fill="#fff"/><path d="${sparklePath(316, 24, 11)}" fill="#fff"/>
        ${shine('M44 60 Q50 48 64 46')}${shine('M206 60 Q212 48 226 46')}`,
      );
    },
  },
  {
    id: 'anteojos-nerd',
    name: t.accessories.nerdGlasses,
    category: 'anteojos',
    width: 330,
    height: 130,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: 0 },
    defaults: { frameColor: '#3d3546', lensColor: '#e8f6f8', lensColor2: '#d3eef2', lensOpacity: 20 },
    fields: lensFields,
    svg: (p) =>
      wrap(
        330,
        130,
        `<defs>${lensGradient(p, true)}</defs>
        <path d="M20 46 L2 40 M310 46 L328 40" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M146 56 Q165 46 184 56" fill="none" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <rect x="20" y="28" width="126" height="84" rx="20" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="12"/>
        <rect x="184" y="28" width="126" height="84" rx="20" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="12"/>
        ${shine('M40 64 Q44 48 60 46')}${shine('M204 64 Q208 48 224 46')}`,
      ),
  },

  /* ---------- otros ---------- */
  {
    id: 'globo',
    name: t.accessories.balloon,
    category: 'otros',
    width: 170,
    height: 280,
    anchor: { x: 0.95, y: 0.75, scale: 0.42, rotation: 8 },
    defaults: { color: '#9fd8e0', text: '1', textColor: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'text', label: t.fields.textOrNumber, type: 'text', maxLength: 3 },
      { key: 'textColor', label: t.fields.textColor, type: 'color' },
    ],
    svg: (p) => {
      const len = Math.max(1, String(p.text).length);
      const fs = Math.min(90, 160 / len);
      return wrap(
        170,
        280,
        `<path d="M85 176 C 78 200, 98 220, 84 244 C 74 260, 90 270, 86 278" fill="none" stroke="#b9a9b5" stroke-width="3" stroke-linecap="round"/>
        <path d="M85 166 L74 182 L96 182 Z" fill="${p.color}"/>
        <ellipse cx="85" cy="88" rx="72" ry="82" fill="${p.color}"/>
        <path d="M42 64 Q50 34 78 24" fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="10" stroke-linecap="round"/>
        <text x="85" y="${92 + fs * 0.05}" text-anchor="middle" dominant-baseline="middle" font-family="${FONT}" font-weight="800" font-size="${fs}" fill="${p.textColor}">${esc(p.text)}</text>`,
      );
    },
  },
  {
    id: 'bigote',
    name: t.accessories.mustache,
    category: 'otros',
    width: 240,
    height: 90,
    anchor: { x: 0.5, y: 0.72, scale: 0.45, rotation: 0 },
    defaults: { color: '#5b4636' },
    fields: [{ key: 'color', label: t.fields.color, type: 'color' }],
    svg: (p) =>
      wrap(
        240,
        90,
        `<path d="M120 30 C 104 8, 66 8, 46 36 C 34 54, 14 58, 4 44 C 8 76, 60 88, 120 56 C 180 88, 232 76, 236 44 C 226 58, 206 54, 194 36 C 174 8, 136 8, 120 30 Z" fill="${p.color}" stroke="${p.color}" stroke-width="4" stroke-linejoin="round"/>`,
      ),
  },
  {
    id: 'rubor',
    name: t.accessories.cheeks,
    category: 'otros',
    width: 320,
    height: 90,
    anchor: { x: 0.5, y: 0.62, scale: 0.8, rotation: 0 },
    defaults: { color: '#f4a6b7', opacity: 60 },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'opacity', label: t.fields.intensity, type: 'range', min: 10, max: 100, step: 5, unit: '%' },
    ],
    svg: (p) =>
      wrap(
        320,
        90,
        `<defs><radialGradient id="blush"><stop offset="0.35" stop-color="${p.color}" stop-opacity="${lensAlpha(p.opacity)}"/><stop offset="1" stop-color="${p.color}" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="56" cy="45" rx="54" ry="38" fill="url(#blush)"/>
        <ellipse cx="264" cy="45" rx="54" ry="38" fill="url(#blush)"/>`,
      ),
  },
  {
    id: 'corazones',
    name: t.accessories.hearts,
    category: 'otros',
    width: 200,
    height: 170,
    anchor: { x: 0.9, y: 0.18, scale: 0.45, rotation: 0 },
    defaults: { color: '#f27a9b', color2: '#f7a8b8' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'color2', label: t.fields.color2, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        200,
        170,
        `<path d="${heartPath(70, 104, 54)}" fill="${p.color}" transform="rotate(-12 70 104)"/>
        <path d="${heartPath(156, 52, 32)}" fill="${p.color2}" transform="rotate(14 156 52)"/>
        <path d="${heartPath(160, 138, 20)}" fill="${p.color2}" transform="rotate(8 160 138)"/>
        <path d="M44 84 Q48 70 60 66" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="7" stroke-linecap="round"/>`,
      ),
  },
  {
    id: 'destellos',
    name: t.accessories.sparkles,
    category: 'otros',
    width: 200,
    height: 170,
    anchor: { x: 0.12, y: 0.25, scale: 0.4, rotation: 0 },
    defaults: { color: '#f9d77e', color2: '#ffffff' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'color2', label: t.fields.color2, type: 'color' },
    ],
    svg: (p) =>
      wrap(
        200,
        170,
        `<path d="${sparklePath(72, 92, 66)}" fill="${p.color}"/>
        <path d="${sparklePath(154, 40, 34)}" fill="${p.color}"/>
        <path d="${sparklePath(160, 132, 22)}" fill="${p.color2}" stroke="${p.color}" stroke-width="3"/>
        <circle cx="20" cy="20" r="8" fill="${p.color2}" stroke="${p.color}" stroke-width="3"/>`,
      ),
  },
  {
    id: 'pajarita',
    name: t.accessories.bowTie,
    category: 'otros',
    width: 220,
    height: 110,
    anchor: { x: 0.5, y: 1.02, scale: 0.4, rotation: 0 },
    defaults: { color: '#9fd8e0', color2: '#ffffff', pattern: 'lunares' },
    fields: [
      { key: 'color', label: t.fields.color, type: 'color' },
      { key: 'pattern', label: t.fields.pattern, type: 'select', options: patternOptions },
      { key: 'color2', label: t.fields.patternColor, type: 'color' },
    ],
    svg: (p) => {
      const tie = 'M110 55 L20 12 Q6 55 20 98 Z M110 55 L200 12 Q214 55 200 98 Z';
      return wrap(
        220,
        110,
        `<defs><clipPath id="tie"><path d="${tie}"/></clipPath></defs>
        <path d="${tie}" fill="${p.color}" stroke="${p.color}" stroke-width="10" stroke-linejoin="round"/>
        ${patternFill('tie', p.pattern, p.color2, 220, 110)}
        <rect x="92" y="34" width="36" height="42" rx="12" fill="${p.color}" stroke="#000" stroke-opacity="0.12" stroke-width="3"/>`,
      );
    },
  },
];

export const accessoryById = (id: string) => ACCESSORIES.find((a) => a.id === id);

export function svgToDataUrl(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
