/**
 * PaintBucket — an open BI Paints bucket drawn as layered SVG.
 *
 * Layers (back to front):
 *   floor shadow · handle · bucket body · rim · PAINT (shade) · inner-rim shadow
 *   · finish shine · front lip · PAINT DRIP (shade) · label (logo, COLOUR BAND
 *   (shade), name, code, finish, pack) · cylinder light/shadow
 *
 * Only the layers marked "ps-paint" use the shade colour. The body, handle,
 * shadows and highlights never change. Label text on the colour band is dark
 * or white, whichever is more readable on that shade (colour.ts).
 */

import { useId } from 'react';
import { isVeryLight, readableTextColour } from './colour';
import type { Finish, Shade } from './shades';

interface Props {
  shade: Shade;
  displayName: string; // name in the visitor's language
  finish: Finish | null; // null = not chosen (hidden on the label)
  pack: number | null; // null = not chosen
  className?: string;
}

// Bucket size follows the pack: 1 L tin is small, 20 L pail is full size.
export const PACK_SCALE: Record<number, number> = { 1: 0.6, 4: 0.76, 5: 0.78, 10: 0.88, 20: 0.96, 25: 1 };

// Shine on the wet paint surface per finish (subtle → strong).
export const FINISH_SHINE: Record<Finish, number> = { Matt: 0.07, Satin: 0.22, Gloss: 0.48 };

// Body edges: the bucket narrows from the rim (y=120) to the base (y=445).
const TOP = 120;
const BASE = 445;
const xl = (y: number) => 62 + ((y - TOP) * 26) / (BASE - TOP);
const xr = (y: number) => 358 - ((y - TOP) * 26) / (BASE - TOP);

/** A band across the label that follows the round body (curved top and bottom). */
function band(y1: number, y2: number, bulge = 14) {
  return `M${xl(y1) - 2} ${y1} Q210 ${y1 + bulge} ${xr(y1) + 2} ${y1} L${xr(y2) + 2} ${y2} Q210 ${y2 + bulge} ${xl(y2) - 2} ${y2} Z`;
}

export default function PaintBucket({ shade, displayName, finish, pack, className }: Props) {
  const id = useId().replace(/:/g, '');
  const text = readableTextColour(shade.hex);
  // A colour that is not one of our shades: the label says so (no name or code).
  const labelName = shade.custom ? 'Custom colour request' : displayName;
  const nameSize = labelName.length > 18 ? 19 : labelName.length > 13 ? 23 : 28;
  const shine = FINISH_SHINE[finish ?? 'Satin'];
  const light = isVeryLight(shade.hex);

  return (
    <svg
      viewBox="0 0 420 480"
      className={`notranslate ${className ?? ''}`}
      role="img"
      aria-label={shade.custom
        ? `BI Paints bucket in a custom colour ${shade.hex}`
        : `BI Paints bucket in ${displayName}, shade code ${shade.code}${finish ? `, ${finish} finish` : ''}${pack ? `, ${pack} litre` : ''}`}
    >
      <defs>
        <linearGradient id={`body-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#c9ced4" />
          <stop offset="0.18" stopColor="#eef1f4" />
          <stop offset="0.36" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#e7eaee" />
          <stop offset="1" stopColor="#bcc3ca" />
        </linearGradient>
        <linearGradient id={`rim-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cdd2d8" />
        </linearGradient>
        <linearGradient id={`inner-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`cyl-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.24" />
          <stop offset="0.16" stopColor="#000" stopOpacity="0" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.72" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.26" />
        </linearGradient>
        <radialGradient id={`floor-${id}`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <filter id={`soft-${id}`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <clipPath id={`label-${id}`}>
          <path d={band(178, 410, 14)} />
        </clipPath>
        <clipPath id={`opening-${id}`}>
          <ellipse cx="210" cy="124" rx="136" ry="25" />
        </clipPath>
      </defs>

      <g className="ps-pack-scale" style={{ transform: `scale(${pack ? PACK_SCALE[pack] ?? 1 : 1})` }}>
      {/* Floor shadow */}
      <ellipse cx="210" cy="452" rx="175" ry="24" fill={`url(#floor-${id})`} />

      {/* Wire handle (behind the bucket) */}
      <path d="M58 158 C40 18, 380 18, 362 158" fill="none" stroke="#8b939c" strokeWidth="5" strokeLinecap="round" />
      <rect x="182" y="47" width="56" height="16" rx="8" fill="#2e333a" />

      {/* Body */}
      <path d={`M${xl(TOP)} ${TOP} L${xl(BASE)} ${BASE} A122 20 0 0 0 ${xr(BASE)} ${BASE} L${xr(TOP)} ${TOP} Z`}
        fill={`url(#body-${id})`} stroke="#aeb5bd" strokeWidth="1.2" />
      {/* Rolled ribs */}
      <path d={`M${xl(150)} 150 Q210 164 ${xr(150)} 150`} fill="none" stroke="#c2c8cf" strokeWidth="2" />
      <path d={`M${xl(425)} 425 Q210 441 ${xr(425)} 425`} fill="none" stroke="#c2c8cf" strokeWidth="2" />
      {/* Handle lugs */}
      <rect x="50" y="146" width="18" height="26" rx="5" fill="#d5dade" stroke="#a9b0b8" />
      <rect x="352" y="146" width="18" height="26" rx="5" fill="#d5dade" stroke="#a9b0b8" />

      {/* Rim + dark inside */}
      <ellipse cx="210" cy="120" rx="152" ry="33" fill={`url(#rim-${id})`} stroke="#b4bbc2" strokeWidth="1.2" />
      <ellipse cx="210" cy="123" rx="138" ry="26" fill="#2b2f34" />

      {/* PAINT surface (shade) */}
      <g clipPath={`url(#opening-${id})`}>
        <ellipse className="ps-paint" cx="210" cy="129" rx="136" ry="24" style={{ fill: shade.hex }} />
        {/* Shadow of the inner wall on the paint (fixed) */}
        <ellipse cx="210" cy="124" rx="136" ry="25" fill={`url(#inner-${id})`} />
        {/* Finish shine (fixed white, strength depends on finish) */}
        <ellipse className="ps-shine ps-drift" cx="168" cy="132" rx="62" ry="7" fill="#fff"
          opacity={shine} filter={`url(#soft-${id})`} />
        <ellipse className="ps-shine" cx="268" cy="138" rx="22" ry="3" fill="#fff"
          opacity={shine * 0.8} filter={`url(#soft-${id})`} />
        {/* Ripple when a new colour drops in (decoration, fixed white) */}
        <ellipse key={`r-${shade.code}`} className="ps-ripple" cx="210" cy="129" rx="120" ry="20" fill="none"
          stroke="#fff" strokeWidth="3" />
      </g>
      {/* Front lip of the rim, over the paint edge */}
      <path d="M58 121 A152 33 0 0 0 362 121" fill="none" stroke="#e4e8ec" strokeWidth="7" />
      <path d="M58 121 A152 33 0 0 0 362 121" fill="none" stroke="#b4bbc2" strokeWidth="1" transform="translate(0 4)" />

      {/* PAINT drips (shade) */}
      <path className="ps-paint" style={{ fill: shade.hex }}
        d="M236 150 C236 158 239 162 239 171 C239 179 251 179 251 171 C251 162 254 158 254 150 Z" />
      <path className="ps-paint" style={{ fill: shade.hex }}
        d="M292 145 C292 150 294 153 294 158 C294 164 302 164 302 158 C302 153 304 150 304 145 Z" />
      <path d="M241 156 L241 168" stroke="#fff" strokeOpacity={0.25 + shine * 0.6} strokeWidth="2.4"
        strokeLinecap="round" className="ps-shine" />
      {light && (
        <path d="M236 150 C236 158 239 162 239 171 C239 179 251 179 251 171 C251 162 254 158 254 150"
          fill="none" stroke="#000" strokeOpacity="0.12" className="ps-outline" />
      )}

      {/* A drop of the new colour falls into the bucket */}
      <circle key={`d-${shade.code}`} className="ps-paint ps-drop" cx="210" cy="40" r="9" style={{ fill: shade.hex }} />

      {/* Label */}
      <g clipPath={`url(#label-${id})`}>
        <rect x="40" y="170" width="340" height="260" fill="#fbfaf7" />
        {/* Logo (real file from /public) on the white top panel */}
        <image href="/bi-paints-logo.svg" x="132" y="203" width="156" height="30" preserveAspectRatio="xMidYMid meet" />

        {/* COLOUR BAND (shade) */}
        <path className="ps-paint" d={band(250, 344, 14)} style={{ fill: shade.hex }} />
        {/* Very light shades: a faint edge so the band stays visible on the white label */}
        {light && <path className="ps-outline" d={band(250, 344, 14)} fill="none" stroke="#000" strokeOpacity="0.1" />}

        <text className="ps-label-text" x="210" y="298" textAnchor="middle" style={{ fill: text }}
          fontFamily="'Public Sans', 'Nirmala UI', 'Noto Sans Devanagari', sans-serif" fontWeight="800" fontSize={nameSize}>
          {labelName}
        </text>
        {!shade.custom && (
          <text className="ps-label-text" x="210" y="326" textAnchor="middle" style={{ fill: text }} opacity="0.86"
            fontFamily="'Inter', 'Public Sans', sans-serif" fontWeight="700" fontSize="13.5" letterSpacing="3">
            {shade.code}
          </text>
        )}

        {finish && (
          <>
            <text x="118" y="386" fontFamily="'Inter', 'Public Sans', sans-serif" fontWeight="600" fontSize="11"
              letterSpacing="1.6" fill="#7a746b">FINISH</text>
            <text x="118" y="404" fontFamily="'Inter', 'Public Sans', sans-serif" fontWeight="800" fontSize="16" fill="#26231f">
              {finish.toUpperCase()}
            </text>
          </>
        )}
        {pack && (
          <>
            <text x="302" y="386" textAnchor="end" fontFamily="'Inter', 'Public Sans', sans-serif" fontWeight="600"
              fontSize="11" letterSpacing="1.6" fill="#7a746b">PACK</text>
            <text x="302" y="406" textAnchor="end" fontFamily="'Inter', 'Public Sans', sans-serif" fontWeight="800"
              fontSize="22" fill="#26231f">{pack} L</text>
          </>
        )}
      </g>
      {/* Label edge */}
      <path d={band(178, 410, 14)} fill="none" stroke="#000" strokeOpacity="0.08" />

      {/* Cylinder light + shadow over body and label (fixed) */}
      <path d={`M${xl(TOP + 8)} ${TOP + 8} L${xl(BASE)} ${BASE} A122 20 0 0 0 ${xr(BASE)} ${BASE} L${xr(TOP + 8)} ${TOP + 8} Q210 ${TOP + 40} ${xl(TOP + 8)} ${TOP + 8} Z`}
        fill={`url(#cyl-${id})`} pointerEvents="none" />

      {/* Lid: closed at first, then pops off (plays once when the bucket appears) */}
      <g className="ps-lid" aria-hidden="true">
        <ellipse cx="210" cy="122" rx="156" ry="35" fill="#c7cdd3" />
        <ellipse cx="210" cy="116" rx="156" ry="34" fill={`url(#rim-${id})`} stroke="#aeb5bd" strokeWidth="1.2" />
        <ellipse cx="210" cy="114" rx="118" ry="24" fill="none" stroke="#c9cfd5" strokeWidth="3" />
        <image href="/bi-paints-logo.svg" x="160" y="104" width="100" height="19" preserveAspectRatio="xMidYMid meet" />
      </g>
      </g>
    </svg>
  );
}
