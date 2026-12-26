/**
 * listMemory.ts — the product list's filters, remembered while the visitor
 * moves between shop pages (product -> back to the list). Not saved on refresh.
 */

export type Sort = 'recommended' | 'name' | 'shades';

export const listMemory = {
  category: '',
  query: '',
  inStockOnly: false,
  sort: 'recommended' as Sort,
  /** true = put the cursor in the search box when the list opens */
  focusSearch: false,
};
