/**
 * shades.ts — THE one list of shades shown in the Shade Studio.
 *
 * ⚠ PLACEHOLDERS: all 40 shades below are SAMPLE data (codes start with "PH-").
 * TODO: replace them with the real BI Paints shade card: code, English name,
 * Hindi name, hex (from the shade card / colour lab), family and finishes.
 * Nothing else needs to change: the whole page reads this file.
 */

export type Finish = 'Matt' | 'Satin' | 'Gloss';
export type ShadeFamily =
  | 'whites' | 'yellows' | 'oranges' | 'reds' | 'pinks'
  | 'purples' | 'blues' | 'greens' | 'browns' | 'greys';

export interface Shade {
  id: string;
  code: string;
  name: string;
  nameHi: string;
  hex: string; // "#RRGGBB"
  family: ShadeFamily;
  finishes: Finish[];
  /** true = sample data, replace before launch */
  placeholder: boolean;
  /** true = a colour the customer picked/typed that is not one of our shades */
  custom?: boolean;
}

/** A real BI Paints shade from the database (GET /api/shades) in the studio's shape. */
export function fromRealShade(r: { code: string; label: string; name: string; hex: string; family: string }): Shade {
  return {
    id: r.code,
    code: r.label, // what customers see: "RAL 9005", "IS 538"
    name: r.name,
    nameHi: r.name, // no Hindi names in the data yet: shown in English
    hex: r.hex.toUpperCase(),
    family: r.family as ShadeFamily,
    finishes: ['Matt', 'Satin', 'Gloss'],
    placeholder: false,
  };
}

/** Any colour from the colour picker / HEX box. */
export function customShade(hex: string): Shade {
  return {
    id: `custom-${hex}`,
    code: '',
    name: 'Custom colour',
    nameHi: 'Custom colour',
    hex: hex.toUpperCase(),
    family: 'greys',
    finishes: ['Matt', 'Satin', 'Gloss'],
    placeholder: false,
    custom: true,
  };
}

/** A real shade we know exists (RAL 5015 Sky Blue) shown while the list loads. */
export const LOADING_SHADE: Shade = fromRealShade({ code: '5015', label: 'RAL 5015', name: 'Sky Blue', hex: '#2874B2', family: 'blues' });

export const FAMILIES: { id: ShadeFamily; label: string }[] = [
  { id: 'whites', label: 'Whites' },
  { id: 'yellows', label: 'Yellows' },
  { id: 'oranges', label: 'Oranges' },
  { id: 'reds', label: 'Reds' },
  { id: 'pinks', label: 'Pinks' },
  { id: 'purples', label: 'Purples' },
  { id: 'blues', label: 'Blues' },
  { id: 'greens', label: 'Greens' },
  { id: 'browns', label: 'Browns' },
  { id: 'greys', label: 'Greys' },
];

export const FINISHES: Finish[] = ['Matt', 'Satin', 'Gloss'];
export const PACK_SIZES = [1, 4, 10, 20] as const;
export type PackSize = (typeof PACK_SIZES)[number];

const ALL: Finish[] = ['Matt', 'Satin', 'Gloss'];
const MS: Finish[] = ['Matt', 'Satin'];
const SG: Finish[] = ['Satin', 'Gloss'];

// [code, name, nameHi, hex, family, finishes]
const RAW: [string, string, string, string, ShadeFamily, Finish[]][] = [
  ['PH-WH-01', 'Pure Chalk', 'शुद्ध खड़िया', '#F7F6F2', 'whites', ALL],
  ['PH-WH-02', 'Ivory Lace', 'आइवरी लेस', '#F3ECDD', 'whites', ALL],
  ['PH-WH-03', 'Morning Mist', 'सुबह की धुंध', '#ECEEEA', 'whites', MS],
  ['PH-WH-04', 'Linen Cream', 'लिनन क्रीम', '#EFE6D2', 'whites', ALL],

  ['PH-YE-01', 'Lemon Zest', 'नींबू पीला', '#F2D43D', 'yellows', ALL],
  ['PH-YE-02', 'Sunflower', 'सूरजमुखी', '#FFD400', 'yellows', ALL],
  ['PH-YE-03', 'Butter Cream', 'मक्खन क्रीम', '#F5E3A3', 'yellows', MS],
  ['PH-YE-04', 'Mustard Field', 'सरसों का खेत', '#C9A227', 'yellows', ALL],

  ['PH-OR-01', 'Saffron', 'केसरिया', '#F28C28', 'oranges', ALL],
  ['PH-OR-02', 'Terracotta', 'टेराकोटा', '#C8643B', 'oranges', MS],
  ['PH-OR-03', 'Apricot Glow', 'खुबानी', '#F6B98A', 'oranges', MS],
  ['PH-OR-04', 'Burnt Amber', 'गहरा अंबर', '#B35A1F', 'oranges', ALL],

  ['PH-RE-01', 'Sindoor Red', 'सिंदूरी लाल', '#C1272D', 'reds', ALL],
  ['PH-RE-02', 'Brick Kiln', 'ईंट लाल', '#9E3B2F', 'reds', MS],
  ['PH-RE-03', 'Pomegranate', 'अनार', '#A3123A', 'reds', ALL],
  ['PH-RE-04', 'Maroon Velvet', 'मैरून मखमल', '#6B1E2A', 'reds', SG],

  ['PH-PI-01', 'Rose Petal', 'गुलाब पंखुड़ी', '#F2B8C2', 'pinks', MS],
  ['PH-PI-02', 'Lotus Pink', 'कमल गुलाबी', '#E58FA8', 'pinks', ALL],
  ['PH-PI-03', 'Blush Sand', 'हल्की गुलाबी रेत', '#E9C6BC', 'pinks', MS],
  ['PH-PI-04', 'Rani Pink', 'रानी गुलाबी', '#D1307A', 'pinks', ALL],

  ['PH-PU-01', 'Lavender Haze', 'लैवेंडर', '#C7B8DC', 'purples', MS],
  ['PH-PU-02', 'Jamun', 'जामुनी', '#5B2A5E', 'purples', ALL],
  ['PH-PU-03', 'Lilac Dawn', 'बकाइन', '#B49ACB', 'purples', MS],
  ['PH-PU-04', 'Royal Plum', 'शाही बेर', '#6E3B73', 'purples', SG],

  ['PH-BL-01', 'Sky Breeze', 'आसमानी', '#A9CFE8', 'blues', ALL],
  ['PH-BL-02', 'Calm Lake', 'शांत झील', '#5B8DB8', 'blues', ALL],
  ['PH-BL-03', 'Indigo Night', 'नील रात', '#233A68', 'blues', ALL],
  ['PH-BL-04', 'Peacock Blue', 'मोर नीला', '#1F6F8B', 'blues', SG],

  ['PH-GR-01', 'Mint Leaf', 'पुदीना', '#BFE0C8', 'greens', MS],
  ['PH-GR-02', 'Sage Garden', 'सेज हरा', '#9CAF88', 'greens', ALL],
  ['PH-GR-03', 'Neem Green', 'नीम हरा', '#4F7A3A', 'greens', ALL],
  ['PH-GR-04', 'Forest Deep', 'घना जंगल', '#234D35', 'greens', SG],

  ['PH-BR-01', 'Sandalwood', 'चंदन', '#C9A27E', 'browns', ALL],
  ['PH-BR-02', 'Coffee Bean', 'कॉफ़ी', '#5A3A29', 'browns', ALL],
  ['PH-BR-03', 'Teak Wood', 'सागौन', '#8A5A35', 'browns', SG],
  ['PH-BR-04', 'Desert Sand', 'रेगिस्तानी रेत', '#D8C3A0', 'browns', MS],

  ['PH-GY-01', 'Pebble Grey', 'कंकड़ धूसर', '#B8B5AE', 'greys', ALL],
  ['PH-GY-02', 'Slate', 'स्लेटी', '#6B7178', 'greys', ALL],
  ['PH-GY-03', 'Charcoal', 'कोयला', '#2E3134', 'greys', ALL],
  ['PH-GY-04', 'Midnight Black', 'आधी रात काला', '#121314', 'greys', SG],
];

export const SHADES: Shade[] = RAW.map(([code, name, nameHi, hex, family, finishes]) => ({
  id: code.toLowerCase(),
  code,
  name,
  nameHi,
  hex,
  family,
  finishes,
  placeholder: true,
}));

export const DEFAULT_SHADE_CODE = 'PH-BL-02';

export function findShade(code: string | null | undefined): Shade | undefined {
  if (!code) return undefined;
  const c = code.trim().toUpperCase();
  return SHADES.find((s) => s.code === c);
}

/** Shade name in the visitor's language (Hindi when "hi" is chosen). */
export function shadeName(shade: Shade, language: string | null | undefined): string {
  return language === 'hi' ? shade.nameHi : shade.name;
}
