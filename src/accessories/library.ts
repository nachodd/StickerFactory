import type { PropValue } from '../types';

export type Field =
  | { key: string; label: string; type: 'color' }
  | { key: string; label: string; type: 'text'; maxLength?: number }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[] };

export interface AccessoryDef {
  id: string;
  name: string;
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

const tipOptions = [
  { value: 'bola', label: 'Pompón' },
  { value: 'corazon', label: 'Corazón' },
  { value: 'estrella', label: 'Estrella' },
  { value: 'flor', label: 'Flor' },
];
const patternOptions = [
  { value: 'rayas', label: 'Rayas' },
  { value: 'lunares', label: 'Lunares' },
  { value: 'liso', label: 'Liso' },
];

export const ACCESSORIES: AccessoryDef[] = [
  {
    id: 'bonete',
    name: 'Bonete',
    width: 200,
    height: 250,
    anchor: { x: 0.62, y: 0.02, scale: 0.55, rotation: 18 },
    defaults: { color: '#f7a8b8', color2: '#fde3e8', pattern: 'rayas', tipStyle: 'bola', tipColor: '#f9c88b' },
    fields: [
      { key: 'color', label: 'Color', type: 'color' },
      { key: 'pattern', label: 'Diseño', type: 'select', options: patternOptions },
      { key: 'color2', label: 'Color del diseño', type: 'color' },
      { key: 'tipStyle', label: 'Punta', type: 'select', options: tipOptions },
      { key: 'tipColor', label: 'Color de la punta', type: 'color' },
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
  {
    id: 'corona',
    name: 'Corona',
    width: 260,
    height: 190,
    anchor: { x: 0.5, y: -0.08, scale: 0.75, rotation: 0 },
    defaults: { color: '#f9c08f', tipStyle: 'corazon', tipColor: '#f4a6b7', text: '2', textColor: '#ffffff' },
    fields: [
      { key: 'color', label: 'Color', type: 'color' },
      { key: 'text', label: 'Texto / número', type: 'text', maxLength: 6 },
      { key: 'textColor', label: 'Color del texto', type: 'color' },
      { key: 'tipStyle', label: 'Puntas', type: 'select', options: tipOptions },
      { key: 'tipColor', label: 'Color de las puntas', type: 'color' },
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
  },
  {
    id: 'anteojos-corazon',
    name: 'Anteojos corazón',
    width: 330,
    height: 140,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: -4 },
    defaults: { frameColor: '#9fd8e0', lensColor: '#fbd3dc', lensColor2: '#fbe6bf', text1: 'MATI', text2: 'LDE', textColor: '#f4a6b7' },
    fields: [
      { key: 'frameColor', label: 'Marco', type: 'color' },
      { key: 'lensColor', label: 'Vidrio (arriba)', type: 'color' },
      { key: 'lensColor2', label: 'Vidrio (abajo)', type: 'color' },
      { key: 'text1', label: 'Texto izquierdo', type: 'text', maxLength: 6 },
      { key: 'text2', label: 'Texto derecho', type: 'text', maxLength: 6 },
      { key: 'textColor', label: 'Color del texto', type: 'color' },
    ],
    svg: (p) => {
      const fs = (t: PropValue) => Math.min(30, 110 / Math.max(1, String(t).length));
      return wrap(
        330,
        140,
        `<defs><linearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color="${p.lensColor}"/><stop offset="0.5" stop-color="${p.lensColor2}"/></linearGradient></defs>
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
    name: 'Anteojos estrella',
    width: 330,
    height: 150,
    anchor: { x: 0.5, y: 0.47, scale: 0.85, rotation: 0 },
    defaults: { frameColor: '#f7c948', lensColor: '#fff3c4', lensColor2: '#ffe08a' },
    fields: [
      { key: 'frameColor', label: 'Marco', type: 'color' },
      { key: 'lensColor', label: 'Vidrio (arriba)', type: 'color' },
      { key: 'lensColor2', label: 'Vidrio (abajo)', type: 'color' },
    ],
    svg: (p) =>
      wrap(
        330,
        150,
        `<defs><linearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color="${p.lensColor}"/><stop offset="0.5" stop-color="${p.lensColor2}"/></linearGradient></defs>
        <path d="M14 60 L0 52" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M316 60 L330 52" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="M145 70 Q165 56 185 70" fill="none" stroke="${p.frameColor}" stroke-width="10" stroke-linecap="round"/>
        <path d="${starPath(82, 80, 72, 38)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>
        <path d="${starPath(248, 80, 72, 38)}" fill="url(#lens)" stroke="${p.frameColor}" stroke-width="11" stroke-linejoin="round"/>`,
      ),
  },
  {
    id: 'mono',
    name: 'Moño',
    width: 240,
    height: 170,
    anchor: { x: 0.78, y: 0.1, scale: 0.5, rotation: 15 },
    defaults: { color: '#f7a8b8', color2: '#ffffff', pattern: 'liso' },
    fields: [
      { key: 'color', label: 'Color', type: 'color' },
      { key: 'pattern', label: 'Diseño', type: 'select', options: patternOptions },
      { key: 'color2', label: 'Color del diseño', type: 'color' },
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
    name: 'Flor',
    width: 160,
    height: 160,
    anchor: { x: 0.2, y: 0.12, scale: 0.4, rotation: 0 },
    defaults: { color: '#f9b4c6', center: '#f9d77e' },
    fields: [
      { key: 'color', label: 'Pétalos', type: 'color' },
      { key: 'center', label: 'Centro', type: 'color' },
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
    name: 'Texto',
    width: 320,
    height: 110,
    anchor: { x: 0.5, y: 0.95, scale: 0.8, rotation: -6 },
    defaults: { text: '¡Feliz cumple!', color: '#f27a9b', stroke: '#ffffff' },
    fields: [
      { key: 'text', label: 'Texto', type: 'text', maxLength: 24 },
      { key: 'color', label: 'Color', type: 'color' },
      { key: 'stroke', label: 'Contorno', type: 'color' },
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
];

export const accessoryById = (id: string) => ACCESSORIES.find((a) => a.id === id);

export function svgToDataUrl(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
