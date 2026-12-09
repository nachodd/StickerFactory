import Konva from 'konva';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Circle, Group, Image as KImage, Layer as KLayer, Rect, Stage, Transformer } from 'react-konva';
import { accessoryById, svgToDataUrl } from '../accessories/library';
import { addOutline, trimCanvas } from '../lib/outline';
import type { CustomAccessory, Design, Layer, Transform } from '../types';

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

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONFETTI_COLORS = ['#f7a8b8', '#9fd8e0', '#f9d77e', '#b8e0b0', '#c9b6f2', '#f9c08f'];

function Confetti({ radius, seed }: { radius: number; seed: number }) {
  const pieces = useMemo(() => {
    const rnd = mulberry32(seed);
    return Array.from({ length: 46 }, () => {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * radius * 0.88;
      return {
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        w: 10 + rnd() * 12,
        h: 6 + rnd() * 5,
        r: rnd() * 180,
        c: CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)],
      };
    });
  }, [radius, seed]);
  return (
    <>
      {pieces.map((p, i) => (
        <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} offsetX={p.w / 2} offsetY={p.h / 2} rotation={p.r} fill={p.c} cornerRadius={2} opacity={0.85} />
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
            {bg.confetti && <Confetti radius={bg.radius} seed={bg.confettiSeed} />}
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
