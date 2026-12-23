import * as React from 'react';
import { Modal, type ModalProps } from 'react-native';

import { UiThemeContext } from './ui-theme-context';
import { useUiTheme } from './use-ui-theme.native';
import { rolesOnGrounds } from '../tokens/palette-role';
import type { UiTheme } from '../tokens/theme';

/** The theme of the page: the one a filled surface (a gradient Card) stands on, else the theme itself. */
export const usePageTheme = (): UiTheme => {
  const theme = useUiTheme();
  return theme.pageTheme ?? theme;
};

/** What leaves a filled surface, or lies on a paper of its own inside it, is drawn on the page again. */
export function OnPageTheme({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { pageTheme } = useUiTheme();
  return pageTheme ? <UiThemeContext.Provider value={pageTheme}>{children}</UiThemeContext.Provider> : <>{children}</>;
}

/** React Native's `Modal`, whose content stands on the page and not on the Card it was written in. */
export function PageModal({ children, ...props }: ModalProps): React.JSX.Element {
  return (
    <Modal {...props}>
      <OnPageTheme>{children}</OnPageTheme>
    </Modal>
  );
}

/** `page` with `grounds` behind what is drawn. Its roles are calculated on them, so what reads one is right without knowing of the Card. */
export const themeOnGrounds = (page: UiTheme, grounds: readonly string[]): UiTheme => ({
  ...page,
  palette: rolesOnGrounds({ ...page, grounds }),
  grounds,
  pageTheme: page,
});
