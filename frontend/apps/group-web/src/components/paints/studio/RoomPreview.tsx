/**
 * RoomPreview — the selected shade on a room wall. ONLY the wall changes.
 *
 * Photo mode (when ROOM_PHOTO.src + mask are set in content.ts):
 *   room photo  +  a layer of the shade colour, cut out by the wall mask and
 *   blended with "multiply", so the photo's own shadows and light stay on the
 *   wall. (No hue-rotate filter on the whole image.)
 *
 * SVG mode (default until the photo exists): a drawn room. The wall shapes are
 * the only "ps-paint" layers; furniture, floor and ceiling have fixed colours,
 * and fixed shadow/light layers sit on top of the wall.
 */

import { useId } from 'react';
import { FINISH_SHINE } from './PaintBucket';
import { ROOM_PHOTO } from './content';
import type { Finish, Shade } from './shades';

interface Props {
  shade: Shade;
  displayName: string;
  finish: Finish;
  className?: string;
}

function PhotoRoom({ shade, displayName, finish }: Props) {
  const mask = `url(${ROOM_PHOTO.mask})`;
  return (
    <div className="ps-room-photo" style={{ aspectRatio: `${ROOM_PHOTO.width} / ${ROOM_PHOTO.height}` }}
      role="img" aria-label={`A room with the wall painted in ${displayName}`}>
      <img src={ROOM_PHOTO.src!} alt="" width={ROOM_PHOTO.width} height={ROOM_PHOTO.height} decoding="async" />
      <div className="ps-paint-layer" style={{ backgroundColor: shade.hex, maskImage: mask, WebkitMaskImage: mask }} />
      <div className="ps-shine-layer" style={{ opacity: FINISH_SHINE[finish] * 0.35, maskImage: mask, WebkitMaskImage: mask }} />
    </div>
  );
}

function SvgRoom({ shade, displayName, finish, className }: Props) {
  const id = useId().replace(/:/g, '');
  const wall = { fill: shade.hex };
  return (
    <svg viewBox="0 0 1200 760" className={`notranslate ${className ?? ''}`} role="img"
      aria-label={`A living room with the wall painted in ${displayName}`}>
      <defs>
        <linearGradient id={`wallLight-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.10" />
          <stop offset="0.25" stopColor="#000" stopOpacity="0" />
          <stop offset="0.85" stopColor="#000" stopOpacity="0.04" />
          <stop offset="1" stopColor="#000" stopOpacity="0.16" />
        </linearGradient>
        <radialGradient id={`window-${id}`} cx="0.12" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.30" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`lampGlow-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6e0" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff6e0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`sheen-${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`floor-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#a87b52" />
          <stop offset="1" stopColor="#8a5f3b" />
        </linearGradient>
        <filter id={`blur-${id}`} x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <filter id={`blurS-${id}`} x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* ===== WALLS (the only layers that take the shade) ===== */}
      <rect className="ps-paint" x="0" y="0" width="1030" height="572" style={wall} />
      <polygon className="ps-paint" points="1030,0 1200,0 1200,640 1030,572" style={wall} />

      {/* Fixed light and shadow ON the walls (they stay, whatever the colour) */}
      <rect x="0" y="0" width="1030" height="572" fill={`url(#wallLight-${id})`} />
      <rect x="0" y="0" width="1030" height="572" fill={`url(#window-${id})`} />
      <polygon points="1030,0 1200,0 1200,640 1030,572" fill="#000" opacity="0.17" />
      <line x1="1030" y1="0" x2="1030" y2="572" stroke="#000" strokeOpacity="0.12" strokeWidth="2" />
      <rect className="ps-shine" x="0" y="0" width="1030" height="572" fill={`url(#sheen-${id})`} opacity={FINISH_SHINE[finish] * 0.22} />

      {/* Ceiling + cornice */}
      <rect x="0" y="0" width="1030" height="30" fill="#f7f5f1" />
      <polygon points="1030,0 1200,0 1200,22 1030,30" fill="#eceae5" />
      <rect x="0" y="30" width="1030" height="6" fill="#e6e3dd" />

      {/* Lamp glow on the wall */}
      <ellipse cx="190" cy="300" rx="190" ry="170" fill={`url(#lampGlow-${id})`} />

      {/* Artwork (fixed) + its shadow on the wall */}
      <rect x="452" y="128" width="250" height="168" fill="#000" opacity="0.22" filter={`url(#blurS-${id})`} />
      <rect x="440" y="116" width="250" height="168" fill="#2a2622" />
      <rect x="452" y="128" width="226" height="144" fill="#f4efe6" />
      <rect x="472" y="146" width="186" height="108" fill="#e7dccb" />
      <circle cx="530" cy="196" r="34" fill="#c8643b" />
      <rect x="560" y="176" width="78" height="60" fill="#233a68" opacity="0.85" />
      <path d="M472 254 Q540 214 600 236 T658 228 L658 254 Z" fill="#9caf88" />

      {/* Skirting */}
      <rect x="0" y="560" width="1030" height="16" fill="#f3f0ea" />
      <polygon points="1030,560 1200,625 1200,642 1030,576" fill="#e4e0d8" />

      {/* Floor */}
      <polygon points="0,576 1030,576 1200,642 1200,760 0,760" fill={`url(#floor-${id})`} />
      {[620, 670, 725].map((y) => (
        <line key={y} x1="0" y1={y} x2="1200" y2={y + 14} stroke="#6d4a2d" strokeOpacity="0.25" strokeWidth="2" />
      ))}
      {[140, 380, 610, 860, 1080].map((x) => (
        <line key={x} x1={x} y1="576" x2={x - 40} y2="760" stroke="#6d4a2d" strokeOpacity="0.18" strokeWidth="2" />
      ))}

      {/* Rug */}
      <path d="M250 690 L330 612 L900 612 L990 690 Z" fill="#ece5d8" />
      <path d="M250 690 L330 612 L900 612 L990 690 Z" fill="none" stroke="#d6cbb8" strokeWidth="6" />

      {/* Sofa shadow on wall and floor */}
      <ellipse cx="620" cy="470" rx="330" ry="70" fill="#000" opacity="0.20" filter={`url(#blur-${id})`} />
      <ellipse cx="620" cy="628" rx="330" ry="16" fill="#000" opacity="0.30" filter={`url(#blurS-${id})`} />

      {/* Sofa (fixed colours) */}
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

      {/* Floor lamp */}
      <rect x="186" y="270" width="6" height="350" fill="#2b2925" />
      <ellipse cx="189" cy="622" rx="34" ry="8" fill="#2b2925" />
      <path d="M140 270 L238 270 L218 198 L160 198 Z" fill="#efe6d6" />
      <path d="M140 270 L238 270" stroke="#d8ccb6" strokeWidth="3" />

      {/* Side table + vase */}
      <rect x="980" y="520" width="110" height="10" rx="4" fill="#6b4a33" />
      <rect x="1030" y="530" width="10" height="92" fill="#6b4a33" />
      <path d="M1018 520 Q1010 486 1030 470 L1040 470 Q1060 486 1052 520 Z" fill="#e9e2d6" />
      {/* Plant */}
      <path d="M1100 640 L1170 640 L1160 720 L1110 720 Z" fill="#c9bba6" />
      <g fill="#4f7a3a">
        <ellipse cx="1120" cy="580" rx="18" ry="48" transform="rotate(-25 1120 580)" />
        <ellipse cx="1150" cy="570" rx="18" ry="56" />
        <ellipse cx="1178" cy="585" rx="18" ry="46" transform="rotate(28 1178 585)" />
      </g>
      <g fill="#3d6230">
        <ellipse cx="1135" cy="600" rx="14" ry="38" transform="rotate(-45 1135 600)" />
        <ellipse cx="1165" cy="600" rx="14" ry="38" transform="rotate(40 1165 600)" />
      </g>
    </svg>
  );
}

export default function RoomPreview(props: Props) {
  return ROOM_PHOTO.src && ROOM_PHOTO.mask ? <PhotoRoom {...props} /> : <SvgRoom {...props} />;
}
