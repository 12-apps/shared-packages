import type { ToastCardProps as CardProps } from '@12-apps/ui/feedback/ToastLayer';

import type { ToastAction } from '../core';

/** One toast as drawn, and its frame alone: `@12-apps/ui` draws both, on the web and on a device. */
export { ToastCard, ToastSurface, signalOnInverse } from '@12-apps/ui/feedback/ToastLayer';

export type ToastCardProps = CardProps<ToastAction>;
