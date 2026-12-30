import Konva from 'konva';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Circle, Group, Image as KImage, Layer as KLayer, Path, Rect, Stage, Transformer } from 'react-konva';
import { accessoryById, svgToDataUrl } from '../accessories/library';
import { addOutline, trimCanvas } from '../lib/outline';
import { BUTTERFLY_PATH, NOTE_PATH, heartPath, makePieces, sparklePath, starPath, type Piece, type PieceKind } from '../lib/backdrop';
import type { BackgroundSettings, CustomAccessory, Design, Layer, Transform } from '../types';

import { DESIGN_SIZE } from '../lib/design';
const PREVIEW_SCALE = 0.75;

export interface StickerCanvasHandle {
  /** Renderiza el sticker final (con borde, recortado). scale = px reales por px de diseño. */
  render: (scale: number, opts?: { border?: boolean }) => HTMLCanvasElement | null;
}

interface Props {
  design: Design;
  onChange: (update: (d: Design) => Design) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  customAccessories: CustomAccessory[];
  displaySize: number;
  ref?: Ref<StickerCanvasHandle>;
}

function useHtmlImage(src: string | null | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      setImg(null);
      return;
    }
    let alive = true;
    const i = new window.Image();
    i.onload = () => alive && setImg(i);
    i.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return img;
}

const PATHS: Partial<Record<PieceKind, string>> = {
  estrellas: starPath(1, 0.5),
  destellos: sparklePath(1),
  corazones: heartPath(0.9),
  mariposas: BUTTERFLY_PATH,
  notas: NOTE_PATH,
};

function PieceShape({ p }: { p: Piece }) {
  const r = p.size / 2;
  const common = { x: p.x, y: p.y, rotation: p.rotation, opacity: 0.88, listening: false };
  switch (p.kind) {
    case 'confeti': {
      const w = p.size * (0.7 + p.v * 0.6);
      const h = p.size * 0.45;
      return <Rect {...common} width={w} height={h} offsetX={w / 2} offsetY={h / 2} fill={p.color} cornerRadius={2} />;
    }
    case 'lunares':
      return <Circle {...common} radius={r} fill={p.color} />;
    case 'burbujas':
      return (
        <Group {...common}>
          <Circle radius={r} stroke={p.color} strokeWidth={Math.max(1.5, r * 0.18)} />
          <Circle x={-r * 0.35} y={-r * 0.35} radius={r * 0.18} fill={p.color} />
        </Group>
      );
    case 'flores':
      return (
        <Group {...common}>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (Math.PI * 2 * i) / 5;
            return <Circle key={i} x={Math.cos(a) * r * 0.55} y={Math.sin(a) * r * 0.55} radius={r * 0.45} fill={p.color} />;
          })}
          <Circle radius={r * 0.32} fill={p.v > 0.5 ? '#ffffff' : '#f9d77e'} />
        </Group>
      );
    default:
      return <Path {...common} data={PATHS[p.kind]} scaleX={r} scaleY={r} fill={p.color} rotation={p.kind === 'notas' ? (p.rotation % 50) - 25 : p.rotation} />;
  }
}

function Backdrop({ bg }: { bg: BackgroundSettings }) {
  const pieces = useMemo(() => makePieces(bg), [bg]);
  return (
    <>
      {pieces.map((p, i) => (
        <PieceShape key={i} p={p} />
      ))}
    </>
  );
}

interface ItemProps {
  id: string;
  image: HTMLImageElement | null;
  width: number;
  height: number;
  t: Transform;
  onSelect: (id: string) => void;
  onCommit: (id: string, t: Transform) => void;
  onLive: () => void;
}

function Item({ id, image, width, height, t, onSelect, onCommit, onLive }: ItemProps) {
  // cuando la imagen termina de cargar (o cambia), hay que recalcular el borde
  useEffect(() => {
    if (image) onLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image]);
  if (!image) return null;
  const commit = (e: Konva.KonvaEventObject<Event>) => {
    const n = e.target;
    onCommit(id, { x: n.x(), y: n.y(), scaleX: n.scaleX(), scaleY: n.scaleY(), rotation: n.rotation() });
  };
  return (
    <KImage
      id={id}
      name="item"
      image={image}
      width={width}
      height={height}
      offsetX={width / 2}
      offsetY={height / 2}
      x={t.x}
      y={t.y}
      scaleX={t.scaleX}
      scaleY={t.scaleY}
      rotation={t.rotation}
      draggable
      onMouseDown={() => onSelect(id)}
      onTap={() => onSelect(id)}
      onDragMove={onLive}
      onTransform={onLive}
      onDragEnd={commit}
      onTransformEnd={commit}
    />
  );
}

function AccessoryItem({ layer, custom, ...rest }: { layer: Layer; custom: CustomAccessory[] } & Omit<ItemProps, 'id' | 'image' | 'width' | 'height' | 't'>) {
  const def = layer.type === 'svg' ? accessoryById(layer.ref) : undefined;
  const cust = layer.type === 'image' ? custom.find((c) => c.id === layer.ref) : undefined;
  const src = useMemo(() => (def ? svgToDataUrl(def.svg({ ...def.defaults, ...layer.props })) : cust?.dataUrl), [def, cust, layer.props]);
  const image = useHtmlImage(src);
  const width = def?.width ?? cust?.width ?? 100;
  const height = def?.height ?? cust?.height ?? 100;
  return <Item id={layer.id} image={image} width={width} height={height} t={layer} {...rest} />;
}

export function StickerCanvas({ design, onChange, selectedId, onSelect, customAccessories, displaySize, ref }: Props) {
  const stageRef = useRef<Konva.Stage>(null);
  const contentRef = useRef<Konva.Layer>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const faceImg = useHtmlImage(design.faceSrc);
  const [border, setBorder] = useState<{ canvas: HTMLCanvasElement; pad: number } | null>(null);
  const timer = useRef<number | null>(null);
  const stageScale = displaySize / DESIGN_SIZE;

  const capture = useCallback(
    (scale: number) => {
      const layer = contentRef.current;
      const tr = trRef.current;
      if (!layer) return null;
      const wasVisible = tr?.visible();
      tr?.visible(false);
      const c = layer.toCanvas({ x: 0, y: 0, width: displaySize, height: displaySize, pixelRatio: scale / stageScale });
      tr?.visible(wasVisible ?? true);
      return c;
    },
    [displaySize, stageScale],
  );

  const computeBorder = useCallback(() => {
    const c = capture(PREVIEW_SCALE);
    if (!c) return;
    const b = design.border;
    const res = addOutline(c, { ...b, shadow: false, scale: PREVIEW_SCALE });
    setBorder(res);
  }, [capture, design.border]);

  const scheduleBorder = useCallback(() => {
    if (timer.current) cancelAnimationFrame(timer.current);
    timer.current = requestAnimationFrame(() => {
      timer.current = null;
      computeBorder();
    });
  }, [computeBorder]);

  // recalcular el borde cuando cambia el diseño o cargan imágenes
  useEffect(() => {
    const id = window.setTimeout(computeBorder, 30);
    return () => window.clearTimeout(id);
  }, [design, faceImg, displaySize, customAccessories, computeBorder]);

  useImperativeHandle(
    ref,
    () => ({
      render: (scale, opts) => {
        const c = capture(scale);
        if (!c) return null;
        const trimmed = trimCanvas(c);
        if (opts?.border === false) return trimmed;
        return trimCanvas(addOutline(trimmed, { ...design.border, scale }).canvas);
      },
    }),
    [capture, design.border],
  );

  // transformer sobre el seleccionado
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const node = selectedId ? stage.findOne('#' + selectedId) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  });

  const commit = (id: string, t: Transform) => {
    onChange((d) =>
      id === 'face' ? { ...d, face: t } : { ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...t } : l)) },
    );
  };

  const itemEvents = { onSelect, onCommit: commit, onLive: scheduleBorder };
  const behind = design.layers.filter((l) => l.behind);
  const front = design.layers.filter((l) => !l.behind);
  const bg = design.background;

  return (
    <Stage
      ref={stageRef}
      width={displaySize}
      height={displaySize}
      scaleX={stageScale}
      scaleY={stageScale}
      onMouseDown={(e) => e.target === e.target.getStage() && onSelect(null)}
      onTouchStart={(e) => e.target === e.target.getStage() && onSelect(null)}
    >
      <KLayer listening={false}>
        {border && (
          <KImage
            image={border.canvas}
            x={-border.pad / PREVIEW_SCALE}
            y={-border.pad / PREVIEW_SCALE}
            width={border.canvas.width / PREVIEW_SCALE}
            height={border.canvas.height / PREVIEW_SCALE}
          />
        )}
      </KLayer>
      <KLayer ref={contentRef}>
        {bg.kind === 'circle' && (
          <Group x={DESIGN_SIZE / 2} y={DESIGN_SIZE / 2} listening={false}>
            <Circle radius={bg.radius} fill={bg.color} />
            {bg.confetti && <Backdrop bg={bg} />}
          </Group>
        )}
        {behind.map((l) => (
          <AccessoryItem key={l.id} layer={l} custom={customAccessories} {...itemEvents} />
        ))}
        {faceImg && (
          <Item id="face" image={faceImg} width={faceImg.width} height={faceImg.height} t={design.face} {...itemEvents} />
        )}
        {front.map((l) => (
          <AccessoryItem key={l.id} layer={l} custom={customAccessories} {...itemEvents} />
        ))}
        <Transformer
          ref={trRef}
          rotationSnaps={[0, 90, 180, 270]}
          rotationSnapTolerance={4}
          anchorSize={12}
          anchorCornerRadius={6}
          borderStroke="#f27a9b"
          anchorStroke="#f27a9b"
          anchorFill="#fff"
          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
          rotateAnchorOffset={28}
        />
      </KLayer>
    </Stage>
  );
}
