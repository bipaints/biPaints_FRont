/**
 * ShadeStudio — the BI Paints colour visualiser.
 *
 * Desktop: room / bucket preview on the left; picker + "Do we have it?"
 *          results on the right.
 * Phones:  the preview stays at the top; results open in a bottom sheet.
 *
 * The preview updates instantly. Clicking a close suggestion previews that
 * shade on the wall and bucket without losing "your colour".
 */

import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Link2, PaintBucket as BucketIcon, Sofa } from 'lucide-react';
import type { MatchResult } from '../../../api/colour';
import NoTranslate from '../../../i18n/NoTranslate';
import AnimatedRoom, { SCENES, type Scene, type WallMode } from './AnimatedRoom';
import { ROOM_PHOTO, SCREEN_NOTE } from './content';
import PaintBucket from './PaintBucket';
import ResultPanel from './ResultPanel';
import RoomPreview from './RoomPreview';
import ShadePicker, { type PickerMode, type VisualiserFilters } from './ShadePicker';
import { fromRealShade, shadeName, type Shade } from './shades';

interface Props {
  shades: Shade[];
  shadesState: 'loading' | 'ready' | 'error';
  onRetryShades: () => void;
  selected: Shade;
  searchText: string | null;
  onSelect: (s: Shade) => void;
  onCustom: (hex: string) => void;
  mode: PickerMode;
  onMode: (m: PickerMode) => void;
  filters: VisualiserFilters;
  onFilters: (f: VisualiserFilters) => void;
  packOptions: number[];
  language: string;
  shareUrl: string;
}

type View = 'bucket' | 'room';

function summary(r: MatchResult | null): string {
  if (!r) return 'Checking our list…';
  if (r.match_type === 'exact') return 'Available in BI Paints';
  if (r.match_type === 'close') return `${r.suggestions.length} close BI Paints ${r.suggestions.length === 1 ? 'shade' : 'shades'}`;
  if (r.match_type === 'unavailable') return 'Not available as chosen: see options';
  return 'Not in our list yet: send us your colour';
}

export default function ShadeStudio(props: Props) {
  const { selected, filters, language, shareUrl } = props;
  const [view, setView] = useState<View>('room');
  const [scene, setScene] = useState<Scene>('living');
  const [walls, setWalls] = useState<WallMode>('all');
  const [shareMsg, setShareMsg] = useState('');
  const [preview, setPreview] = useState<{ label: string; name: string; hex: string } | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inView, setInView] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const usePhoto = Boolean(ROOM_PHOTO.src && ROOM_PHOTO.mask);

  // A new colour clears the previewed suggestion and the old result.
  useEffect(() => {
    setPreview(null);
    setResult(null);
  }, [selected.hex, selected.code]);

  // Phones: show the results sheet only while the visualiser is on screen.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(Boolean(e?.isIntersecting)), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // What the bucket and wall show: a previewed suggestion, or the chosen colour
  // (a custom colour that exactly matches one of our shades shows that shade).
  const exactShade = selected.custom && result?.match_type === 'exact' && result.exact ? fromRealShade(result.exact.shade) : null;
  const shown: Shade = preview
    ? fromRealShade({ code: preview.label, label: preview.label, name: preview.name, hex: preview.hex, family: 'greys' })
    : exactShade ?? selected;
  const name = shown.custom ? 'Custom colour' : shadeName(shown, language);

  async function share() {
    const isPhone = window.matchMedia?.('(pointer: coarse)').matches;
    try {
      if (isPhone && navigator.share) {
        await navigator.share({ title: 'BI Paints colour', url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setShareMsg('Link copied. Paste it in WhatsApp or email.');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setShareMsg(`Copy this link: ${shareUrl}`);
    }
    window.setTimeout(() => setShareMsg(''), 5000);
  }

  return (
    <section ref={sectionRef} className="ps-studio" aria-labelledby="ps-title">
      <div className="ps-wrap ps-studio-grid">
        {/* ---------- Preview ---------- */}
        <div className="ps-preview">
          <div className="ps-preview-top">
            <div>
              <p className="ps-eyebrow">BI Paints colour visualiser</p>
              <h2 id="ps-title" className="ps-sr">BI Paints colour visualiser</h2>
            </div>
            <div className="ps-viewtoggle" role="tablist" aria-label="Preview">
              <button type="button" role="tab" aria-selected={view === 'room'} aria-controls="ps-stage" onClick={() => setView('room')}>
                <Sofa size={16} aria-hidden="true" /> Room
              </button>
              <button type="button" role="tab" aria-selected={view === 'bucket'} aria-controls="ps-stage" onClick={() => setView('bucket')}>
                <BucketIcon size={16} aria-hidden="true" /> Bucket
              </button>
            </div>
          </div>

          <div id="ps-stage" className={`ps-stage ps-stage-${view}`} role="tabpanel">
            {view === 'bucket' ? (
              <PaintBucket className="ps-bucket" shade={shown} displayName={name} finish={filters.finish} pack={filters.pack} />
            ) : usePhoto ? (
              <RoomPreview className="ps-room" shade={shown} displayName={name} finish={filters.finish ?? 'Satin'} />
            ) : (
              <AnimatedRoom className="ps-room" hex={shown.hex} displayName={name} finish={filters.finish ?? 'Satin'} scene={scene} mode={walls} />
            )}
          </div>
          {view === 'room' && !usePhoto && (
            <div className="ps-room-controls" role="group" aria-label="Room options">
              {SCENES.map((s) => (
                <button key={s.id} type="button" className="ps-chip-btn" aria-pressed={scene === s.id} onClick={() => setScene(s.id)}>{s.label}</button>
              ))}
              <span className="ps-sep" aria-hidden="true" />
              <button type="button" className="ps-chip-btn" aria-pressed={walls === 'all'} onClick={() => setWalls('all')}>All walls</button>
              <button type="button" className="ps-chip-btn" aria-pressed={walls === 'accent'} onClick={() => setWalls('accent')}>Accent wall</button>
            </div>
          )}

          <div className="ps-caption">
            <div className="ps-caption-name">
              <NoTranslate as="span" className="ps-caption-title">{preview ? preview.name : name}</NoTranslate>
              <span className="ps-caption-meta">
                <NoTranslate>{shown.custom ? shown.hex : shown.code}</NoTranslate>
                {preview && <> · previewing our shade</>}
              </span>
            </div>
            <p className="ps-note">{SCREEN_NOTE}</p>
          </div>
        </div>

        {/* ---------- Picker + results ---------- */}
        <div className="ps-side">
          <ShadePicker shades={props.shades} shadesState={props.shadesState} onRetryShades={props.onRetryShades}
            selected={selected} onSelect={props.onSelect} mode={props.mode} onMode={props.onMode} onCustom={props.onCustom}
            filters={filters} onFilters={props.onFilters} packOptions={props.packOptions} language={language} />

          <div className={`ps-sheet ${sheetOpen ? 'is-open' : ''} ${inView ? 'is-visible' : ''}`}>
            <button type="button" className="ps-sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen}
              aria-controls="ps-sheet-body">
              <span className="ps-dot" style={{ backgroundColor: selected.hex }} aria-hidden="true" />
              <span>{summary(result)}</span>
              <ChevronUp size={18} aria-hidden="true" className="ps-sheet-chevron" />
            </button>
            <div id="ps-sheet-body" className="ps-sheet-body">
              <ResultPanel target={{ hex: selected.hex, code: selected.custom ? null : selected.code, searchText: props.searchText }}
                filters={filters} room={scene} previewCode={preview?.label ?? null} onPreview={setPreview} onResult={setResult} />
            </div>
          </div>

          <div className="ps-actions">
            <button type="button" className="ps-btn ps-btn-ghost" onClick={share}><Link2 size={18} aria-hidden="true" /> Share colour</button>
          </div>
          <p className="ps-share-msg" role="status" aria-live="polite">{shareMsg}</p>
          <p className="ps-note ps-note-mobile">{SCREEN_NOTE}</p>
        </div>
      </div>
    </section>
  );
}
