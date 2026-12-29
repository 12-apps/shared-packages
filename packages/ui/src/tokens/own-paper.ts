import { backOnPage, type SurfaceKeys, type Surfaced } from './page-around';

type PaperTheme = Surfaced & SurfaceKeys & { pageTheme?: Surfaced; palette: { background: { paper: string }; text: { primary: string } } };

/**
 * The `color` a web part states beside a ground of its own: the page's text ink. A filled `Box` writes the ink of its fill
 * as CSS `color`, which a word with no ink of its own inherits through any paper that states none (FUT-8028).
 */
export const paperInk = (theme: PaperTheme): { color: string } => ({ color: backOnPage(theme).palette.text.primary });

/** The opaque `ground` a web part paints under its words, its paper unless told, with the ink they inherit there ({@link paperInk}). */
export const ownPaper = (theme: PaperTheme, ground = theme.palette.background.paper): { backgroundColor: string; color: string } => ({
  backgroundColor: ground,
  ...paperInk(theme),
});
