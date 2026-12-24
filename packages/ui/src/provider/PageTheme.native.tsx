import * as React from 'react';
import { Modal, type ModalProps } from 'react-native';

import { UiThemeContext } from './ui-theme-context';
import { useUiTheme } from './use-ui-theme.native';
import { pageAgain, pageAround } from '../tokens/page-around';
import { type Ground, groundTheme, surfaceTheme } from '../tokens/surface-theme';
import { onGrounds } from '../tokens/palette-role';
import type { UiTheme } from '../tokens/theme';

/** The theme of the page: the one a filled surface (a gradient Card) stands on, else the theme itself. */
export const usePageTheme = (): UiTheme => {
  const theme = useUiTheme();
  return pageAround(theme) ?? theme;
};

/**
 * What leaves a filled surface, or lies on a paper of its own inside it, is drawn on the page again; not with `paper={false}`.
 * `fill` is the colour a part paints under its content itself, opaque or not: what it holds is drawn on that colour as it
 * shows ({@link groundTheme}). Null while the part paints none.
 */
export function OnPageTheme({ paper = true, fill, children }: { paper?: boolean; fill?: string | Ground | null; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const page = pageAround(theme);
  const painted = fill ? JSON.stringify(typeof fill === 'string' ? { fills: [fill] } : fill) : undefined;
  const inside = React.useMemo(() => {
    if (paper) return pageAgain(theme) ?? theme;
    return painted === undefined ? theme : groundTheme(theme, JSON.parse(painted) as Ground);
  }, [paper, painted, theme]);
  return page || fill !== undefined ? <UiThemeContext.Provider value={inside}>{children}</UiThemeContext.Provider> : <>{children}</>;
}

/** React Native's `Modal`, whose content stands on the page and not on the Card it was written in. */
export function PageModal({ children, ...props }: ModalProps): React.JSX.Element {
  return (
    <Modal {...props}>
      <OnPageTheme>{children}</OnPageTheme>
    </Modal>
  );
}

/** The theme of what stands straight on a filled surface (a Button, a Chip, a Text): its colours calculated on the surface's grounds. */
export const useHeldTheme = (): UiTheme => onGrounds(useUiTheme());

/** `page` with `grounds` behind what is drawn. Only {@link useHeldTheme} calculates on them ({@link surfaceTheme}). */
export const themeOnGrounds = (page: UiTheme, grounds: readonly string[], typedOn?: readonly string[]): UiTheme => surfaceTheme(page, grounds, typedOn);
