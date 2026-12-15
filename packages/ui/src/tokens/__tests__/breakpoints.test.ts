import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { CONTAINER_COMPACT_BELOW, CONTAINER_MAX_WIDTHS } from '../../components/layout/Container/Container.metrics';
import { BREAKPOINTS, isBreakpointDown, isBreakpointUp } from '../breakpoints';
import { createUiTheme } from '../theme';

/** FUT-6991: the breakpoints on `UiTheme`, one table for both renderers. */
describe('UiTheme breakpoints', () => {
  it("are MUI's defaults, the ones the web reads", () => {
    expect(createUiTheme().breakpoints).toEqual(createTheme().breakpoints.values);
    expect(BREAKPOINTS).toEqual({ xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 });
  });

  it("take a host's own values over the defaults", () => {
    expect(createUiTheme({ breakpoints: { sm: 480 } }).breakpoints).toEqual({ ...BREAKPOINTS, sm: 480 });
  });

  it('cross the MUI bridge both ways', () => {
    const host = createTheme({ breakpoints: { values: { xs: 0, sm: 768, md: 1024, lg: 1280, xl: 1600 } } });
    expect(uiThemeFromMui(host).breakpoints).toEqual({ xs: 0, sm: 768, md: 1024, lg: 1280, xl: 1600 });
    const ui = createUiTheme({ breakpoints: { md: 1000 } });
    expect(createTheme(muiThemeOptionsFrom(ui)).breakpoints.values.md).toBe(1000);
  });

  it("are the widths Container's native build already drew with", () => {
    expect(CONTAINER_MAX_WIDTHS).toMatchObject({ sm: 600, md: 900, lg: 1200, xl: 1536 });
    expect(CONTAINER_COMPACT_BELOW).toBe(600);
  });

  it('read down as strictly narrower and up as at least as wide', () => {
    expect(isBreakpointDown(599, 600)).toBe(true);
    expect(isBreakpointDown(600, 600)).toBe(false);
    expect(isBreakpointUp(900, 900)).toBe(true);
    expect(isBreakpointUp(899, 900)).toBe(false);
  });
});
