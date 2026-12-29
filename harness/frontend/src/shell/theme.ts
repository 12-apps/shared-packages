import { createTheme } from '@12-apps/ui/mui/styles';
import { createUiTheme } from '@12-apps/ui/tokens';

/** The two brand colours, and each one as a word: MUI's own theme has only the fill. */
const { primary, secondary } = createUiTheme({ palette: { primary: '#6366F1', secondary: '#8B5CF6' } }).palette;

/**
 * The harness renders under the design system's own theme, not MUI's defaults.
 *
 * `@12-apps/ui`'s components are authored against these tokens — the ones its
 * Storybook mounts every story with (`packages/ui/.storybook/preview.tsx`,
 * which is the source of truth this mirrors). Without them, a consumer here
 * sees MUI-blue chrome that exists nowhere a real host would see it, and every
 * screenshot taken from this harness is of a product that does not ship.
 *
 * A host's own theme is its own business: the origin host layers tenant brand
 * overrides on top of these very tokens. The harness takes them unmodified
 * because it is the neutral case — what a package looks like before anyone
 * brands it.
 */
export const harnessTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: primary.main, ink: primary.ink },
    secondary: { main: secondary.main, ink: secondary.ink },
  },
});
