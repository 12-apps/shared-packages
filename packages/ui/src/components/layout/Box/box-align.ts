import type { BoxAlign } from './Box.base';

/** `BoxAlign` in flexbox's own words, which are the same on the web and in Yoga. On its own, for a component that has no `Box` in it. */
export const flexAlign = (align: BoxAlign) => (align === 'start' || align === 'end' ? (`flex-${align}` as const) : align);
