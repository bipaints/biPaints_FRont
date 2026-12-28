/**
 * PaintCalculator — wall area × coats ÷ coverage = litres (an ESTIMATE),
 * plus the pack combination (1/4/10/20 L) that covers it with the least
 * extra paint, then the fewest packs.
 */

import { useId, useMemo, useState } from 'react';
import { DEFAULT_COVERAGE_SQFT_PER_L } from './content';

type Unit = 'sqft' | 'sqm';
const SQFT_PER_SQM = 10.7639;

/** Cheapest-in-waste pack mix for `litres` (whole litres). */
export function suggestPacks(litres: number, packSizes: readonly number[]): { size: number; count: number }[] {
  const need = Math.max(1, Math.ceil(litres));
  const sizes = [...new Set(packSizes)].filter((s) => s > 0).sort((a, b) => b - a); // e.g. 25, 20, 5
  if (sizes.length === 0) return []; // pack sizes not loaded (yet): suggest nothing rather than fake sizes
  const limit = need + Math.max(...sizes);
  // best[v] = fewest packs that make exactly v litres
  const best: number[] = Array(limit + 1).fill(Infinity);
  const pick: number[] = Array(limit + 1).fill(0);
  best[0] = 0;
  for (let v = 1; v <= limit; v++) {
    for (const s of sizes) {
      if (s <= v && best[v - s]! + 1 < best[v]!) {
        best[v] = best[v - s]! + 1;
        pick[v] = s;
      }
    }
  }
  let total = need;
  while (total <= limit && best[total] === Infinity) total++;
  const counts = new Map<number, number>();
  for (let v = total; v > 0; v -= pick[v]!) counts.set(pick[v]!, (counts.get(pick[v]!) ?? 0) + 1);
  return sizes.filter((s) => counts.has(s)).map((s) => ({ size: s, count: counts.get(s)! }));
}

interface CalcProps {
  shadeLabel: string;
  /** Real pack sizes of the chosen product (default: the studio's sizes). */
  packSizes?: readonly number[];
  /** When given, shows "Add these packs to cart". */
  onAddPacks?: (packs: { size: number; count: number }[]) => void;
}

// packSizes: the REAL pack sizes sold in the shop (from the catalogue API), e.g. [5, 20, 25].
export default function PaintCalculator({ shadeLabel, packSizes = [], onAddPacks }: CalcProps) {
  const [addedMsg, setAddedMsg] = useState('');
  const uid = useId();
  const [unit, setUnit] = useState<Unit>('sqft');
  const [area, setArea] = useState('400');
  const [coats, setCoats] = useState(2);
  const [coverage, setCoverage] = useState(String(DEFAULT_COVERAGE_SQFT_PER_L));
  const [extra, setExtra] = useState(true);

  function switchUnit(next: Unit) {
    if (next === unit) return;
    const f = next === 'sqm' ? 1 / SQFT_PER_SQM : SQFT_PER_SQM;
    const conv = (v: string) => (Number(v) > 0 ? String(Math.round(Number(v) * f * 10) / 10) : v);
    setArea(conv(area));
    // coverage is "area per litre", so it converts the same way
    setCoverage(conv(coverage));
    setUnit(next);
  }

  const a = Number(area);
  const c = Number(coverage);
  const valid = a > 0 && a <= 1_000_000 && c > 0 && c <= 10_000;
  const result = useMemo(() => {
    if (!valid) return null;
    const litres = ((a * coats) / c) * (extra ? 1.1 : 1);
    return { litres: Math.ceil(litres * 10) / 10, packs: suggestPacks(litres, packSizes) };
  }, [valid, a, c, coats, extra, packSizes]);
  const unitLabel = unit === 'sqft' ? 'sq ft' : 'm²';

  return (
    <section className="ps-section" aria-labelledby={`${uid}-t`}>
      <div className="ps-wrap ps-calc">
        <div className="ps-section-head">
          <p className="ps-eyebrow">Paint calculator</p>
          <h2 id={`${uid}-t`}>How much paint will you need?</h2>
          <p>Enter the wall area to paint. We work out an estimate for <strong>{shadeLabel}</strong>.</p>
        </div>

        <div className="ps-calc-grid">
          <form className="ps-calc-form" onSubmit={(e) => e.preventDefault()} noValidate>
            <div className="ps-seg ps-seg-sm" role="radiogroup" aria-label="Unit">
              {(['sqft', 'sqm'] as Unit[]).map((u) => (
                <label key={u} className={`ps-seg-item ${unit === u ? 'is-on' : ''}`}>
                  <input type="radio" name={`${uid}-unit`} checked={unit === u} onChange={() => switchUnit(u)} />
                  {u === 'sqft' ? 'Square feet' : 'Square metres'}
                </label>
              ))}
            </div>

            <div className="ps-field">
              <label htmlFor={`${uid}-area`}>Wall area ({unitLabel})</label>
              <input id={`${uid}-area`} type="number" inputMode="decimal" min={1} value={area}
                onChange={(e) => setArea(e.target.value)} aria-invalid={!(a > 0) || undefined}
                aria-describedby={`${uid}-area-h`} />
              <span id={`${uid}-area-h`} className="ps-help">
                Tip: wall length × wall height, minus doors and windows.
              </span>
            </div>

            <div className="ps-field">
              <span className="ps-label" id={`${uid}-coats`}>Number of coats</span>
              <div className="ps-seg ps-seg-sm" role="radiogroup" aria-labelledby={`${uid}-coats`}>
                {[1, 2, 3].map((n) => (
                  <label key={n} className={`ps-seg-item ${coats === n ? 'is-on' : ''}`}>
                    <input type="radio" name={`${uid}-coats`} checked={coats === n} onChange={() => setCoats(n)} />
                    {n}
                  </label>
                ))}
              </div>
            </div>

            <div className="ps-field">
              <label htmlFor={`${uid}-cov`}>Coverage per litre, one coat ({unitLabel} per litre)</label>
              <input id={`${uid}-cov`} type="number" inputMode="decimal" min={1} value={coverage}
                onChange={(e) => setCoverage(e.target.value)} aria-invalid={!(c > 0) || undefined}
                aria-describedby={`${uid}-cov-h`} />
              <span id={`${uid}-cov-h`} className="ps-help">
                Check the product label or data sheet. Rough, porous or new walls need more paint.
              </span>
            </div>

            <label className="ps-check">
              <input type="checkbox" checked={extra} onChange={(e) => setExtra(e.target.checked)} />
              Add 10% extra for touch-ups
            </label>
          </form>

          <div className="ps-calc-result" aria-live="polite">
            <span className="ps-badge">Estimate</span>
            {result ? (
              <>
                <p className="ps-calc-litres"><strong>{result.litres}</strong> litres</p>
                <p className="ps-calc-sub">
                  {a} {unitLabel} × {coats} {coats === 1 ? 'coat' : 'coats'} ÷ {c} {unitLabel}/L{extra ? ' + 10%' : ''}
                </p>
                {result.packs.length > 0 ? (
                  <>
                    <h3>Suggested packs</h3>
                    <ul className="ps-packs-list">
                      {result.packs.map((p) => (
                        <li key={p.size}><strong>{p.count} ×</strong> {p.size} L</li>
                      ))}
                    </ul>
                    <p className="ps-calc-sub">
                      Total {result.packs.reduce((n, p) => n + p.size * p.count, 0)} L in packs.
                      This is an estimate. Ask our team to confirm before buying.
                    </p>
                  </>
                ) : (
                  <p className="ps-calc-sub">This is an estimate. Ask our team which pack sizes suit your job.</p>
                )}
                {onAddPacks && result.packs.length > 0 && (
                  <>
                    <button type="button" className="ps-btn ps-btn-primary ps-btn-block pl-calc-add"
                      onClick={() => { onAddPacks(result.packs); setAddedMsg('Packs added to your cart.'); }}>
                      Add these packs to cart
                    </button>
                    <p className="ps-calc-sub" role="status">{addedMsg}</p>
                  </>
                )}
              </>
            ) : (
              <p className="ps-calc-sub" role="alert">Enter a wall area and a coverage above 0 to see the estimate.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
