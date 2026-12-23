import { ThemeContext } from '@emotion/react';
import { ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import type {} from '../tokens/contrast';
import { pageAround } from '../tokens/page-around';
import { surfaceTheme } from '../tokens/surface-theme';
import { onGrounds } from '../tokens/palette-role';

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

/**
 * What leaves a filled surface, or lies on a paper of its own inside it, is drawn on the page again:
 * a dialog, a menu, a toast, a plain Card. Outside such a surface it renders its children alone.
 * `paper={false}` leaves them on the surface, in the same tree, so what turns its paper on keeps its state.
 */
export function OnPageTheme({ paper = true, children }: { paper?: boolean; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  const page = pageAround(theme);
  return page ? <ReplaceTheme theme={paper ? page : theme}>{children}</ReplaceTheme> : <>{children}</>;
}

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

/** `page` with `grounds` behind what is drawn. Only {@link useHeldTheme} calculates on them ({@link surfaceTheme}). */
export const themeOnGrounds = (page: Theme, grounds: readonly string[], typedOn: readonly string[] = grounds): Theme => ({
  ...surfaceTheme(page, grounds, typedOn),
  components: {
    ...page.components,
    MuiPaper: { ...page.components?.MuiPaper, defaultProps: { ...page.components?.MuiPaper?.defaultProps, component: PagePaper } },
  },
});
