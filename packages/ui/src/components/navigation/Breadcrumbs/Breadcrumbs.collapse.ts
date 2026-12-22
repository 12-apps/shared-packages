import type { BreadcrumbItemBase } from './Breadcrumbs.base';

/** A crumb as drawn: the caller's, or the "..." that stands for the hidden middle. */
export type DisplayItem<Item extends BreadcrumbItemBase = BreadcrumbItemBase> = Item | BreadcrumbItemBase;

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
    const firstItem = items[0];
    const tail = items.slice(-(effectiveMaxItems - 2));

    return {
      displayItems: firstItem ? [firstItem, ...tail] : tail,
      collapsedItems: items.slice(1, -(effectiveMaxItems - 2)) };
  }

  if (collapseBehavior === 'ellipsis') {
    const half = Math.floor(effectiveMaxItems / 2);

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
