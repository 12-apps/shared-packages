import { ThemeContext } from '@emotion/react';
import DefaultPropsProvider from '@mui/material/DefaultPropsProvider/index.js';
import { ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { uiThemeFromMui } from './mui-bridge';
import { RoleFillProvider, useRoleFill } from './role-fill-context';
import type {} from '../tokens/contrast';
import { pageAround } from '../tokens/page-around';
import { onGrounds } from '../tokens/palette-role';
import { roleFill } from '../tokens/role-fill';
import { surfaceTheme } from '../tokens/surface-theme';
import type { UiPalette } from '../tokens/theme';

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
 * `fill` is the role a Box paints there instead, null while it paints none; only {@link useRoleFill} reads it.
 */
export function OnPageTheme({ paper = true, fill, children }: { paper?: boolean; fill?: string | null; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  const around = useRoleFill(theme);
  const page = pageAround(theme);
  const filled = React.useMemo(() => {
    if (paper) return null;
    // The palette a Box paints from: the web theme has no `neutral` of its own.
    return fill ? roleFill(theme, uiThemeFromMui(theme).palette[fill as keyof UiPalette], around) : around;
  }, [paper, fill, theme, around]);
  const inside = fill === undefined ? <>{children}</> : <PapersOff filled={!!fill}>{children}</PapersOff>;
  return <RoleFillProvider value={filled}>{page ? <ReplaceTheme theme={paper ? page : theme}>{children}</ReplaceTheme> : inside}</RoleFillProvider>;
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

type Components = React.ComponentProps<typeof DefaultPropsProvider>['value'];

/** The defaults of `components`, with {@link PagePaper} as the root of every MUI `Paper`. */
const withPagePaper = (components: Theme['components']): Theme['components'] => ({
  ...components,
  MuiPaper: { ...components?.MuiPaper, defaultProps: { ...components?.MuiPaper?.defaultProps, component: PagePaper } },
});

/** Every MUI `Paper` in a Box a role fills lies off that fill. The theme itself stays as it is, and so does the tree when the fill goes. */
function PapersOff({ filled, children }: { filled: boolean; children: React.ReactNode }): React.JSX.Element {
  const { components } = useTheme();
  const value = React.useMemo(() => (filled ? withPagePaper(components) : components) ?? {}, [filled, components]);
  return <DefaultPropsProvider value={value as Components}>{children}</DefaultPropsProvider>;
}

/** `page` with `grounds` behind what is drawn. Only {@link useHeldTheme} calculates on them ({@link surfaceTheme}). */
export const themeOnGrounds = (page: Theme, grounds: readonly string[], typedOn: readonly string[] = grounds): Theme => ({
  ...surfaceTheme(page, grounds, typedOn),
  components: withPagePaper(page.components),
});
