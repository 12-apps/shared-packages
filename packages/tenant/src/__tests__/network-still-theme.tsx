/**
 * A theme for the network screen's suites under which nothing animates and no
 * modal locks the page's scroll (FUT-9278 follow-up, the cure FUT-4530 found
 * for the discount dialog's suites).
 *
 * jsdom runs MUI's transitions on real timers: every open and every close of a
 * panel, and of the parent picker's menu, waited out its duration before the
 * next query could see the result, and `waitFor` polls through it. Each modal
 * and menu open also measures `<body>` and `<html>` with `getComputedStyle`
 * for the scroll lock, which jsdom answers by matching every emotion rule
 * against the element and its ancestors: on a loaded runner that alone took a
 * case past the 5 s limit. Nothing these suites assert depends on an
 * animation or on the lock: they read what the tree and the panels hold, where
 * focus lands, and what the client was sent. The dialog fades instead of
 * sliding: the same enter and exit callbacks the modal mounts and unmounts its
 * panel on, in no time and with no style lookup.
 */
import Fade from '@mui/material/Fade';
import type { ReactNode } from 'react';

import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';

const STILL_THEME = createTheme({
  transitions: {
    create: () => 'none',
    duration: {
      shortest: 0,
      shorter: 0,
      short: 0,
      standard: 0,
      complex: 0,
      enteringScreen: 0,
      leavingScreen: 0,
    },
  },
  components: {
    MuiModal: { defaultProps: { disableScrollLock: true } },
    MuiPopover: { defaultProps: { disableScrollLock: true } },
    MuiDialog: { defaultProps: { slots: { transition: Fade } } },
  },
});

export function Still({ children }: { readonly children: ReactNode }): ReactNode {
  return <ThemeProvider theme={STILL_THEME}>{children}</ThemeProvider>;
}
