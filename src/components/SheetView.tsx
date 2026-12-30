import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { cmToPx, setPngDpi } from '../lib/export';
import { canvasToBlob, downloadBlob, loadImage } from '../lib/image';
import { addOutline } from '../lib/outline';
import type { SavedSticker } from '../types';

const PAPERS = {
  A4: { w: 210, h: 297, label: 'A4' },
  Letter: { w: 215.9, h: 279.4, label: t.sheet.letter },
} as const;
type Paper = keyof typeof PAPERS;

interface Entry {
  cm: number;
  qty: number;
}

interface Placed {
  sticker: SavedSticker;
  x: number;
  y: number;
  w: number;
  h: number;
}

function layout(stickers: SavedSticker[], entries: Record<string, Entry>, paper: Paper, margin: number, gap: number) {
  const P = PAPERS[paper];
  const items: { s: SavedSticker; w: number; h: number }[] = [];
  for (const s of stickers) {
    const e = entries[s.id];
    if (!e || e.qty <= 0) continue;
    const longest = e.cm * 10;
    const k = longest / Math.max(s.widthPx, s.heightPx);
    for (let i = 0; i < e.qty; i++) items.push({ s, w: s.widthPx * k, h: s.heightPx * k });
  }
  items.sort((a, b) => b.h - a.h);

  const pages: Placed[][] = [[]];
  let x = margin, y = margin, rowH = 0;
  const maxX = P.w - margin, maxY = P.h - margin;
  for (const it of items) {
    if (it.w > maxX - margin || it.h > maxY - margin) continue; // no entra en la hoja
    if (x + it.w > maxX) {
      x = margin;
      y += rowH + gap;
      rowH = 0;
    }
    if (y + it.h > maxY) {
      pages.push([]);
      x = margin;
      y = margin;
      rowH = 0;
    }
    pages[pages.length - 1].push({ sticker: it.s, x, y, w: it.w, h: it.h });
    x += it.w + gap;
    rowH = Math.max(rowH, it.h);
  }
  return { pages: pages.filter((p, i) => p.length || i === 0), paper: P };
}

export function SheetView({
  stickers,
  onDelete,
  onEdit,
  onBack,
  onExport,
  onImport,
}: {
  stickers: SavedSticker[];
  onExport: () => void;
  onImport: (f: File) => void;
  onDelete: (id: string) => void;
  onEdit: (s: SavedSticker) => void;
  onBack: () => void;
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [paper, setPaper] = useState<Paper>('A4');
  const [gap, setGap] = useState(3);
  const [cutLine, setCutLine] = useState(true);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const urls = useMemo(() => Object.fromEntries(stickers.map((s) => [s.id, URL.createObjectURL(s.png)])), [stickers]);
  useEffect(() => () => Object.values(urls).forEach(URL.revokeObjectURL), [urls]);

  useEffect(() => {
    setEntries((prev) => {
      const next = { ...prev };
      for (const s of stickers) if (!next[s.id]) next[s.id] = { cm: 5, qty: 1 };
      return next;
    });
  }, [stickers]);

  const margin = 8;
  const { pages, paper: P } = useMemo(() => layout(stickers, entries, paper, margin, gap), [stickers, entries, paper, gap]);
  const pageIdx = Math.min(page, pages.length - 1);

  // vista previa
  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    const scale = 2; // px por mm
    c.width = P.w * scale;
    c.height = P.h * scale;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    let alive = true;
    (async () => {
      for (const p of pages[pageIdx] ?? []) {
        const img = await loadImage(urls[p.sticker.id]);
        if (!alive) return;
        ctx.drawImage(img, p.x * scale, p.y * scale, p.w * scale, p.h * scale);
        if (cutLine) {
          ctx.strokeStyle = 'rgba(0,0,0,0.12)';
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(p.x * scale, p.y * scale, p.w * scale, p.h * scale);
          ctx.setLineDash([]);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [pages, pageIdx, P, urls, cutLine]);

  /** Imagen del sticker a 300 dpi para su tamaño, con línea de corte opcional */
  async function stickerImage(s: SavedSticker, wmm: number): Promise<HTMLCanvasElement> {
    const img = await loadImage(urls[s.id]);
    const targetW = cmToPx(wmm / 10);
    const c = document.createElement('canvas');
    c.width = targetW;
    c.height = Math.round((img.height / img.width) * targetW);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (!cutLine) return c;
    const pxPerMm = targetW / wmm;
    const res = addOutline(c, { width: 0.25 * pxPerMm, color: '#8a8a8a', smooth: 0, outlineWidth: 0, outlineColor: '#000', shadow: false, scale: 1 });
    return res.canvas;
  }

  async function renderPages(): Promise<HTMLCanvasElement[]> {
    const out: HTMLCanvasElement[] = [];
    const pxPerMm = 300 / 25.4;
    const cache = new Map<string, HTMLCanvasElement>();
    for (const pg of pages) {
      const c = document.createElement('canvas');
      c.width = Math.round(P.w * pxPerMm);
      c.height = Math.round(P.h * pxPerMm);
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      for (const p of pg) {
        const key = `${p.sticker.id}-${p.w.toFixed(2)}`;
        if (!cache.has(key)) cache.set(key, await stickerImage(p.sticker, p.w));
        const im = cache.get(key)!;
        // la línea de corte agrega un poquito alrededor: la centramos
        const extra = (im.width / pxPerMm - p.w) / 2;
        ctx.drawImage(im, (p.x - extra) * pxPerMm, (p.y - extra) * pxPerMm, im.width, im.height);
      }
      out.push(c);
    }
    return out;
  }

  async function downloadPdf() {
    setBusy(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: [P.w, P.h] });
      const canvases = await renderPages();
      canvases.forEach((c, i) => {
        if (i > 0) doc.addPage([P.w, P.h]);
        doc.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, P.w, P.h, undefined, 'FAST');
      });
      doc.save(`stickers-${P.label}.pdf`);
    } finally {
      setBusy(false);
    }
  }

  async function downloadPng() {
    setBusy(true);
    try {
      const canvases = await renderPages();
      for (let i = 0; i < canvases.length; i++) {
        downloadBlob(await setPngDpi(await canvasToBlob(canvases[i]), 300), `stickers-${P.label}-${t.files.sheet}${i + 1}.png`);
      }
    } finally {
      setBusy(false);
    }
  }

  const setEntry = (id: string, patch: Partial<Entry>) => setEntries((e) => ({ ...e, [id]: { ...e[id], ...patch } }));

  return (
    <div className="sheet">
      <section className="sheet-list">
        <div className="row between">
          <h2>{t.sheet.title}</h2>
          <button className="btn ghost" onClick={onBack}>
            {t.sheet.back}
          </button>
        </div>
        <div className="row wrap">
          <label className="btn sm" title={t.sheet.importTitle}>
            {t.sheet.import}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImport(f);
                e.target.value = '';
              }}
            />
          </label>
          <button className="btn sm" disabled={!stickers.length} onClick={onExport} title={t.sheet.exportTitle}>
            {t.sheet.export}
          </button>
        </div>
        {stickers.length === 0 && <p className="hint">{t.sheet.empty}</p>}
        <ul className="saved">
          {stickers.map((s) => {
            const e = entries[s.id] ?? { cm: 5, qty: 1 };
            return (
              <li key={s.id}>
                <div className="thumb checker">
                  <img src={urls[s.id]} alt="" />
                </div>
                <div className="saved-info">
                  <b>{s.name}</b>
                  <label>
                    {t.sheet.size}
                    <input type="number" min={1.5} max={20} step={0.5} value={e.cm} onChange={(ev) => setEntry(s.id, { cm: +ev.target.value })} /> cm
                  </label>
                  <label>
                    {t.sheet.quantity}
                    <input type="number" min={0} max={60} value={e.qty} onChange={(ev) => setEntry(s.id, { qty: +ev.target.value })} />
                  </label>
                  <div className="row">
                    <button className="btn sm" onClick={() => onEdit(s)}>
                      {t.sheet.edit}
                    </button>
                    <button className="btn sm danger" onClick={() => confirm(t.sheet.confirmRemove(s.name)) && onDelete(s.id)}>
                      {t.sheet.remove}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sheet-preview">
        <div className="row wrap">
          <div className="seg">
            {(Object.keys(PAPERS) as Paper[]).map((k) => (
              <button key={k} className={paper === k ? 'on' : ''} onClick={() => setPaper(k)}>
                {PAPERS[k].label}
              </button>
            ))}
          </div>
          <label className="inline">
            {t.sheet.gap}
            <input type="number" min={0} max={15} value={gap} onChange={(e) => setGap(+e.target.value)} /> mm
          </label>
          <label className="check">
            <input type="checkbox" checked={cutLine} onChange={(e) => setCutLine(e.target.checked)} />
            {t.sheet.cutLine}
          </label>
        </div>
        <canvas ref={previewRef} className="page-preview" />
        {pages.length > 1 && (
          <div className="row center">
            <button className="btn sm" disabled={pageIdx === 0} onClick={() => setPage(pageIdx - 1)}>
              ‹
            </button>
            <span>
              {t.sheet.pageOf(pageIdx + 1, pages.length)}
            </span>
            <button className="btn sm" disabled={pageIdx >= pages.length - 1} onClick={() => setPage(pageIdx + 1)}>
              ›
            </button>
          </div>
        )}
        <div className="row center">
          <button className="btn primary" disabled={busy || !pages[0]?.length} onClick={downloadPdf}>
            {busy ? t.sheet.generating : t.sheet.downloadPdf}
          </button>
          <button className="btn" disabled={busy || !pages[0]?.length} onClick={downloadPng}>
            PNG 300 dpi
          </button>
        </div>
        <p className="hint center">{t.sheet.printHint}</p>
      </section>
    </div>
  );
}
