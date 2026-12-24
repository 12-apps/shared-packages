import { ThemeContext } from '@emotion/react';
import { ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { alertOnPage } from './alert-on-page';
import type {} from '../tokens/contrast';
import { pageAround, unwashed } from '../tokens/page-around';
import { onGrounds } from '../tokens/palette-role';
import { type Ground, groundTheme, surfaceTheme, washedTheme } from '../tokens/surface-theme';

/** Whether a theme is mounted above: emotion's context holds an empty object without one. */
function useHasOuterTheme(): boolean {
  const outer = React.useContext(ThemeContext);
  return Object.keys(outer).length > 0;
}

/**
 * `theme` for a subtree, in place of the one around it. MUI spreads a nested object theme over the
 * outer one, so a key only the outer theme has would reach the subtree; a function stops that. With
 * no theme above there is nothing to leak, and MUI refuses a function there.
 */
export function ReplaceTheme({ theme, children }: { theme: Theme; children: React.ReactNode }): React.JSX.Element {
  const hasOuter = useHasOuterTheme();
  const replace = React.useCallback(() => theme, [theme]);
  return <ThemeProvider theme={hasOuter ? replace : theme}>{children}</ThemeProvider>;
}

/** The theme of the page: the one a filled surface (a gradient Card) stands on, else the theme itself. */
export const usePageTheme = (): Theme => {
  const theme = useTheme();
  return pageAround(theme) ?? theme;
};

/** {@link groundTheme}, with the paper of every MUI part inside a page again. */
export const themeOnFill = (theme: Theme, ground: Ground): Theme => withPagePapers(pageAround(theme) ?? theme, groundTheme(theme, ground));

/**
 * What leaves a filled surface, or lies on a paper of its own inside it, is drawn on the page again:
 * a dialog, a menu, a toast, a plain Card. Outside such a surface it renders its children alone.
 * `paper={false}` leaves them on the surface, in the same tree, so what turns its paper on keeps its state.
 *
 * `fill` is the colour a part paints under its content itself, opaque or not: what it holds is drawn on
 * that colour as it shows ({@link groundTheme}). Null while the part paints none, so a ground that comes
 * and goes leaves the tree, and what it holds, as it is.
 * `wash` is a see-through colour laid on the page itself: the page's palette stays, and a quiet part is held on it.
 */
export function OnPageTheme({ paper = true, fill, wash, children }: { paper?: boolean; fill?: string | Ground | null; wash?: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  const page = pageAround(theme);
  const painted = fill ? JSON.stringify(typeof fill === 'string' ? { fills: [fill] } : fill) : undefined;
  // A wash that comes and goes leaves the papers inside it in the same tree, so "none" is written down too.
  const bare = fill === null && !page;
  const inside = React.useMemo(() => {
    if (paper) return unwashed(page ?? theme);
    if (painted === undefined) return wash === undefined && !bare ? theme : washedTheme(theme, wash);
    return themeOnFill(theme, JSON.parse(painted) as Ground);
  }, [paper, painted, wash, bare, page, theme]);
  return page || fill !== undefined || theme.washedOn ? <ReplaceTheme theme={inside}>{children}</ReplaceTheme> : <>{children}</>;
}

/** A tooltip's `title` drawn on the page, whose bubble leaves the surface; a plain string names the trigger and so stays a string. */
export const titleOnPage = (title: React.ReactNode): React.ReactNode => (typeof title === 'object' && title !== null ? <OnPageTheme>{title}</OnPageTheme> : title);

/** The theme of what stands straight on a filled surface (a Button, a Chip, a Text): its colours calculated on the surface's grounds. */
export const useHeldTheme = (): Theme => onGrounds(useTheme());

/** {@link useHeldTheme} for the root of a styled MUI part, and not for its children: nothing where the page is the ground. */
export const useHeldRoot = (): { theme?: Theme } => {
  const theme = useTheme();
  const held = onGrounds(theme);
  return held === theme ? {} : { theme: held };
};

/**
 * {@link useHeldRoot} for a part of ours that takes no `ref`: its styles read the held theme themselves. React freezes
 * the props of such an element while developing, and MUI writes to them when a `theme` is among them.
 */
export const onHeld = <P extends { theme: Theme }, R>(styles: (props: P) => R) => (props: P): R => styles({ ...props, theme: onGrounds(props.theme) });

/** The root of every MUI `Paper` inside a filled surface. */
const PagePaper = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(function PagePaper(props, ref) {
  const Root = (usePageTheme().components?.MuiPaper?.defaultProps?.component ?? 'div') as React.ElementType;
  return (
    <OnPageTheme>
      <Root ref={ref} {...props} />
    </OnPageTheme>
  );
});

/**
 * `surface` on `page`, with {@link PagePaper} as the root of every MUI `Paper` and every `Alert` drawn on the page. The
 * Paper's own root is styled before its component runs, so the page's ink on it is written here.
 */
const withPagePapers = (page: Theme, surface: Theme): Theme => {
  const { components } = page;
  const own = components?.MuiPaper;
  const MuiPaper = {
    ...own,
    defaultProps: { ...own?.defaultProps, component: PagePaper },
    styleOverrides: { ...own?.styleOverrides, root: [{ color: page.palette.text.primary }, own?.styleOverrides?.root] },
  };
  return { ...surface, components: { ...components, MuiPaper, MuiAlert: alertOnPage(page, surface) } };
};

/** `page` with `grounds` behind what is drawn. Only {@link useHeldTheme} calculates on them ({@link surfaceTheme}). */
export const themeOnGrounds = (page: Theme, grounds: readonly string[], typedOn: readonly string[] = grounds): Theme =>
  withPagePapers(page, surfaceTheme(page, grounds, typedOn));
