import * as React from 'react';

import { useInkOf } from './bar-ink';
import { Menubar } from '../Menubar';
import type { MenubarProps } from '../Menubar.types';

const BarInk = React.createContext<string | undefined>(undefined);

/** The ink for what stands on the `InkedBar` around it. */
export const useBarInk = (): string | undefined => React.useContext(BarInk);

/** The `Menubar` of a story: its logo and end content follow the bar's own `variant` and `color`, whatever the controls say. */
export const InkedBar = (props: MenubarProps): React.JSX.Element => (
  <BarInk.Provider value={useInkOf(props)}>
    <Menubar {...props} />
  </BarInk.Provider>
);
