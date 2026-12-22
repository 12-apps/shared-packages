/**
 * The frame's keyboard, read structurally so the web and react-native-web share
 * it: the native type program has no DOM lib, and a device sends no keys.
 */
export interface CarouselKeyEvent {
  key: string;
  defaultPrevented?: boolean;
  target?: unknown;
  currentTarget?: unknown;
}

interface CarouselKeyActions {
  enabled: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Enter or Space on the focused frame: the keyboard's tap on the active slide. */
  onActivate?: () => void;
}

const ARROW_STEPS: Record<string, 'onPrev' | 'onNext'> = { ArrowLeft: 'onPrev', ArrowRight: 'onNext' };
const ACTIVATE_KEYS = new Set(['Enter', ' ']);

interface ElementLike {
  isContentEditable?: boolean;
  tagName?: string;
  getAttribute?: (name: string) => string | null;
}

/** A control the arrow keys already mean something in. */
const isEditable = (target: unknown): boolean => {
  const el = (target ?? {}) as ElementLike;
  if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName ?? '')) return true;
  return el.getAttribute?.('role') === 'slider';
};

/** What a key press on the frame, or inside it, does; nothing for a key that is not the carousel's. */
export const carouselKeyAction = (
  event: CarouselKeyEvent,
  actions: CarouselKeyActions,
): (() => void) | undefined => {
  if (event.defaultPrevented || isEditable(event.target)) return undefined;

  const step = actions.enabled ? ARROW_STEPS[event.key] : undefined;
  if (step) return actions[step];
  const onFrame = event.target === event.currentTarget;
  return onFrame && ACTIVATE_KEYS.has(event.key) ? actions.onActivate : undefined;
};
