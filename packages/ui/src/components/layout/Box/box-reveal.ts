import type { BoxBaseProps } from './Box.base';

/** `revealKey` in its two spellings, as one: what is counted, and where the box is brought. */
export function revealOf(reveal: BoxBaseProps['revealKey']): { key: string | number | undefined; align: 'nearest' | 'start' } {
  if (typeof reveal !== 'object') return { key: reveal, align: 'nearest' };
  return { key: reveal.key, align: reveal.align ?? 'nearest' };
}
