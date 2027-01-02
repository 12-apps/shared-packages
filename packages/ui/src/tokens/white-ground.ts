import { BLACK } from './absolutes';
import { mix } from './color';

/** How far a role's colour of the night goes toward black, 0 to 1, to read on a ground that is still white. */
const NIGHT_SHARE = 0.35;
/** The body ink of the day, whatever the scheme. */
const BODY_ON_WHITE = 'rgba(0, 0, 0, 0.87)';

/**
 * A word or an edge on a ground that is white by day and by night (`Box`'s `bg="white"`): a role's `main` as the theme
 * types it by day, and by night the same colour mixed toward black, since a night's tones are light; with no role, the
 * day's body ink in both. Named for its ground, so it is not held at the theme's contrast.
 */
export const onWhiteGround = (mode: 'light' | 'dark', main?: string): string => {
  if (main === undefined) return BODY_ON_WHITE;
  return mode === 'dark' ? mix(main, BLACK, NIGHT_SHARE) : main;
};
