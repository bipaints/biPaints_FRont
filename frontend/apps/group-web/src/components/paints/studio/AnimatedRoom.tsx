/**
 * AnimatedRoom — drawn scenes (living room, bedroom, house exterior) where a
 * paint ROLLER sweeps across and lays the new colour on the walls.
 *
 * Only the wall shapes take the colour:
 *   1. walls in the OLD colour
 *   2. walls in the NEW colour, revealed left → right behind the roller
 *   3. fixed light/shadow on the walls (never changes)
 *   4. furniture, floor, sky… (fixed colours, gentle ambient motion)
 *   5. the roller (only while painting)
 *
 * "Accent wall" paints only the main wall; the others stay a neutral white.
 * prefers-reduced-motion: no roller, no ambient motion, colour changes at once.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FINISH_SHINE } from './PaintBucket';
import type { Finish } from './shades';

export type Scene = 'living' | 'bedroom' | 'exterior';
export type WallMode = 'all' | 'accent';
export const SCENES: { id: Scene; label: string }[] = [
  { id: 'living', label: 'Living room' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'exterior', label: 'Exterior' },
];

const NEUTRAL_WALL = '#EEE8DE';
const PAINT_MS = 760;

interface Wall {
  d: string;
  main: boolean;
  /** extra darkness for walls facing away from the light (0–1) */
  shade?: number;
}

interface SceneDef {
  walls: Wall[];
  /** fixed light/shadow drawn over the walls */
  wallLight: (id: string) => ReactNode;
  /** everything that is not wall */
  decor: (id: string) => ReactNode;
  /** vertical band the roller travels in */
  roller: { top: number; bottom: number };
  /** where the sheen for gloss/satin goes */
  sheenArea: string;
}

// ----------------------------------------------------------------- scenes
const LIVING: SceneDef = {
  walls: [
    { d: 'M0 36 H1030 V572 H0 Z', main: true },
    { d: 'M1030 22 L1200 0 V640 L1030 572 Z', main: false, shade: 0.17 },
  ],
  sheenArea: 'M0 36 H1030 V572 H0 Z',
  roller: { top: 90, bottom: 380 },
  wallLight: (id) => (
    <>
      <rect x="0" y="36" width="1030" height="536" fill={`url(#wl-${id})`} />
      <rect x="0" y="36" width="1030" height="536" fill={`url(#win-${id})`} />
      <ellipse className="ar-glow" cx="190" cy="300" rx="200" ry="175" fill={`url(#lamp-${id})`} />
    </>
  ),
  decor: (id) => (
    <>
      <rect x="0" y="0" width="1030" height="36" fill="#f7f5f1" />
      <polygon points="1030,0 1200,0 1200,0 1200,0 1030,22" fill="#ebe8e2" />
      <rect x="0" y="30" width="1030" height="6" fill="#e3dfd8" />
      {/* artwork */}
      <rect x="452" y="128" width="250" height="168" fill="#000" opacity="0.2" filter={`url(#bs-${id})`} />
      <rect x="440" y="116" width="250" height="168" fill="#2a2622" />
      <rect x="452" y="128" width="226" height="144" fill="#f4efe6" />
      <rect x="472" y="146" width="186" height="108" fill="#e7dccb" />
      <circle cx="530" cy="196" r="34" fill="#c8643b" />
      <rect x="560" y="176" width="78" height="60" fill="#233a68" opacity="0.85" />
      <path d="M472 254 Q540 214 600 236 T658 228 L658 254 Z" fill="#9caf88" />
      {/* skirting + floor */}
      <rect x="0" y="560" width="1030" height="16" fill="#f3f0ea" />
      <polygon points="1030,560 1200,625 1200,642 1030,576" fill="#e4e0d8" />
      <polygon points="0,576 1030,576 1200,642 1200,760 0,760" fill={`url(#wood-${id})`} />
      {[620, 670, 725].map((y) => <line key={y} x1="0" y1={y} x2="1200" y2={y + 14} stroke="#6d4a2d" strokeOpacity="0.22" strokeWidth="2" />)}
      {[140, 380, 610, 860, 1080].map((x) => <line key={x} x1={x} y1="576" x2={x - 40} y2="760" stroke="#6d4a2d" strokeOpacity="0.16" strokeWidth="2" />)}
      <path d="M250 690 L330 612 L900 612 L990 690 Z" fill="#ece5d8" stroke="#d6cbb8" strokeWidth="6" />
      {/* sofa */}
      <ellipse cx="620" cy="470" rx="330" ry="70" fill="#000" opacity="0.18" filter={`url(#bl-${id})`} />
      <ellipse cx="620" cy="628" rx="330" ry="16" fill="#000" opacity="0.28" filter={`url(#bs-${id})`} />
      <rect x="330" y="398" width="580" height="140" rx="26" fill="#d9d2c6" />
      <rect x="300" y="470" width="640" height="120" rx="22" fill="#e3ddd2" />
      <rect x="290" y="440" width="70" height="160" rx="26" fill="#d2cabd" />
      <rect x="880" y="440" width="70" height="160" rx="26" fill="#d2cabd" />
      <rect x="360" y="488" width="270" height="56" rx="16" fill="#ece7de" />
      <rect x="610" y="488" width="270" height="56" rx="16" fill="#e8e2d8" />
      <rect x="390" y="420" width="110" height="80" rx="18" fill="#c8643b" transform="rotate(-8 445 460)" />
      <rect x="760" y="420" width="110" height="80" rx="18" fill="#5f6f63" transform="rotate(7 815 460)" />
      <rect x="330" y="596" width="14" height="22" rx="3" fill="#5a3a29" />
      <rect x="896" y="596" width="14" height="22" rx="3" fill="#5a3a29" />
      {/* floor lamp */}
      <rect x="186" y="270" width="6" height="350" fill="#2b2925" />
      <ellipse cx="189" cy="622" rx="34" ry="8" fill="#2b2925" />
      <path d="M140 270 L238 270 L218 198 L160 198 Z" fill="#efe6d6" />
      {/* side table + vase */}
      <rect x="980" y="520" width="110" height="10" rx="4" fill="#6b4a33" />
      <rect x="1030" y="530" width="10" height="92" fill="#6b4a33" />
      <path d="M1018 520 Q1010 486 1030 470 L1040 470 Q1060 486 1052 520 Z" fill="#e9e2d6" />
      {/* plant */}
      <path d="M1100 640 L1170 640 L1160 720 L1110 720 Z" fill="#c9bba6" />
      <g className="ar-sway" style={{ transformOrigin: '1135px 640px' }}>
        <ellipse cx="1120" cy="580" rx="18" ry="48" transform="rotate(-25 1120 580)" fill="#4f7a3a" />
        <ellipse cx="1150" cy="570" rx="18" ry="56" fill="#4f7a3a" />
        <ellipse cx="1178" cy="585" rx="18" ry="46" transform="rotate(28 1178 585)" fill="#4f7a3a" />
        <ellipse cx="1135" cy="600" rx="14" ry="38" transform="rotate(-45 1135 600)" fill="#3d6230" />
        <ellipse cx="1165" cy="600" rx="14" ry="38" transform="rotate(40 1165 600)" fill="#3d6230" />
      </g>
    </>
  ),
};

const BEDROOM: SceneDef = {
  // Back wall with a window hole (even-odd), plus the side wall.
  walls: [
    { d: 'M0 36 H1030 V560 H0 Z M90 110 H330 V400 H90 Z', main: true },
    { d: 'M1030 22 L1200 0 V640 L1030 560 Z', main: false, shade: 0.17 },
  ],
  sheenArea: 'M0 36 H1030 V560 H0 Z',
  roller: { top: 90, bottom: 330 },
  wallLight: (id) => (
    <>
      <rect x="0" y="36" width="1030" height="524" fill={`url(#wl-${id})`} />
      {/* daylight from the window falling on the wall */}
      <path d="M330 110 L640 250 L640 560 L330 400 Z" fill="#fff" opacity="0.10" />
      <ellipse className="ar-glow" cx="905" cy="370" rx="150" ry="120" fill={`url(#lamp-${id})`} />
    </>
  ),
  decor: (id) => (
    <>
      <rect x="0" y="0" width="1030" height="36" fill="#f7f5f1" />
      <polygon points="1030,0 1200,0 1030,22" fill="#ebe8e2" />
      {/* window: sky + frame */}
      <rect x="90" y="110" width="240" height="290" fill={`url(#sky-${id})`} />
      <circle cx="270" cy="170" r="26" fill="#fff6d8" opacity="0.9" />
      <g className="ar-drift"><ellipse cx="160" cy="190" rx="44" ry="13" fill="#fff" opacity="0.9" /><ellipse cx="190" cy="182" rx="26" ry="12" fill="#fff" opacity="0.9" /></g>
      <rect x="90" y="110" width="240" height="290" fill="none" stroke="#f3efe8" strokeWidth="12" />
      <line x1="210" y1="110" x2="210" y2="400" stroke="#f3efe8" strokeWidth="8" />
      <rect x="80" y="396" width="260" height="14" rx="3" fill="#f3efe8" />
      {/* curtains */}
      <rect x="60" y="92" width="300" height="8" rx="4" fill="#6b4a33" />
      <path className="ar-curtain" style={{ transformOrigin: '80px 100px' }} d="M64 100 C84 220 54 330 80 470 L40 470 C30 330 52 220 40 100 Z" fill="#d9cbb4" />
      <path className="ar-curtain ar-curtain-r" style={{ transformOrigin: '350px 100px' }} d="M356 100 C336 220 366 330 340 470 L380 470 C390 330 368 220 380 100 Z" fill="#d9cbb4" />
      {/* floor */}
      <rect x="0" y="548" width="1030" height="14" fill="#f3f0ea" />
      <polygon points="0,560 1030,560 1200,640 1200,760 0,760" fill={`url(#wood-${id})`} />
      <path d="M380 700 L430 600 L980 600 L1040 700 Z" fill="#e6dccb" />
      {/* bed */}
      <ellipse cx="680" cy="470" rx="300" ry="80" fill="#000" opacity="0.16" filter={`url(#bl-${id})`} />
      <rect x="440" y="250" width="480" height="250" rx="18" fill="#7a5a43" />
      <rect x="456" y="266" width="448" height="220" rx="12" fill="#8c6a50" />
      <rect x="420" y="460" width="520" height="150" rx="16" fill="#f2ede4" />
      <path d="M420 500 H940 V600 Q940 614 926 614 H434 Q420 614 420 600 Z" fill="#9caf88" />
      <path d="M420 500 H940" stroke="#88a072" strokeWidth="6" />
      <rect x="470" y="410" width="190" height="80" rx="24" fill="#fbf8f2" />
      <rect x="700" y="410" width="190" height="80" rx="24" fill="#fbf8f2" />
      <rect x="440" y="606" width="16" height="30" fill="#5a3a29" />
      <rect x="904" y="606" width="16" height="30" fill="#5a3a29" />
      {/* bedside + lamp */}
      <rect x="960" y="470" width="110" height="110" rx="8" fill="#6b4a33" />
      <rect x="972" y="500" width="86" height="6" fill="#5a3d29" />
      <rect x="1010" y="420" width="8" height="50" fill="#2b2925" />
      <path d="M980 420 L1048 420 L1036 372 L992 372 Z" fill="#efe6d6" />
    </>
  ),
};

const EXTERIOR: SceneDef = {
  // House front (main) + garage wing + boundary wall. Window/door holes are even-odd.
  walls: [
    { d: 'M300 250 H880 V600 H300 Z M360 300 H500 V420 H360 Z M680 300 H820 V420 H680 Z M540 450 H640 V600 H540 Z', main: true },
    { d: 'M880 380 H1110 V600 H880 Z M920 430 H1070 V600 H920 Z', main: false, shade: 0.12 },
    { d: 'M0 540 H300 V610 H0 Z M1110 540 H1200 V610 H1110 Z', main: false, shade: 0.05 },
  ],
  sheenArea: 'M300 250 H880 V600 H300 Z',
  roller: { top: 270, bottom: 520 },
  wallLight: (id) => (
    <>
      <rect x="300" y="250" width="580" height="350" fill={`url(#wl-${id})`} />
      {/* roof shadow on the facade */}
      <rect x="300" y="250" width="580" height="38" fill="#000" opacity="0.18" />
      <rect x="880" y="380" width="230" height="26" fill="#000" opacity="0.16" />
    </>
  ),
  decor: (id) => (
    <>
      {/* sky behind (drawn first by the parent) handled here as a backdrop */}
      {/* roof */}
      <path d="M270 254 L590 120 L910 254 Z" fill="#7b3f2c" />
      <path d="M270 254 L590 120 L910 254" fill="none" stroke="#5c2e20" strokeWidth="10" strokeLinejoin="round" />
      <path d="M860 384 L995 330 L1135 384 Z" fill="#6c3626" />
      {/* windows */}
      {[360, 680].map((x) => (
        <g key={x}>
          <rect x={x} y="300" width="140" height="120" fill={`url(#glass-${id})`} />
          <rect x={x} y="300" width="140" height="120" fill="none" stroke="#f4f1ea" strokeWidth="10" />
          <line x1={x + 70} y1="300" x2={x + 70} y2="420" stroke="#f4f1ea" strokeWidth="6" />
          <rect x={x - 10} y="416" width="160" height="12" fill="#f4f1ea" />
        </g>
      ))}
      {/* door */}
      <rect x="540" y="450" width="100" height="150" fill="#6b4a33" />
      <rect x="552" y="462" width="76" height="60" fill="#7d5a40" />
      <circle cx="626" cy="530" r="4" fill="#e3c27a" />
      <rect x="528" y="440" width="124" height="12" fill="#f4f1ea" />
      {/* garage door */}
      <rect x="920" y="430" width="150" height="170" fill="#d9d4cb" />
      {[460, 490, 520, 550, 580].map((y) => <line key={y} x1="920" y1={y} x2="1070" y2={y} stroke="#bdb6aa" strokeWidth="3" />)}
      {/* ground, path, lawn */}
      <rect x="0" y="600" width="1200" height="160" fill="#8fae6a" />
      <path d="M540 600 L640 600 L700 760 L480 760 Z" fill="#d8cbb4" />
      <rect x="0" y="596" width="1200" height="8" fill="#c9bfae" />
      {/* tree + shrubs */}
      <rect x="140" y="420" width="18" height="190" fill="#6b4a33" />
      <g className="ar-sway" style={{ transformOrigin: '149px 600px' }}>
        <circle cx="150" cy="400" r="70" fill="#4f7a3a" />
        <circle cx="105" cy="440" r="48" fill="#5b8a44" />
        <circle cx="195" cy="440" r="50" fill="#466d33" />
      </g>
      {[330, 430, 750, 850].map((x) => <ellipse key={x} cx={x} cy="600" rx="40" ry="26" fill="#557f3d" />)}
    </>
  ),
};

const SCENE_DEFS: Record<Scene, SceneDef> = { living: LIVING, bedroom: BEDROOM, exterior: EXTERIOR };

// ---------------------------------------------------------------- component
interface Props {
  hex: string;
  displayName: string;
  finish: Finish;
  scene: Scene;
  mode: WallMode;
  className?: string;
  /** "cover" fills the box (crops the sides); default "contain" shows the whole room */
  fit?: 'contain' | 'cover';
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function AnimatedRoom({ hex, displayName, finish, scene, mode, className, fit = 'contain' }: Props) {
  const id = useId().replace(/:/g, '');
  const def = SCENE_DEFS[scene];
  const key = `${hex}|${mode}|${scene}`;
  // `from` = what the walls showed before; `to` = the new colour being rolled on.
  const [from, setFrom] = useState({ hex, mode });
  const [progress, setProgress] = useState(1);
  const lastKey = useRef(key);
  const frame = useRef(0);

  useEffect(() => {
    if (lastKey.current === key) return;
    const [prevHex, prevMode, prevScene] = lastKey.current.split('|');
    lastKey.current = key;
    cancelAnimationFrame(frame.current);
    // A new scene shows straight away in the current colour (nothing to roll over).
    if (prevScene !== scene || reduced()) {
      setFrom({ hex, mode });
      setProgress(1);
      return;
    }
    setFrom({ hex: prevHex!, mode: prevMode as WallMode });
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / PAINT_MS);
      setProgress(t);
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else setFrom({ hex, mode }); // done: no old colour left underneath
    };
    setProgress(0);
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [key, hex, mode, scene]);

  const colourOf = (wall: Wall, c: { hex: string; mode: WallMode }) => (c.mode === 'accent' && !wall.main ? NEUTRAL_WALL : c.hex);
  const p = easeInOut(progress);
  const edge = -40 + p * 1280; // reveal edge (starts off-canvas, ends off-canvas)
  const painting = progress < 1;
  const rollerY = def.roller.top + (def.roller.bottom - def.roller.top) * (0.5 + 0.5 * Math.sin(progress * Math.PI * 5));

  return (
    <svg viewBox="0 0 1200 760" className={`notranslate ${className ?? ''}`} role="img" preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
      aria-label={`${SCENES.find((s) => s.id === scene)!.label} with ${mode === 'accent' ? 'the accent wall' : 'the walls'} painted in ${displayName}`}>
      <defs>
        <linearGradient id={`wl-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.10" />
          <stop offset="0.25" stopColor="#000" stopOpacity="0" />
          <stop offset="0.85" stopColor="#000" stopOpacity="0.04" />
          <stop offset="1" stopColor="#000" stopOpacity="0.16" />
        </linearGradient>
        <radialGradient id={`win-${id}`} cx="0.12" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`lamp-${id}`}>
          <stop offset="0" stopColor="#fff3d6" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fff3d6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`sheen-${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`wood-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#a87b52" />
          <stop offset="1" stopColor="#8a5f3b" />
        </linearGradient>
        <linearGradient id={`sky-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9cc7e6" />
          <stop offset="1" stopColor="#dcecf6" />
        </linearGradient>
        <linearGradient id={`glass-${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#a9cde4" />
          <stop offset="0.5" stopColor="#dbeef8" />
          <stop offset="1" stopColor="#8fb6d1" />
        </linearGradient>
        <filter id={`bl-${id}`} x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="18" /></filter>
        <filter id={`bs-${id}`} x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="6" /></filter>
        <clipPath id={`reveal-${id}`}><rect x="-40" y="0" width={Math.max(0, edge + 40)} height="760" /></clipPath>
      </defs>

      {/* Exterior: sky and clouds behind the house */}
      {scene === 'exterior' && (
        <>
          <rect width="1200" height="760" fill={`url(#sky-${id})`} />
          <circle cx="1040" cy="120" r="46" fill="#fff4cf" />
          <g className="ar-drift"><ellipse cx="200" cy="120" rx="70" ry="20" fill="#fff" /><ellipse cx="240" cy="108" rx="44" ry="20" fill="#fff" /></g>
          <g className="ar-drift ar-drift-slow"><ellipse cx="760" cy="80" rx="60" ry="16" fill="#fff" opacity="0.9" /></g>
        </>
      )}

      {/* 1. walls in the previous colour */}
      {def.walls.map((w, i) => (
        <path key={`a${i}`} className="ps-paint ar-wall" d={w.d} fillRule="evenodd" style={{ fill: colourOf(w, from) }} />
      ))}
      {/* 2. walls in the new colour, revealed behind the roller */}
      <g clipPath={`url(#reveal-${id})`}>
        {def.walls.map((w, i) => (
          <path key={`b${i}`} className="ps-paint ar-wall" d={w.d} fillRule="evenodd" style={{ fill: colourOf(w, { hex, mode }) }} />
        ))}
      </g>
      {/* 3. fixed light and shadow on the walls */}
      {def.walls.map((w, i) => (w.shade ? <path key={`s${i}`} d={w.d} fillRule="evenodd" fill="#000" opacity={w.shade} /> : null))}
      {def.wallLight(id)}
      <path className="ps-shine" d={def.sheenArea} fill={`url(#sheen-${id})`} opacity={FINISH_SHINE[finish] * 0.22} />

      {/* 4. everything else (fixed colours) */}
      {def.decor(id)}

      {/* 5. the roller, only while painting */}
      {painting && (
        <g transform={`translate(${edge} ${rollerY})`} aria-hidden="true">
          <path d="M14 70 L14 120 L60 180 L60 330" fill="none" stroke="#4a4f57" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="52" y="300" width="18" height="120" rx="8" fill="#c8963e" />
          <rect x="-4" y="-80" width="36" height="150" rx="16" style={{ fill: hex }} stroke="#00000022" />
          <rect x="2" y="-74" width="8" height="138" rx="4" fill="#fff" opacity="0.25" />
          <rect x="-8" y="-86" width="44" height="10" rx="4" fill="#6b7280" />
          <rect x="-8" y="66" width="44" height="10" rx="4" fill="#6b7280" />
        </g>
      )}
    </svg>
  );
}
