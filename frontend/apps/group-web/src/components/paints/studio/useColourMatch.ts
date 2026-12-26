/**
 * useColourMatch — asks GET /api/shades/match for the chosen colour.
 *
 * - Waits 300 ms after the LAST change (the preview itself updates instantly).
 * - Ignores older answers that arrive late (only the latest request counts).
 * - A network/server error is an error state ("Try again"), never "no match".
 *
 * Used once per page: the buy panel and "Paints available in this shade"
 * read the same result, so the server is asked only once.
 */

import { useEffect, useRef, useState } from 'react';
import { ColourApiError, matchColour, type MatchResult } from '../../../api/colour';
import type { VisualiserFilters } from './ShadePicker';

export type MatchState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; result: MatchResult };

export const MATCH_DEBOUNCE_MS = 300;

export function useColourMatch(target: { hex: string; code: string | null }, filters: VisualiserFilters) {
  const [state, setState] = useState<MatchState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const seq = useRef(0);
  const key = `${target.code ?? target.hex}|${filters.surface}|${filters.finish}|${filters.pack}`;

  useEffect(() => {
    const mine = ++seq.current;
    const controller = new AbortController();
    setState({ kind: 'loading' });
    const timer = window.setTimeout(() => {
      matchColour(target.code ? { code: target.code } : { hex: target.hex }, {
        surface: filters.surface ?? undefined, finish: filters.finish ?? undefined, pack: filters.pack ?? undefined,
      }, controller.signal)
        .then((result) => {
          if (mine === seq.current) setState({ kind: 'ready', result });
        })
        .catch((e: unknown) => {
          if (mine !== seq.current || controller.signal.aborted) return;
          setState({ kind: 'error', message: e instanceof ColourApiError ? e.message : 'Something went wrong.' });
        });
    }, MATCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}
