import { useMemo, useState } from 'react';
import { ACCESSORIES, CATEGORIES, accessoryById, svgToDataUrl, type Field } from '../accessories/library';
import { t } from '../i18n';
import { PALETTES, PATTERNS, backdropSettings } from '../lib/backdrop';
import { BORDER_PRESETS } from '../lib/design';
import type { BorderSettings, CustomAccessory, Design, Layer, PropValue } from '../types';

type Update = (fn: (d: Design) => Design) => void;

/* ---------------- Accesorios ---------------- */

export function AccessoriesPanel({
  design,
  onChange,
  selectedId,
  onSelect,
  onAdd,
  onAddCustom,
  custom,
  onUploadCustom,
  onDeleteCustom,
}: {
  design: Design;
  onChange: Update;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAdd: (defId: string) => void;
  onAddCustom: (c: CustomAccessory) => void;
  custom: CustomAccessory[];
  onUploadCustom: (f: File) => void;
  onDeleteCustom: (id: string) => void;
}) {
  const thumbs = useMemo(() => ACCESSORIES.map((a) => ({ a, src: svgToDataUrl(a.svg(a.defaults)) })), []);
  const selected = design.layers.find((l) => l.id === selectedId) ?? null;

  return (
    <>
      {CATEGORIES.map((cat) => (
        <div key={cat.id}>
          <h3>{cat.label}</h3>
          <div className="acc-grid">
            {thumbs
              .filter(({ a }) => a.category === cat.id)
              .map(({ a, src }) => (
                <button key={a.id} className="acc" onClick={() => onAdd(a.id)} title={a.name}>
                  <img src={src} alt="" />
                  <span>{a.name}</span>
                </button>
              ))}
          </div>
        </div>
      ))}
      <h3>{t.layers.myPngs}</h3>
      <div className="acc-grid">
        {custom.map((c) => (
          <div key={c.id} className="acc custom">
            <button onClick={() => onAddCustom(c)} title={c.name}>
              <img src={c.dataUrl} alt="" />
              <span>{c.name}</span>
            </button>
            <button className="x" title={t.layers.removeFromLibrary} onClick={() => onDeleteCustom(c.id)}>
              ×
            </button>
          </div>
        ))}
        <label className="acc upload" title={t.layers.uploadPngTitle}>
          <input
            type="file"
            accept="image/png,image/webp,image/svg+xml"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadCustom(f);
              e.target.value = '';
            }}
          />
          <span className="plus">+</span>
          <span>{t.layers.uploadPng}</span>
        </label>
      </div>

      {design.layers.length > 0 && (
        <>
          <h3>{t.layers.onSticker}</h3>
          <ul className="layers">
            {[...design.layers].reverse().map((l) => (
              <li key={l.id} className={l.id === selectedId ? 'on' : ''} onClick={() => onSelect(l.id)}>
                <span>{layerName(l, custom)}</span>
                {l.behind && <em>{t.layers.behindTag}</em>}
              </li>
            ))}
          </ul>
        </>
      )}

      {selected && <LayerEditor layer={selected} onChange={onChange} onSelect={onSelect} />}
    </>
  );
}

function layerName(l: Layer, custom: CustomAccessory[]) {
  if (l.type === 'svg') return accessoryById(l.ref)?.name ?? l.ref;
  return custom.find((c) => c.id === l.ref)?.name ?? t.layers.image;
}

function LayerEditor({ layer, onChange, onSelect }: { layer: Layer; onChange: Update; onSelect: (id: string | null) => void }) {
  const def = layer.type === 'svg' ? accessoryById(layer.ref) : undefined;
  const setLayer = (patch: Partial<Layer>) =>
    onChange((d) => ({ ...d, layers: d.layers.map((l) => (l.id === layer.id ? { ...l, ...patch } : l)) }));
  const setProp = (k: string, v: PropValue) => setLayer({ props: { ...layer.props, [k]: v } });
  const move = (dir: 1 | -1) =>
    onChange((d) => {
      const i = d.layers.findIndex((l) => l.id === layer.id);
      const j = i + dir;
      if (j < 0 || j >= d.layers.length) return d;
      const arr = [...d.layers];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...d, layers: arr };
    });

  return (
    <div className="card">
      <h3>{def?.name ?? t.layers.image}</h3>
      {def?.fields.map((f) => (
        <FieldInput key={f.key} field={f} value={layer.props[f.key] ?? def.defaults[f.key]} onChange={(v) => setProp(f.key, v)} />
      ))}
      <label className="check">
        <input type="checkbox" checked={!!layer.behind} onChange={(e) => setLayer({ behind: e.target.checked })} />
        {t.layers.behindFace}
      </label>
      <div className="row wrap">
        <button className="btn sm" onClick={() => setLayer({ scaleX: -layer.scaleX })}>
          {t.layers.flip}
        </button>
        <button className="btn sm" onClick={() => move(1)}>
          {t.layers.forward}
        </button>
        <button className="btn sm" onClick={() => move(-1)}>
          {t.layers.backward}
        </button>
        <button
          className="btn sm"
          onClick={() =>
            onChange((d) => {
              const copy = { ...layer, id: Math.random().toString(36).slice(2), x: layer.x + 30, y: layer.y + 30 };
              return { ...d, layers: [...d.layers, copy] };
            })
          }
        >
          {t.layers.duplicate}
        </button>
        <button
          className="btn sm danger"
          onClick={() => {
            onChange((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== layer.id) }));
            onSelect(null);
          }}
        >
          {t.layers.remove}
        </button>
      </div>
    </div>
  );
}

const SWATCHES = ['#ffffff', '#f7a8b8', '#f27a9b', '#fde3e8', '#9fd8e0', '#b8e0b0', '#f9d77e', '#f9c08f', '#c9b6f2', '#5a4a4a'];

function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="colors">
      {SWATCHES.map((c) => (
        <button
          key={c}
          className={`sw ${c.toLowerCase() === value.toLowerCase() ? 'on' : ''}`}
          style={{ background: c }}
          onClick={() => onChange(c)}
          aria-label={c}
        />
      ))}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} title={t.layers.otherColor} />
    </div>
  );
}

function FieldInput({ field, value, onChange }: { field: Field; value: PropValue; onChange: (v: PropValue) => void }) {
  return (
    <label className="field">
      <span>{field.label}</span>
      {field.type === 'color' && <ColorInput value={String(value)} onChange={onChange} />}
      {field.type === 'text' && (
        <input type="text" value={String(value)} maxLength={field.maxLength} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'range' && (
        <span className="range-row">
          <input
            type="range"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={Number(value)}
            onChange={(e) => onChange(+e.target.value)}
          />
          <output>
            {Number(value)}
            {field.unit ?? ''}
          </output>
        </span>
      )}
      {field.type === 'select' && (
        <div className="seg">
          {field.options.map((o) => (
            <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      )}
    </label>
  );
}

/* ---------------- Borde y fondo ---------------- */

export function BorderPanel({ design, onChange }: { design: Design; onChange: Update }) {
  const b = design.border;
  const bg = design.background;
  const setB = (patch: Partial<BorderSettings>) => onChange((d) => ({ ...d, border: { ...d.border, ...patch } }));
  const deco = backdropSettings(bg);
  const setBg = (patch: Partial<Design['background']>) => onChange((d) => ({ ...d, background: { ...d.background, ...patch } }));

  return (
    <>
      <h3>{t.border.quickStyles}</h3>
      <div className="row wrap">
        {BORDER_PRESETS.map((p) => (
          <button key={p.name} className="btn sm" onClick={() => setB(p.border)}>
            {p.name}
          </button>
        ))}
      </div>

      <h3>{t.border.title}</h3>
      <Slider label={t.border.thickness} value={b.width} min={0} max={40} onChange={(v) => setB({ width: v })} />
      <label className="field">
        <span>{t.border.color}</span>
        <ColorInput value={b.color} onChange={(v) => setB({ color: v })} />
      </label>
      <Slider
        label={t.border.smooth}
        value={b.smooth}
        min={0}
        max={40}
        onChange={(v) => setB({ smooth: v })}
      />

      <h3>{t.border.second}</h3>
      <Slider label={t.border.thickness} value={b.outlineWidth} min={0} max={20} onChange={(v) => setB({ outlineWidth: v })} />
      {b.outlineWidth > 0 && (
        <label className="field">
          <span>{t.border.color}</span>
          <ColorInput value={b.outlineColor} onChange={(v) => setB({ outlineColor: v })} />
        </label>
      )}
      <label className="check">
        <input type="checkbox" checked={b.shadow} onChange={(e) => setB({ shadow: e.target.checked })} />
        {t.border.shadow}
      </label>

      <h3>{t.background.title}</h3>
      <div className="seg">
        <button className={bg.kind === 'none' ? 'on' : ''} onClick={() => setBg({ kind: 'none' })}>
          {t.background.silhouette}
        </button>
        <button className={bg.kind === 'circle' ? 'on' : ''} onClick={() => setBg({ kind: 'circle' })}>
          {t.background.circle}
        </button>
      </div>
      {bg.kind === 'circle' && (
        <>
          <Slider label={t.background.circleSize} value={bg.radius} min={120} max={390} onChange={(v) => setBg({ radius: v })} />
          <label className="field">
            <span>{t.background.circleColor}</span>
            <ColorInput value={bg.color} onChange={(v) => setBg({ color: v })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={bg.confetti} onChange={(e) => setBg({ confetti: e.target.checked })} />
            {t.background.decoration}
          </label>
          {bg.confetti && (
            <>
              <div className="seg patterns">
                {PATTERNS.map((p) => (
                  <button key={p.id} className={deco.pattern === p.id ? 'on' : ''} onClick={() => setBg({ pattern: p.id })}>
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="field">
                <span>{t.background.colors}</span>
                <div className="seg">
                  {PALETTES.map((p) => (
                    <button key={p.id} className={deco.palette === p.id ? 'on' : ''} onClick={() => setBg({ palette: p.id })}>
                      {p.colors.length > 0 && (
                        <span className="swatches">
                          {p.colors.slice(0, 4).map((c) => (
                            <i key={c} style={{ background: c }} />
                          ))}
                        </span>
                      )}
                      {p.label}
                    </button>
                  ))}
                </div>
              </label>
              {deco.palette === 'color' && (
                <label className="field">
                  <span>{t.background.decorationColor}</span>
                  <ColorInput value={deco.patternColor} onChange={(v) => setBg({ patternColor: v })} />
                </label>
              )}
              <Slider label={t.background.count} value={deco.patternCount} min={5} max={140} onChange={(v) => setBg({ patternCount: v })} />
              <Slider label={t.background.size} value={deco.patternSize} min={40} max={250} onChange={(v) => setBg({ patternSize: v })} />
              <button className="btn sm" onClick={() => setBg({ confettiSeed: Math.floor(Math.random() * 1e6) })}>
                {t.background.shuffle}
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="field">
      <span>
        {label} · <b>{value}</b>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

/* ---------------- Exportar ---------------- */

export function ExportPanel({
  onPrintPng,
  onWhatsApp,
  onSave,
  busy,
}: {
  onPrintPng: (cm: number) => void;
  onWhatsApp: () => void;
  onSave: (name: string) => void;
  busy: boolean;
}) {
  const [cm, setCm] = useState(5);
  const [name, setName] = useState('');
  return (
    <>
      <h3>{t.exportPanel.printTitle}</h3>
      <label className="field">
        <span>
          {t.exportPanel.longestSide} · <b>{cm} cm</b>
        </span>
        <input type="range" min={2} max={15} step={0.5} value={cm} onChange={(e) => setCm(+e.target.value)} />
      </label>
      <button className="btn primary" disabled={busy} onClick={() => onPrintPng(cm)}>
        {t.exportPanel.downloadPng}
      </button>

      <h3>WhatsApp</h3>
      <p className="hint">{t.exportPanel.whatsappHint}</p>
      <button className="btn" disabled={busy} onClick={onWhatsApp}>
        {t.exportPanel.downloadWebp}
      </button>

      <h3>{t.exportPanel.sheetTitle}</h3>
      <p className="hint">{t.exportPanel.sheetHint}</p>
      <label className="field">
        <span>{t.exportPanel.name}</span>
        <input type="text" placeholder={t.exportPanel.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button
        className="btn"
        disabled={busy}
        onClick={() => {
          onSave(name.trim() || 'Sticker');
          setName('');
        }}
      >
        {t.exportPanel.save}
      </button>
    </>
  );
}
