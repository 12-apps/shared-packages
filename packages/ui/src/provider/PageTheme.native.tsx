import * as React from 'react';
import { Modal, type ModalProps } from 'react-native';

import { RoleFillProvider, useRoleFill } from './role-fill-context';
import { UiThemeContext } from './ui-theme-context';
import { useUiTheme } from './use-ui-theme.native';
import { pageAround } from '../tokens/page-around';
import { surfaceTheme } from '../tokens/surface-theme';
import { onGrounds } from '../tokens/palette-role';
import { roleFill } from '../tokens/role-fill';
import type { UiPalette, UiTheme } from '../tokens/theme';

/** The theme of the page: the one a filled surface (a gradient Card) stands on, else the theme itself. */
export const usePageTheme = (): UiTheme => {
  const theme = useUiTheme();
  return pageAround(theme) ?? theme;
};

/**
 * What leaves a filled surface, or lies on a paper of its own inside it, is drawn on the page again; not with `paper={false}`.
 * `fill` is the role a Box paints there instead; only {@link useRoleFill} reads it.
 */
export function OnPageTheme({ paper = true, fill, children }: { paper?: boolean; fill?: string | null; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const around = useRoleFill(theme);
  const page = pageAround(theme);
  const filled = React.useMemo(() => {
    if (paper) return null;
    return fill ? roleFill(theme, theme.palette[fill as keyof UiPalette], around) : around;
  }, [paper, fill, theme, around]);
  return (
    <RoleFillProvider value={filled}>
      {page ? <UiThemeContext.Provider value={paper ? page : theme}>{children}</UiThemeContext.Provider> : children}
    </RoleFillProvider>
  );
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
