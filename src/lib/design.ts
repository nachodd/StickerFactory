import { accessoryById } from '../accessories/library';
import { t } from '../i18n';
import type { BorderSettings, CustomAccessory, Design, Layer } from '../types';
import { uid } from './image';

export const DESIGN_SIZE = 800;

export const BORDER_PRESETS: { name: string; border: Partial<BorderSettings> }[] = [
  { name: t.border.presets.classicWhite, border: { width: 14, color: '#ffffff', smooth: 10, outlineWidth: 0 } },
  { name: t.border.presets.whitePink, border: { width: 12, color: '#ffffff', smooth: 10, outlineWidth: 5, outlineColor: '#f4a6b7' } },
  { name: t.border.presets.thickPastel, border: { width: 20, color: '#fde3e8', smooth: 14, outlineWidth: 0 } },
  { name: t.border.presets.thin, border: { width: 6, color: '#ffffff', smooth: 4, outlineWidth: 0 } },
  { name: t.border.presets.none, border: { width: 0, outlineWidth: 0 } },
];

export function createDesign(faceSrc: string, w: number, h: number): Design {
  const s = Math.min(440 / h, 480 / w);
  return {
    faceSrc,
    faceSize: { w, h },
    face: { x: DESIGN_SIZE / 2, y: DESIGN_SIZE / 2 + 50, scaleX: s, scaleY: s, rotation: 0 },
    layers: [],
    border: { width: 14, color: '#ffffff', smooth: 10, outlineWidth: 0, outlineColor: '#f4a6b7', shadow: false },
    background: { kind: 'none', color: '#ffffff', radius: 300, confetti: true, confettiSeed: 7 },
  };
}

function faceBox(d: Design) {
  const w = d.faceSize.w * d.face.scaleX;
  const h = d.faceSize.h * d.face.scaleY;
  return { left: d.face.x - w / 2, top: d.face.y - h / 2, w, h };
}

export function newAccessoryLayer(d: Design, defId: string): Layer | null {
  const def = accessoryById(defId);
  if (!def) return null;
  const b = faceBox(d);
  const scale = (def.anchor.scale * b.w) / def.width;
  return {
    id: uid(),
    type: 'svg',
    ref: defId,
    props: { ...def.defaults },
    x: b.left + def.anchor.x * b.w,
    y: b.top + def.anchor.y * b.h,
    scaleX: scale,
    scaleY: scale,
    rotation: def.anchor.rotation,
  };
}

export function newCustomLayer(d: Design, c: CustomAccessory): Layer {
  const b = faceBox(d);
  const scale = (0.5 * b.w) / c.width;
  return {
    id: uid(),
    type: 'image',
    ref: c.id,
    props: {},
    x: b.left + b.w * 0.5,
    y: b.top + b.h * 0.05,
    scaleX: scale,
    scaleY: scale,
    rotation: 0,
  };
}
