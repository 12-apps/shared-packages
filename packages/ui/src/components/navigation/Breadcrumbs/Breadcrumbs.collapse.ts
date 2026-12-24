import type { BreadcrumbItemBase } from './Breadcrumbs.base';

/** A crumb as drawn: the caller's, or the "..." that stands for the hidden middle. */
export type DisplayItem<Item extends BreadcrumbItemBase = BreadcrumbItemBase> = Item | BreadcrumbItemBase;

/** The menu's place in the trail: `BreadcrumbEntry` draws its button there, never this label. */
const MENU_PLACE: BreadcrumbItemBase = { label: '...' };

// Long trails either hide their middle behind a menu or replace it with an
// ellipsis crumb; short ones pass straight through. Shared by both renderers.
export const collapseItems = <Item extends BreadcrumbItemBase>({
  items,
  effectiveMaxItems,
  collapseBehavior }: {
  items: Item[];
  effectiveMaxItems: number;
  collapseBehavior: string;
}): { displayItems: DisplayItem<Item>[]; collapsedItems: Item[] } => {
  if (items.length <= effectiveMaxItems) {
    return { displayItems: items, collapsedItems: [] };
  }

  if (collapseBehavior === 'menu') {
    // The first crumb, the menu and the current page always have a place, so a
    // `max` under 3 still draws those three. Each other crumb is on the line or
    // in the menu, never in neither.
    const tailStart = Math.max(1, items.length - Math.max(1, effectiveMaxItems - 2));
    const first = items.slice(0, 1);
    const hidden = items.slice(1, tailStart);
    const tail = items.slice(tailStart);

    return {
      displayItems: hidden.length > 0 ? [...first, MENU_PLACE, ...tail] : [...first, ...tail],
      collapsedItems: hidden };
  }

  if (collapseBehavior === 'ellipsis') {
    // The first crumb and the current page always have a place here too.
    const half = Math.max(1, Math.floor(effectiveMaxItems / 2));
    if (items.length <= 2 * half) return { displayItems: items, collapsedItems: [] };

    return {
      displayItems: [
        ...items.slice(0, half),
        { label: '...', href: '#', isEllipsis: true },
        ...items.slice(-half),
      ],
      collapsedItems: [] };
  }

  return { displayItems: items, collapsedItems: [] };
};
