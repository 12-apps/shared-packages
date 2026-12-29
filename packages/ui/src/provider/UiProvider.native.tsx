import * as React from 'react';

import { UiThemeContext } from './ui-theme-context';
import { isUiTheme, type UiProviderProps } from './UiProvider.types';
import { carryFill } from '../tokens/page-around';
import { createUiTheme } from '../tokens/theme';
import { seenThrough, type InlineLevel } from '../platform/inline-level';

/** The native `UiProvider`: the theme every native component reads. */
export function UiProvider({ theme, children }: UiProviderProps): React.JSX.Element {
  const outer = React.useContext(UiThemeContext);
  const own = React.useMemo(() => (isUiTheme(theme) ? theme : createUiTheme(theme)), [theme]);
  const ui = React.useMemo(() => carryFill(own, outer), [own, outer]);
  return <UiThemeContext.Provider value={ui}>{children}</UiThemeContext.Provider>;
}

UiProvider.displayName = 'UiProvider';
(UiProvider as InlineLevel).inlineLevel = seenThrough;
