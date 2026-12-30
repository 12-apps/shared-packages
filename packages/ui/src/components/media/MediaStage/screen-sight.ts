import type { ScreenSight } from './stall-clock';

/** The web's answer: the page's own visibility. */
export const pageSight: ScreenSight = {
  hidden: () => document.visibilityState === 'hidden',
  watch: (onChange) => {
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  },
};
