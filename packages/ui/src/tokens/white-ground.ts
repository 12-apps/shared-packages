import { BLACK } from './absolutes';
import { alpha, isReadable, mix } from './color';

/** How far a role's colour of the night goes toward black, 0 to 1, to read on a ground that is still white. */
const NIGHT_SHARE = 0.35;
/** The strength of the day's body ink, whatever the scheme. */
const BODY_STRENGTH = 0.87;

/** What the ink on white reads of a theme: its scheme, and the black a host names, which only the web's theme has. */
interface WhiteGroundPalette {
  mode: 'light' | 'dark';
  common?: { black?: string };
  hostBlack?: string;
}

/** The day's body ink: the host's black, or plain black with none or with one that cannot be read (a CSS variable). */
const bodyOnWhite = (black: string = BLACK): string => alpha(isReadable(black) ? black : BLACK, BODY_STRENGTH);

/**
 * A word or an edge on a ground that is white by day and by night (`Box`'s `bg="white"`): a role's `main` as the theme
 * types it by day, and by night the same colour mixed toward black, since a night's tones are light; with no role, the
 * day's body ink in both. Named for its ground, so it is not held at the theme's contrast.
 */
export const onWhiteGround = ({ mode, common, hostBlack }: WhiteGroundPalette, main?: string): string => {
  if (main === undefined) return bodyOnWhite(hostBlack ?? common?.black);
  return mode === 'dark' ? mix(main, BLACK, NIGHT_SHARE) : main;
};
