/** The viewer's rules, with no renderer behind them: both builds read them here. */
import type { LightboxBaseProps, LightboxItem } from './Lightbox.base';
import { DEFAULT_AUTOPLAY_INTERVAL_MS, ZOOM } from './Lightbox.metrics';

export const clampZoom = (zoom: number): number => Math.max(ZOOM.min, Math.min(ZOOM.max, zoom));
export const zoomedIn = (zoom: number): number => clampZoom(zoom * ZOOM.step);
export const zoomedOut = (zoom: number): number => clampZoom(zoom / ZOOM.step);

/** `index` held inside the gallery; 0 for an empty one. */
export const clampIndex = (index: number, count: number): number => Math.max(0, Math.min(index, count - 1));

/** Where asking for `index` lands: looping wraps both ways, otherwise it sticks at the ends. */
export const landingIndex = (index: number, count: number, loop: boolean): number =>
  loop ? ((index % count) + count) % count : clampIndex(index, count);

/** Items with no explicit type are images. */
export const isImageItem = (item?: LightboxItem): item is LightboxItem =>
  Boolean(item && (item.type === 'image' || !item.type));

export const autoplayInterval = (autoplay: LightboxBaseProps['autoplay']): number =>
  (typeof autoplay === 'object' && autoplay.interval) || DEFAULT_AUTOPLAY_INTERVAL_MS;

/** Every element gets `${dataTestId}-suffix` when the caller supplied an id, and `lightbox-suffix` otherwise. */
export const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    dataTestId ? `${dataTestId}-${suffix}` : `lightbox-${suffix}`;
