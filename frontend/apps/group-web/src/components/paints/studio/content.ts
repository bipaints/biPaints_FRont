/**
 * content.ts — the words and settings of the Paints page that are not shades.
 *
 * Rule from the brief: NO invented prices, certifications, reviews, awards or
 * statistics. Anything we do not know yet is marked `todo: true` and is only
 * shown while developing (npm run dev), never on the live site.
 */

// ---------------------------------------------------------------- room photo
/**
 * Room view, photo mode. TODO: supply both files, then fill in the paths:
 *  - src:  a room photo with a plain WHITE / LIGHT-GREY wall, ~1600×1000 px (JPG/WebP)
 *  - mask: same size PNG, WHITE where the wall is, BLACK everywhere else
 * While these are null, a drawn SVG room is used.
 */
export const ROOM_PHOTO: { src: string | null; mask: string | null; width: number; height: number } = {
  src: null, // e.g. '/studio/room.jpg'
  mask: null, // e.g. '/studio/room-wall-mask.png'
  width: 1600,
  height: 1000,
};

// ------------------------------------------------------------ product range
export interface RangeItem {
  id: 'interior' | 'exterior' | 'primer' | 'wood-metal';
  title: string;
  text: string;
  image: string;
  link?: { label: string; href: string };
  todo?: string;
}

export const RANGE: RangeItem[] = [
  {
    id: 'interior',
    title: 'Interior',
    text: 'Colours for living rooms, bedrooms, kitchens and offices.',
    image: '/journey-vision.jpg',
    todo: 'Add the interior product names and what makes each one different.',
  },
  {
    id: 'exterior',
    title: 'Exterior',
    text: 'For outside walls that face sun and rain. Our range includes BI Ornate Superior Exterior Paint.',
    image: '/about-journey-building.jpg',
    todo: 'Add exterior product details and a photo of a painted house front.',
  },
  {
    id: 'primer',
    title: 'Primer',
    text: 'The first coat that prepares the surface so the top coat holds well.',
    image: '/business-protective.jpg',
    link: { label: 'See industrial primers', href: '/products/paints/shop' },
  },
  {
    id: 'wood-metal',
    title: 'Wood & Metal',
    text: 'Enamels for doors, windows, grills, gates and steel structures.',
    image: '/vertical-paints.png',
    link: { label: 'See enamels and coatings', href: '/products/paints/shop' },
  },
];

// ------------------------------------------------------------ why BI Paints
export interface Fact {
  title: string;
  text: string;
  todo?: boolean;
}

/** Only facts on record. Add more ONLY when they are confirmed. */
export const WHY_FACTS: Fact[] = [
  { title: 'Part of BI Group', text: 'BI Paints is one of the businesses of BI Group.' },
  { title: 'Based in Surat, Gujarat', text: 'Our team works from Surat, Gujarat.' },
  {
    title: 'Industrial range too',
    text: 'Besides wall colours we make enamels, epoxy and PU coatings, primers and thinners.',
  },
  { title: 'Talk to a person', text: 'Call us on +91 72111 68101 for help choosing a shade or product.' },
  { title: 'TODO: years in business', text: 'Add the founding year when confirmed.', todo: true },
  { title: 'TODO: certifications', text: 'Add only certifications you can show (number + issuing body).', todo: true },
];

// ------------------------------------------------------------------- calculator
/**
 * TODO: replace with the real coverage from the BI Paints product data sheet.
 * Used only as the starting value; the visitor can change it.
 */
export const DEFAULT_COVERAGE_SQFT_PER_L = 100;

// --------------------------------------------------------------------------- FAQ
export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Is the colour on my screen exactly the paint colour?',
    a: 'No. Every screen shows colours a little differently. Please check a physical sample or shade card before you buy.',
  },
  {
    q: 'How does the paint calculator work?',
    a: 'It multiplies your wall area by the number of coats and divides by the coverage per litre. It is an estimate: real use depends on the wall surface, the product and how it is applied.',
  },
  {
    q: 'What happens after I send an enquiry?',
    a: 'Our team calls you on the number you give us to talk about the shade, quantity and price. Nothing is charged online.',
  },
  {
    q: 'Can I share a shade with my family or painter?',
    a: 'Yes. Press "Share shade": the link opens this page with the same shade already selected.',
  },
  {
    q: 'Do you also make industrial coatings?',
    a: 'Yes: enamels, epoxy and PU coatings, primers and thinners. See the industrial range in our shop.',
  },
];

export const CONTACT = {
  phoneDisplay: '+91 72111 68101',
  phoneHref: 'tel:+917211168101',
  place: 'Surat, Gujarat',
};

export const SCREEN_NOTE = 'Screen colours may differ from the actual paint. Please check a physical sample.';
