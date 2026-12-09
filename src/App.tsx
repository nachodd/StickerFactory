import { useCallback, useEffect, useRef, useState } from 'react';
import { CutoutEditor } from './components/CutoutEditor';
import { AccessoriesPanel, BorderPanel, ExportPanel } from './components/Panels';
import { SheetView } from './components/SheetView';
import { StickerCanvas, type StickerCanvasHandle } from './components/StickerCanvas';
import { createDesign, newAccessoryLayer, newCustomLayer } from './lib/design';
import { exportPrintPng, exportWhatsApp, renderAtSize } from './lib/export';
import { canvasToBlob, downloadBlob, fileToDataUrl, imageToCanvas, loadImage, uid } from './lib/image';
import { storage } from './lib/storage';
import type { CustomAccessory, Design, SavedSticker } from './types';

type View = 'upload' | 'cutout' | 'edit' | 'sheet';
type Tab = 'accesorios' | 'borde' | 'exportar';

export default function App() {
  const [view, setView] = useState<View>('upload');
  const [source, setSource] = useState<string | null>(null);
  const [design, setDesign] = useState<Design | null>(null);
  const [history, setHistory] = useState<Design[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('accesorios');
  const [custom, setCustom] = useState<CustomAccessory[]>([]);
  const [saved, setSaved] = useState<SavedSticker[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [bgStyle, setBgStyle] = useState<'wood' | 'checker' | 'dark'>('wood');
  const canvasRef = useRef<StickerCanvasHandle>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState(600);

  useEffect(() => {
    storage.all<CustomAccessory>('accessories').then(setCustom);
    storage.all<SavedSticker>('stickers').then((s) => setSaved(s.sort((a, b) => b.createdAt - a.createdAt)));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // el lienzo se adapta al espacio disponible
  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const s = Math.floor(Math.min(e.contentRect.width, e.contentRect.height) - 24);
      setDisplaySize(Math.max(280, Math.min(760, s)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const designRef = useRef<Design | null>(design);
  designRef.current = design;
  const update = useCallback((fn: (d: Design) => Design) => {
    const d = designRef.current;
    if (!d) return;
    const next = fn(d);
    if (next === d) return;
    designRef.current = next;
    setHistory((h) => [...h.slice(-40), d]);
    setDesign(next);
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      setDesign(h[h.length - 1]);
      return h.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    if (view !== 'edit') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && selectedId !== 'face') {
        update((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== selectedId) }));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, selectedId, undo, update]);

  async function onFile(file: File | undefined) {
    if (!file || !file.type.startsWith('image/')) return;
    setSource(await fileToDataUrl(file));
    setView('cutout');
  }

  async function onCutoutDone(dataUrl: string) {
    const img = await loadImage(dataUrl);
    setDesign((prev) => {
      if (prev) {
        // cambiar de cara manteniendo accesorios y borde
        const s = Math.min(440 / img.height, 480 / img.width);
        return { ...prev, faceSrc: dataUrl, faceSize: { w: img.width, h: img.height }, face: { ...prev.face, scaleX: s, scaleY: s } };
      }
      return createDesign(dataUrl, img.width, img.height);
    });
    setHistory([]);
    setSelectedId(null);
    setView('edit');
  }

  function addAccessory(defId: string) {
    if (!design) return;
    const layer = newAccessoryLayer(design, defId);
    if (!layer) return;
    update((d) => ({ ...d, layers: [...d.layers, layer] }));
    setSelectedId(layer.id);
  }

  function addCustom(c: CustomAccessory) {
    if (!design) return;
    const layer = newCustomLayer(design, c);
    update((d) => ({ ...d, layers: [...d.layers, layer] }));
    setSelectedId(layer.id);
  }

  async function uploadCustom(file: File) {
    const img = await loadImage(await fileToDataUrl(file));
    const c = imageToCanvas(img, 1200);
    const acc: CustomAccessory = {
      id: uid(),
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 18),
      dataUrl: c.toDataURL('image/png'),
      width: c.width,
      height: c.height,
    };
    await storage.put('accessories', acc);
    setCustom((l) => [...l, acc]);
    addCustom(acc);
  }

  async function deleteCustom(id: string) {
    await storage.remove('accessories', id);
    setCustom((l) => l.filter((c) => c.id !== id));
  }

  async function withBusy(fn: () => Promise<void>) {
    setBusy(true);
    setSelectedId(null);
    await new Promise((r) => setTimeout(r, 50)); // que se oculte el transformador
    try {
      await fn();
    } catch (e) {
      console.error(e);
      setToast('Algo falló al exportar 😕');
    } finally {
      setBusy(false);
    }
  }

  const printPng = (cm: number) =>
    withBusy(async () => {
      const b = await exportPrintPng(canvasRef.current!, cm);
      if (b) downloadBlob(b, `sticker-${cm}cm.png`);
    });

  const whatsapp = () =>
    withBusy(async () => {
      const b = await exportWhatsApp(canvasRef.current!);
      if (b) downloadBlob(b, b.type === 'image/webp' ? 'sticker-whatsapp.webp' : 'sticker-whatsapp.png');
    });

  const saveToCollection = (name: string) =>
    withBusy(async () => {
      const c = renderAtSize(canvasRef.current!, 1800);
      if (!c || !design) return;
      const s: SavedSticker = {
        id: uid(),
        name,
        createdAt: Date.now(),
        png: await canvasToBlob(c),
        widthPx: c.width,
        heightPx: c.height,
        design,
      };
      await storage.put('stickers', s);
      setSaved((l) => [s, ...l]);
      setToast(`“${name}” guardado en tu colección ★`);
    });

  /* ---------------- vistas ---------------- */

  const header = (
    <header className="top">
      <div className="brand" onClick={() => setView(design ? 'edit' : 'upload')}>
        <span className="logo">✿</span> Fábrica de Stickers
      </div>
      <nav>
        {design && view !== 'edit' && view !== 'cutout' && (
          <button className="btn ghost" onClick={() => setView('edit')}>
            Editor
          </button>
        )}
        <label className="btn ghost">
          Nueva foto
          <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <button className={`btn ${view === 'sheet' ? 'primary' : 'ghost'}`} onClick={() => setView('sheet')}>
          Mi colección · {saved.length}
        </button>
      </nav>
    </header>
  );

  if (view === 'upload' || (view === 'edit' && !design)) {
    return (
      <div className="app">
        {header}
        <Dropzone onFile={onFile} />
      </div>
    );
  }

  if (view === 'cutout' && source) {
    return (
      <div className="app">
        {header}
        <CutoutEditor source={source} onDone={onCutoutDone} onCancel={() => setView(design ? 'edit' : 'upload')} />
      </div>
    );
  }

  if (view === 'sheet') {
    return (
      <div className="app">
        {header}
        <SheetView
          stickers={saved}
          onBack={() => setView(design ? 'edit' : 'upload')}
          onDelete={async (id) => {
            await storage.remove('stickers', id);
            setSaved((l) => l.filter((s) => s.id !== id));
          }}
          onEdit={(s) => {
            setDesign(s.design);
            setHistory([]);
            setSelectedId(null);
            setView('edit');
          }}
        />
      </div>
    );
  }

  return (
    <div className="app">
      {header}
      <div className="editor">
        <div className={`stage-box bg-${bgStyle}`} ref={stageBoxRef}>
          {design && (
            <StickerCanvas
              ref={canvasRef}
              design={design}
              onChange={update}
              selectedId={selectedId}
              onSelect={setSelectedId}
              customAccessories={custom}
              displaySize={displaySize}
            />
          )}
          <div className="stage-tools">
            <button className="btn sm" onClick={undo} disabled={!history.length} title="Deshacer (⌘Z)">
              ↶
            </button>
            <button className="btn sm" onClick={() => source && setView('cutout')} disabled={!source} title="Volver a recortar la foto">
              ✂︎ Recorte
            </button>
            <div className="seg mini">
              {(['wood', 'checker', 'dark'] as const).map((b) => (
                <button key={b} className={bgStyle === b ? 'on' : ''} onClick={() => setBgStyle(b)} title="Fondo de la vista previa">
                  <i className={`dot bg-${b}`} />
                </button>
              ))}
            </div>
          </div>
          {busy && (
            <div className="overlay">
              <div className="spinner" />
              <p>Generando…</p>
            </div>
          )}
        </div>
        <aside className="panel">
          <div className="tabs">
            <button className={tab === 'accesorios' ? 'on' : ''} onClick={() => setTab('accesorios')}>
              Accesorios
            </button>
            <button className={tab === 'borde' ? 'on' : ''} onClick={() => setTab('borde')}>
              Borde y fondo
            </button>
            <button className={tab === 'exportar' ? 'on' : ''} onClick={() => setTab('exportar')}>
              Exportar
            </button>
          </div>
          <div className="panel-body">
            {design && tab === 'accesorios' && (
              <AccessoriesPanel
                design={design}
                onChange={update}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onAdd={addAccessory}
                onAddCustom={addCustom}
                custom={custom}
                onUploadCustom={uploadCustom}
                onDeleteCustom={deleteCustom}
              />
            )}
            {design && tab === 'borde' && <BorderPanel design={design} onChange={update} />}
            {tab === 'exportar' && <ExportPanel busy={busy} onPrintPng={printPng} onWhatsApp={whatsapp} onSave={saveToCollection} />}
            <p className="hint small">Tip: arrastrá, girá y escalá la cara y los accesorios directamente sobre el sticker.</p>
          </div>
        </aside>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Dropzone({ onFile }: { onFile: (f: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`dropzone ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFile(e.dataTransfer.files?.[0]);
      }}
    >
      <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <div className="drop-inner">
        <div className="drop-icon">📸</div>
        <h1>Subí una foto</h1>
        <p>
          Arrastrala acá o hacé clic. La IA recorta la cara en tu navegador — la foto no se sube a ningún lado.
          <br />
          Si ya la tenés recortada (PNG transparente), se usa tal cual.
        </p>
      </div>
    </label>
  );
}
