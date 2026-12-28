import type { TimelineBaseProps, TimelineItem } from './Timeline.base';
import { TIMELINE_METRICS as M } from './Timeline.metrics';

/** WHAT A TIMELINE SHOWS, decided once for both renderers. */

export type TimelineVariant = NonNullable<TimelineBaseProps['variant']>;
export type TimelineOrientation = NonNullable<TimelineBaseProps['orientation']>;

/** What an entry holds behind its card earns it a toggle. `compact` hides nothing it could open, and `detailed` hides nothing. */
export function hasToggle(item: TimelineItem, variant: TimelineVariant): boolean {
  if (variant === 'compact') return false;
  if (item.description) return true;
  return variant !== 'detailed' && (Boolean(item.action) || metadataLines(item).length > 0);
}

/** How long an entry waits before it slides in. */
export const entranceDelayMs = (index: number): number => Math.min(index * M.slide.staggerMs, M.slide.maxDelayMs);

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
