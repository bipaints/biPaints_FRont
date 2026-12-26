/**
 * categoryMedia.ts — photo, colour and short text for each product category.
 *
 * Photos are the website's own images in /public. The text describes what
 * each TYPE of coating is generally used for. PLEASE CHECK it with the BI
 * Paints technical team and correct anything that does not fit your products.
 */

export interface CategoryMedia {
  image: string; // application photo
  more?: string[]; // extra photos, so products in one category do not all look the same
  accent: string; // label colour on the pack shot
  blurb: string; // one sentence for cards and the product page
  uses: string[]; // "Typical uses" on the product page
}

const MEDIA: Record<string, CategoryMedia> = {
  'qd-enamel': {
    image: '/business-industrial.jpg',
    accent: '#d35400',
    blurb: 'Quick-drying enamel for steel structures, machinery and fabricated parts.',
    uses: ['Steel structures and fabrication', 'Machinery and equipment', 'Road marking and safety colours'],
  },
  enamel: {
    image: '/product-img3.jpg',
    accent: '#c0392b',
    blurb: 'Glossy synthetic enamel for a durable, decorative finish on metal and wood.',
    uses: ['Gates, grills and railings', 'Doors and windows', 'General metal and wood surfaces'],
  },
  'epoxy-finish-paint': {
    image: '/business-protective.jpg',
    more: ['/wwd2-cat-energy.jpg'],
    accent: '#1a5276',
    blurb: 'Two-pack epoxy finish for strong chemical and abrasion resistance in plants and tanks.',
    uses: ['Storage tanks and process plants', 'Chemical and industrial areas', 'Machinery and steel structures'],
  },
  'pu-thane': {
    image: '/business-automotive.jpg',
    accent: '#6c3483',
    blurb: 'Polyurethane top coat that keeps its gloss and colour outdoors.',
    uses: ['Outdoor steel structures', 'Vehicles and equipment', 'Final top coat over epoxy primers'],
  },
  'aro-paint': {
    image: '/product-img2.jpg',
    accent: '#117864',
    blurb: 'Industrial finish paint in a wide range of standard RAL and IS shades.',
    uses: ['Pipelines and plant equipment', 'Steel structures', 'Colour coding'],
  },
  'epoxy-primer-mio': {
    image: '/business-marine.jpg',
    more: ['/project-amns-ports.jpg', '/wwd2-cat-shipping.jpg', '/business-container.jpg', '/project-lt.jpg', '/business-protective.jpg'],
    accent: '#7b241c',
    blurb: 'Epoxy primers and MIO coats that protect steel against corrosion.',
    uses: ['Primer coat on blasted steel', 'Marine and port structures', 'Intermediate coat in a paint system'],
  },
  'epoxy-mastic': {
    image: '/project-amns-ports.jpg',
    accent: '#5d6d7e',
    blurb: 'High-build epoxy mastic for heavy-duty protection of steel.',
    uses: ['Maintenance painting', 'Ports and marine steel', 'Heavy-duty industrial areas'],
  },
  'primer-non-epoxy': {
    image: '/category-coil-coating.jpg',
    accent: '#a04000',
    blurb: 'Single-pack anti-corrosive primers for steel.',
    uses: ['First coat on steel', 'Under enamel finishes', 'Fabrication shops'],
  },
  'hr-aluminium-heat-resistant': {
    image: '/project-godrej.jpg',
    more: ['/product-img.jpg'],
    accent: '#7f8c8d',
    blurb: 'Heat-resistant aluminium paint for hot surfaces.',
    uses: ['Chimneys and exhaust pipes', 'Heat exchangers and boilers', 'Hot pipelines'],
  },
  thinner: {
    image: '/about-lab.png',
    more: ['/about-factory.png', '/about-mega-paintcans.jpg'],
    accent: '#2e86c1',
    blurb: 'Thinners matched to each BI Paints system, for application and cleaning.',
    uses: ['Thinning paint to the right viscosity', 'Cleaning spray guns and tools'],
  },
  'clear-varnish': {
    image: '/blog-paints.png',
    more: ['/about-mega-paintcans.jpg'],
    accent: '#b7950b',
    blurb: 'Quick-drying transparent varnish for a clear protective coat.',
    uses: ['Clear coat over finishes', 'Wood and metal protection'],
  },
  'marking-ink': {
    image: '/product-img0.jpg',
    accent: '#1c2833',
    blurb: 'Marking ink for identifying steel sections, pipes and plates.',
    uses: ['Steel mills and stockyards', 'Pipe and plate marking'],
  },
  'others-specialty': {
    image: '/about-warehouse.png',
    more: ['/about-mega-warehouse.jpg'],
    accent: '#34495e',
    blurb: 'Specialty coatings, from silver paint to bituminous black.',
    uses: ['Special-purpose coatings', 'Ask us for advice on your project'],
  },
};

const DEFAULT: CategoryMedia = {
  image: '/about-mega-paintcans.jpg',
  accent: '#0f1f3d',
  blurb: 'Industrial coatings made by BI Paints.',
  uses: [],
};

export function categoryMedia(slug: string): CategoryMedia {
  return MEDIA[slug] ?? DEFAULT;
}

/** Photo for one product: picks from the category's photos by product name, so it never changes between visits. */
export function productImage(categorySlug: string, productSlug: string): string {
  const m = categoryMedia(categorySlug);
  const all = [m.image, ...(m.more ?? [])];
  let hash = 0;
  for (const ch of productSlug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return all[hash % all.length]!;
}
