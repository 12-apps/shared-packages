import type { TimelineBaseProps, TimelineItem } from './Timeline.base';

/** WHAT A TIMELINE SHOWS, decided once for both renderers. */

export type TimelineVariant = NonNullable<TimelineBaseProps['variant']>;
export type TimelineOrientation = NonNullable<TimelineBaseProps['orientation']>;

/** Only a description earns an entry its toggle; `compact` prints it outright. */
export const hasToggle = (item: TimelineItem, variant: TimelineVariant): boolean =>
  Boolean(item.description) && variant !== 'compact';

export const areDetailsOpen = (isExpanded: boolean, variant: TimelineVariant): boolean =>
  isExpanded || variant === 'detailed';

/** Every second entry of an alternating column has its dot on the right. */
export const isMirrored = (index: number, alternating: boolean): boolean => alternating && index % 2 !== 0;

export const metadataLines = (item: TimelineItem): Array<{ key: string; text: string }> =>
  Object.entries(item.metadata ?? {}).map(([key, value]) => ({ key, text: `${key}: ${value}` }));

export const withToggled = (open: ReadonlySet<string>, id: string): Set<string> => {
  const next = new Set(open);
  if (!next.delete(id)) next.add(id);
  return next;
};
