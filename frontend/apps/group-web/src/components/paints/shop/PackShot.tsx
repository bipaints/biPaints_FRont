/**
 * PackShot — a drawn BI Paints pail (20/25 L) or tin (5 L and smaller) with a
 * printed label: brand, product name, category, pack size and shade.
 *
 * Drawn as SVG (no photo files), so every product gets a matching, sharp
 * "pack shot" that loads instantly. When a real product photo is available
 * later, it can replace this on the product page.
 */

import { useId } from 'react';

interface Props {
  name: string;
  category: string;
  accent: string; // label colour (from categoryMedia)
  packLitres?: number;
  shadeLabel?: string | null; // "RAL 9005"
  shadeHex?: string | null; // colour strip, when known
  className?: string;
  title?: string;
}

/** Split a product name into at most 3 short lines for the label. */
function wrap(text: string, max = 15): string[] {
  const words = text.replace(/^BI\s+/i, '').split(/\s+/);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + word).length <= max) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  if (lines.length > 3) return [...lines.slice(0, 2), lines.slice(2).join(' ').slice(0, max - 1) + '…'];
  return lines;
}

export default function PackShot({
  name, category, accent, packLitres = 20, shadeLabel, shadeHex, className, title,
}: Props) {
  const id = useId().replace(/:/g, '');
  const tin = packLitres <= 5;
  // Pail: tapered body. Tin: straight, shorter body.
  const top = tin ? 96 : 74;
  const bottom = 228;
  const taper = tin ? 0 : 8;
  const left = tin ? 46 : 36;
  const right = 200 - left;
  const labelTop = tin ? 118 : 98;
  const labelBottom = tin ? 206 : 202;
  const lines = wrap(name);
  // Skip the small category line when the name already says it ("PU THANE" / "PU Thane").
  const showCategory = !!category && !name.toUpperCase().includes(category.toUpperCase());
  const fontSize = lines.some((l) => l.length > 13) ? 11.5 : 13;
  const xAt = (y: number, side: 'l' | 'r') => {
    const t = (y - top) / (bottom - top);
    return side === 'l' ? left + taper * t + 2 : right - taper * t - 2;
  };

  return (
    <svg
      viewBox="0 0 200 240"
      className={className}
      role="img"
      aria-label={title ?? `${name}, ${packLitres} litre pack`}
    >
      <defs>
        <linearGradient id={`metal-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#c9d0d7" />
          <stop offset="0.18" stopColor="#f5f7f9" />
          <stop offset="0.5" stopColor="#e3e8ec" />
          <stop offset="0.82" stopColor="#f8fafb" />
          <stop offset="1" stopColor="#bcc4cc" />
        </linearGradient>
        <linearGradient id={`lid-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#eef1f4" />
          <stop offset="1" stopColor="#aeb7c0" />
        </linearGradient>
        <linearGradient id={`shine-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.10" />
          <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </linearGradient>
      </defs>

      {/* Floor shadow */}
      <ellipse cx="100" cy="230" rx={tin ? 60 : 70} ry="7" fill="#0f1f3d" opacity="0.12" />

      {/* Wire handle */}
      <path
        d={tin ? `M${left + 18} ${top + 4} C${left + 18} ${top - 40}, ${right - 18} ${top - 40}, ${right - 18} ${top + 4}`
               : `M${left + 2} ${top + 6} C${left + 2} 8, ${right - 2} 8, ${right - 2} ${top + 6}`}
        fill="none" stroke="#8d97a1" strokeWidth="3"
      />
      <rect x="84" y={tin ? top - 34 : 18} width="32" height="9" rx="4.5" fill="#2b3440" />

      {/* Body */}
      <path
        d={`M${left} ${top} L${right} ${top} L${right - taper} ${bottom - 6} Q${right - taper} ${bottom} ${right - taper - 6} ${bottom}
            L${left + taper + 6} ${bottom} Q${left + taper} ${bottom} ${left + taper} ${bottom - 6} Z`}
        fill={`url(#metal-${id})`} stroke="#aab3bc" strokeWidth="1"
      />
      {/* Lid */}
      <rect x={left - 5} y={top - 14} width={right - left + 10} height="16" rx="6" fill={`url(#lid-${id})`} stroke="#9aa4ae" />
      {/* Rolled ribs */}
      <path d={`M${xAt(top + 12, 'l')} ${top + 12} L${xAt(top + 12, 'r')} ${top + 12}`} stroke="#b5bec6" strokeWidth="1.5" />
      <path d={`M${xAt(bottom - 14, 'l')} ${bottom - 14} L${xAt(bottom - 14, 'r')} ${bottom - 14}`} stroke="#b5bec6" strokeWidth="1.5" />

      {/* Label */}
      <path
        d={`M${xAt(labelTop, 'l')} ${labelTop} L${xAt(labelTop, 'r')} ${labelTop} L${xAt(labelBottom, 'r')} ${labelBottom} L${xAt(labelBottom, 'l')} ${labelBottom} Z`}
        fill="#ffffff"
      />
      <path
        d={`M${xAt(labelTop, 'l')} ${labelTop} L${xAt(labelTop, 'r')} ${labelTop} L${xAt(labelTop + 22, 'r')} ${labelTop + 22} L${xAt(labelTop + 22, 'l')} ${labelTop + 22} Z`}
        fill={accent}
      />
      <text x="100" y={labelTop + 15.5} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800"
        fontSize="11" letterSpacing="2.5" fill="#ffffff">
        BI PAINTS
      </text>

      {lines.map((line, i) => (
        <text key={i} x="100" y={labelTop + 40 + i * (fontSize + 3)} textAnchor="middle"
          fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize={fontSize} fill="#0f1f3d">
          {line.toUpperCase()}
        </text>
      ))}
      {showCategory && (
        <text x="100" y={labelBottom - 24} textAnchor="middle" fontFamily="Inter, Arial, sans-serif"
          fontSize="7.5" letterSpacing="1" fill="#6b7280">
          {category.toUpperCase().slice(0, 26)}
        </text>
      )}

      {/* Shade strip (colour when known, otherwise the shade code) */}
      {shadeLabel && (
        <>
          <rect x={xAt(labelBottom - 15, 'l') + 8} y={labelBottom - 15} width="46" height="10" rx="2"
            fill={shadeHex ?? '#eef0f3'} stroke="#d5d9de" strokeWidth="0.5" />
          {!shadeHex && (
            <text x={xAt(labelBottom - 15, 'l') + 31} y={labelBottom - 7.6} textAnchor="middle"
              fontFamily="Inter, Arial, sans-serif" fontSize="6.5" fontWeight="700" fill="#4b5563">
              {shadeLabel}
            </text>
          )}
        </>
      )}
      {/* Pack size badge */}
      <circle cx={xAt(labelBottom - 10, 'r') - 14} cy={labelBottom - 12} r="11" fill={accent} />
      <text x={xAt(labelBottom - 10, 'r') - 14} y={labelBottom - 9} textAnchor="middle"
        fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="8.5" fill="#ffffff">
        {packLitres}L
      </text>

      {/* Soft shading over everything */}
      <path
        d={`M${left} ${top} L${right} ${top} L${right - taper} ${bottom} L${left + taper} ${bottom} Z`}
        fill={`url(#shine-${id})`}
      />
    </svg>
  );
}
