import { useCallback, useEffect, useRef, useState } from 'react';
import { removeBackgroundLocal } from '../lib/bgRemoval';
import { hasTransparency, imageToCanvas, loadImage } from '../lib/image';
import { trimCanvas } from '../lib/outline';

interface Props {
  source: string; // dataURL de la foto subida
  onDone: (cutoutDataUrl: string) => void;
  onCancel: () => void;
}

type Tool = 'erase' | 'restore';
const MAX_SIDE = 1600;
const MAX_UNDO = 25;

export function CutoutEditor({ source, onDone, onCancel }: Props) {
  const viewRef = useRef<HTMLCanvasElement>(null);
  const originalRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const undoRef = useRef<ImageData[]>([]);
  const drawingRef = useRef<{ x: number; y: number } | null>(null);

  const [status, setStatus] = useState<{ label: string; progress: number } | null>({ label: 'Preparando…', progress: 0 });
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('erase');
  const [brush, setBrush] = useState(40);
  const [showGhost, setShowGhost] = useState(true);
  const [undoCount, setUndoCount] = useState(0);
  const [cursor, setCursor] = useState<{ x: number; y: number; r: number } | null>(null);

  const redraw = useCallback(() => {
    const view = viewRef.current;
    const orig = originalRef.current;
    const mask = maskRef.current;
    if (!view || !orig || !mask) return;
    const ctx = view.getContext('2d')!;
    ctx.clearRect(0, 0, view.width, view.height);
    if (showGhost) {
      ctx.globalAlpha = 0.22;
      ctx.drawImage(orig, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(composite(orig, mask), 0, 0);
  }, [showGhost]);

  const setMaskFrom = (img: CanvasImageSource | null) => {
    const orig = originalRef.current!;
    const mask = document.createElement('canvas');
    mask.width = orig.width;
    mask.height = orig.height;
    const m = mask.getContext('2d')!;
    if (img) m.drawImage(img, 0, 0, orig.width, orig.height);
    else {
      m.fillStyle = '#fff';
      m.fillRect(0, 0, mask.width, mask.height);
    }
    maskRef.current = mask;
    undoRef.current = [];
    setUndoCount(0);
  };

  const runAI = useCallback(async () => {
    const orig = originalRef.current;
    if (!orig) return;
    setError(null);
    setStatus({ label: 'Recortando…', progress: 0 });
    try {
      const blob = await new Promise<Blob>((res) => orig.toBlob((b) => res(b!), 'image/png'));
      const out = await removeBackgroundLocal(blob, (label, progress) => setStatus({ label, progress }));
      const url = URL.createObjectURL(out);
      const fg = await loadImage(url);
      URL.revokeObjectURL(url);
      setMaskFrom(fg);
      setStatus(null);
    } catch (e) {
      console.error(e);
      setError('No pude quitar el fondo automáticamente. Podés usar la foto completa y borrar con el pincel.');
      setMaskFrom(null);
      setStatus(null);
    }
  }, []);

  // carga inicial
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const img = await loadImage(source);
      if (cancelled) return;
      const c = imageToCanvas(img, MAX_SIDE);
      originalRef.current = c;
      const view = viewRef.current!;
      view.width = c.width;
      view.height = c.height;
      if (hasTransparency(c)) {
        // ya viene recortada: la máscara es su propio alfa
        setMaskFrom(c);
        setStatus(null);
      } else {
        await runAI();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, runAI]);

  useEffect(() => {
    if (!status) redraw();
  }, [status, redraw, undoCount]);

  const toCanvasCoords = (e: React.PointerEvent) => {
    const view = viewRef.current!;
    const rect = view.getBoundingClientRect();
    const k = view.width / rect.width;
    return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k, k };
  };

  const paint = (from: { x: number; y: number }, to: { x: number; y: number }, k: number) => {
    const mask = maskRef.current!;
    const m = mask.getContext('2d')!;
    m.save();
    m.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
    m.strokeStyle = '#fff';
    m.lineWidth = brush * k;
    m.lineCap = 'round';
    m.lineJoin = 'round';
    m.beginPath();
    m.moveTo(from.x, from.y);
    m.lineTo(to.x + 0.01, to.y);
    m.stroke();
    m.restore();
    redraw();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!maskRef.current || status) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const mask = maskRef.current;
    undoRef.current.push(mask.getContext('2d')!.getImageData(0, 0, mask.width, mask.height));
    if (undoRef.current.length > MAX_UNDO) undoRef.current.shift();
    const p = toCanvasCoords(e);
    drawingRef.current = p;
    paint(p, p, p.k);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const rect = viewRef.current!.getBoundingClientRect();
    setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top, r: brush / 2 });
    if (!drawingRef.current) return;
    const p = toCanvasCoords(e);
    paint(drawingRef.current, p, p.k);
    drawingRef.current = p;
  };

  const onPointerUp = () => {
    if (drawingRef.current) setUndoCount(undoRef.current.length);
    drawingRef.current = null;
  };

  const undo = () => {
    const snap = undoRef.current.pop();
    if (!snap || !maskRef.current) return;
    maskRef.current.getContext('2d')!.putImageData(snap, 0, 0);
    setUndoCount(undoRef.current.length);
    redraw();
  };

  const finish = () => {
    const orig = originalRef.current;
    const mask = maskRef.current;
    if (!orig || !mask) return;
    const trimmed = trimCanvas(composite(orig, mask));
    onDone(trimmed.toDataURL('image/png'));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="cutout">
      <div className="cutout-stage checker">
        <div className="cutout-canvas-wrap" onPointerLeave={() => setCursor(null)}>
          <canvas
            ref={viewRef}
            className="cutout-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {cursor && !status && (
            <div
              className={`brush-cursor ${tool}`}
              style={{ left: cursor.x - cursor.r, top: cursor.y - cursor.r, width: cursor.r * 2, height: cursor.r * 2 }}
            />
          )}
        </div>
        {status && (
          <div className="overlay">
            <div className="spinner" />
            <p>{status.label}</p>
            {status.progress > 0 && status.progress < 1 && (
              <div className="progress">
                <div style={{ width: `${Math.round(status.progress * 100)}%` }} />
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="panel">
        <h2>1 · Recortar</h2>
        <p className="hint">
          La IA quitó el fondo. Usá el pincel para <b>borrar</b> lo que sobra (cuello, hombros, manos) o <b>restaurar</b> partes
          que se comió (pelo, orejas).
        </p>
        {error && <p className="error">{error}</p>}

        <div className="seg">
          <button className={tool === 'erase' ? 'on' : ''} onClick={() => setTool('erase')}>
            Borrar
          </button>
          <button className={tool === 'restore' ? 'on' : ''} onClick={() => setTool('restore')}>
            Restaurar
          </button>
        </div>

        <label className="field">
          <span>Tamaño del pincel · {brush}px</span>
          <input type="range" min={6} max={160} value={brush} onChange={(e) => setBrush(+e.target.value)} />
        </label>

        <label className="check">
          <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} />
          Mostrar la foto original de fondo (tenue)
        </label>

        <div className="row">
          <button className="btn" onClick={undo} disabled={undoCount === 0}>
            ↶ Deshacer
          </button>
          <button className="btn" onClick={runAI} disabled={!!status}>
            Recortar con IA otra vez
          </button>
        </div>
        <button
          className="btn ghost"
          onClick={() => {
            setMaskFrom(null);
            redraw();
          }}
          disabled={!!status}
        >
          Usar la foto entera (sin quitar fondo)
        </button>

        <div className="spacer" />
        <div className="row">
          <button className="btn ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button className="btn primary" onClick={finish} disabled={!!status}>
            Listo, a decorar →
          </button>
        </div>
      </aside>
    </div>
  );
}

function composite(orig: HTMLCanvasElement, mask: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = orig.width;
  c.height = orig.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(orig, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  return c;
}
