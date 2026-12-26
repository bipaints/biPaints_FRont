/**
 * ShadePicker — STEP 1 of the colour visualiser: choose a colour.
 *
 *  Tab "BI Paints shades" (default): our real shades from the database,
 *     search by name or code, colour-family chips, swatch grid.
 *  Tab "Custom colour": a colour picker + HEX box for any colour.
 *  Filters for the match: surface, finish, pack size (real pack sizes).
 *
 * Keyboard: the swatch grid is one tab stop; arrow keys move, Enter selects.
 * Each swatch is 48px and announced as "<name>, shade code <code>".
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Search, X } from 'lucide-react';
import NoTranslate from '../../../i18n/NoTranslate';
import { isVeryLight, readableTextColour } from './colour';
import { FAMILIES, FINISHES, shadeName, type Finish, type Shade, type ShadeFamily } from './shades';

export type PickerMode = 'ours' | 'custom';
export interface VisualiserFilters {
  surface: 'interior' | 'exterior' | null;
  finish: Finish | null;
  pack: number | null;
}

interface Props {
  shades: Shade[];
  shadesState: 'loading' | 'ready' | 'error';
  onRetryShades: () => void;
  selected: Shade;
  onSelect: (shade: Shade) => void;
  mode: PickerMode;
  onMode: (m: PickerMode) => void;
  onCustom: (hex: string) => void;
  filters: VisualiserFilters;
  onFilters: (f: VisualiserFilters) => void;
  packOptions: number[];
  language: string;
  /** false = hide the surface/finish/pack dropdowns (the buy panel has its own). */
  showFilters?: boolean;
  /** heading text (default "1. Choose a colour") */
  title?: string;
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;

export default function ShadePicker(props: Props) {
  const { shades, shadesState, selected, onSelect, mode, onMode, onCustom, filters, onFilters, packOptions, language } = props;
  const showFilters = props.showFilters !== false;
  const [family, setFamily] = useState<ShadeFamily | 'all'>('all');
  const [query, setQuery] = useState('');
  const [hexText, setHexText] = useState(selected.custom ? selected.hex : '#');
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected.custom) setHexText(selected.hex);
  }, [selected]);

  const families = useMemo(() => FAMILIES.filter((f) => shades.some((s) => s.family === f.id)), [shades]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s+/g, '');
    if (q) return shades.filter((s) => [s.name, s.code, s.id].some((x) => x.toLowerCase().replace(/\s+/g, '').includes(q)));
    return family === 'all' ? shades : shades.filter((s) => s.family === family);
  }, [shades, family, query]);
  const tabStop = visible.some((s) => s.code === selected.code) ? selected.code : visible[0]?.code;

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-code]') ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const top = buttons[0]!.offsetTop;
    const cols = Math.max(1, buttons.filter((b) => b.offsetTop === top).length);
    const move: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: buttons.length - 1 };
    if (!(e.key in move)) return;
    e.preventDefault();
    buttons[Math.min(buttons.length - 1, Math.max(0, move[e.key]!))]?.focus();
  }

  const hexValid = HEX_RE.test(hexText.trim());
  const applyHex = (value: string) => {
    setHexText(value);
    const v = value.trim();
    if (HEX_RE.test(v)) onCustom(v.startsWith('#') ? v : `#${v}`);
  };

  return (
    <div className="ps-picker">
      <div className="ps-picker-head">
        <h2 id="ps-picker-title">{props.title ?? '1. Choose a colour'}</h2>
      </div>

      <div className="ps-modetabs" role="tablist" aria-label="Colour source">
        <button type="button" role="tab" aria-selected={mode === 'ours'} onClick={() => onMode('ours')}>BI Paints shades</button>
        <button type="button" role="tab" aria-selected={mode === 'custom'} onClick={() => onMode('custom')}>Custom colour</button>
      </div>

      {mode === 'ours' ? (
        <div role="tabpanel" aria-label="BI Paints shades">
          <label className="ps-search">
            <span className="ps-sr">Search by shade name or code</span>
            <Search size={17} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or code, e.g. Sky Blue or RAL 5015" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
          </label>

          <div className="ps-tabs" role="group" aria-label="Colour families">
            {[{ id: 'all' as const, label: 'All' }, ...families].map((f) => (
              <button key={f.id} type="button" className="ps-tab" aria-pressed={!query && family === f.id}
                aria-selected={!query && family === f.id} onClick={() => { setFamily(f.id); setQuery(''); }}>
                {f.label}
              </button>
            ))}
          </div>

          {shadesState === 'loading' && <div className="ps-swatches" aria-label="Loading shades">{Array.from({ length: 12 }, (_, i) => <span key={i} className="ps-swatch ps-swatch-skel" />)}</div>}
          {shadesState === 'error' && (
            <p className="ps-empty" role="alert">Could not load our shades. <button type="button" className="ps-link-btn" onClick={props.onRetryShades}>Try again</button></p>
          )}
          {shadesState === 'ready' && visible.length === 0 && (
            <p className="ps-empty" role="status">No shade matches “{query}”. Try another name or code, or pick a <button type="button" className="ps-link-btn" onClick={() => onMode('custom')}>custom colour</button>.</p>
          )}
          {shadesState === 'ready' && visible.length > 0 && (
            <div ref={gridRef} className="ps-swatches" role="radiogroup" aria-labelledby="ps-picker-title" onKeyDown={onGridKey}>
              {visible.map((s) => {
                const on = !selected.custom && s.code === selected.code;
                const name = shadeName(s, language);
                return (
                  <button key={s.code} type="button" role="radio" aria-checked={on} data-code={s.code}
                    tabIndex={s.code === tabStop ? 0 : -1}
                    className={`ps-swatch ${on ? 'is-on' : ''} ${isVeryLight(s.hex) ? 'is-light' : ''}`}
                    style={{ backgroundColor: s.hex }} onClick={() => onSelect(s)}
                    aria-label={`${name}, shade code ${s.code}`} title={`${name} · ${s.code}`}>
                    {on && <Check size={20} strokeWidth={3} aria-hidden="true" style={{ color: readableTextColour(s.hex) }} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label="Custom colour" className="ps-custom">
          <label className="ps-colorwell">
            <span className="ps-sr">Pick any colour</span>
            <input type="color" value={selected.custom ? selected.hex.toLowerCase() : '#c8643b'}
              onChange={(e) => applyHex(e.target.value.toUpperCase())} />
          </label>
          <div className="ps-field">
            <label htmlFor="ps-hex">HEX code</label>
            <input id="ps-hex" value={hexText} onChange={(e) => applyHex(e.target.value)} maxLength={7} spellCheck={false}
              autoComplete="off" placeholder="#C8643B" aria-invalid={hexText.length > 1 && !hexValid ? true : undefined}
              aria-describedby="ps-hex-help" />
            <span id="ps-hex-help" className={hexText.length > 1 && !hexValid ? 'ps-err' : 'ps-help'}>
              {hexText.length > 1 && !hexValid ? 'Enter 6 characters, like #C8643B' : 'Paste a colour code, or use the colour picker'}
            </span>
          </div>
        </div>
      )}

      <div className="ps-selected-line" aria-live="polite">
        <span className="ps-dot" style={{ backgroundColor: selected.hex }} aria-hidden="true" />
        {selected.custom ? (
          <><strong>Custom colour</strong> <NoTranslate className="ps-code">{selected.hex}</NoTranslate></>
        ) : (
          <><NoTranslate as="strong">{shadeName(selected, language)}</NoTranslate> <NoTranslate className="ps-code">{selected.code}</NoTranslate></>
        )}
      </div>

      {showFilters && <fieldset className="ps-options ps-filters">
        <legend>Where and how</legend>
        <div className="ps-filter-row">
          <label>
            <span>Surface</span>
            <select value={filters.surface ?? ''} onChange={(e) => onFilters({ ...filters, surface: (e.target.value || null) as VisualiserFilters['surface'] })}>
              <option value="">Any</option>
              <option value="interior">Interior</option>
              <option value="exterior">Exterior</option>
            </select>
          </label>
          <label>
            <span>Finish</span>
            <select value={filters.finish ?? ''} onChange={(e) => onFilters({ ...filters, finish: (e.target.value || null) as Finish | null })}>
              <option value="">Any</option>
              {FINISHES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label>
            <span>Pack size</span>
            <select value={filters.pack ?? ''} onChange={(e) => onFilters({ ...filters, pack: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Any</option>
              {packOptions.map((p) => <option key={p} value={p}>{p} L</option>)}
            </select>
          </label>
        </div>
      </fieldset>}
    </div>
  );
}
