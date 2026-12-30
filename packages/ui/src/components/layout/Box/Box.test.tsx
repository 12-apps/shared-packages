import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box, layoutToSx } from './Box';
import { alpha } from '../../../tokens/color';

/**
 * THE WEB HALF OF THE ALIGNMENT GUARANTEE.
 *
 * `resolveBoxLayout` hands back px numbers; the native `Box` puts them in a
 * `style` and is done. `sx` would read the same numbers as spacing units and
 * radius multiples, so the web `Box` must write them as px strings first —
 * these tests read what emotion actually painted.
 */
/** The declarations emotion wrote for the element's own classes under `:focus` (jsdom does not cascade `outline`). */
function focusRules(element: HTMLElement): string {
  const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return Array.from(element.classList)
    .flatMap((name) => css.match(new RegExp(`\\.${name}:focus\\{[^}]*\\}`, 'gu')) ?? [])
    .join('');
}

describe('Box (web)', () => {
  it('writes the resolved numbers as lengths, not as sx units', () => {
    expect(layoutToSx({ paddingTop: 16, gap: 8, borderRadius: 8, width: 1, flex: 1, display: 'flex' }, createTheme())).toEqual({
      paddingTop: '16px',
      gap: '8px',
      borderRadius: '8px',
      width: '0.0625rem',
      flex: 1,
      display: 'flex',
    });
  });

  it('paints p={2} as 16px on every side, like the native Box', () => {
    render(<Box p={2} px={3} mt={1} dataTestId="scale" />);
    expect(screen.getByTestId('scale')).toHaveStyle({
      paddingTop: '16px',
      paddingBottom: '16px',
      paddingLeft: '24px',
      paddingRight: '24px',
      marginTop: '8px',
    });
  });

  it('becomes a flex container with the gap in px', () => {
    render(<Box direction="row" gap={1} align="center" justify="between" dataTestId="flex" />);
    expect(screen.getByTestId('flex')).toHaveStyle({
      display: 'flex',
      flexDirection: 'row',
      gap: '8px',
      alignItems: 'center',
      justifyContent: 'space-between',
    });
  });

  it.each([
    ['start', 'flex-start'],
    ['center', 'center'],
    ['end', 'flex-end'],
    ['between', 'space-between'],
    ['around', 'space-around'],
    ['evenly', 'space-evenly'],
  ] as const)('justify="%s" is %s', (justify, drawn) => {
    render(<Box justify={justify} dataTestId="flex" />);
    expect(getComputedStyle(screen.getByTestId('flex')).justifyContent).toBe(drawn);
  });

  it('draws the top edge alone for bordered="top"', () => {
    render(<Box bordered="top" dataTestId="row" />);
    expect(screen.getByTestId('row')).toHaveStyle({
      borderTopWidth: '1px',
      borderRightWidth: '0px',
      borderBottomWidth: '0px',
      borderLeftWidth: '0px',
      borderStyle: 'solid',
      borderColor: createTheme().palette.divider,
    });
  });

  it('draws the bottom edge alone for bordered="bottom"', () => {
    render(<Box bordered="bottom" dataTestId="row" />);
    expect(screen.getByTestId('row')).toHaveStyle({
      borderTopWidth: '0px',
      borderRightWidth: '0px',
      borderBottomWidth: '1px',
      borderLeftWidth: '0px',
      borderStyle: 'solid',
    });
  });

  it('paints a tint as the role at its alpha, see-through', () => {
    render(<Box tint={{ color: 'warning', alpha: 0.18 }} dataTestId="pill" />);
    expect(screen.getByTestId('pill')).toHaveStyle({ backgroundColor: alpha(createTheme().palette.warning.main, 0.18) });
  });

  it('paints a surface, a radius and a divider border from the MUI theme', () => {
    render(<Box bg="primary" radius="lg" bordered dataTestId="surface" />);
    const theme = createTheme();
    expect(screen.getByTestId('surface')).toHaveStyle({
      backgroundColor: theme.palette.primary.main,
      borderRadius: '8px',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
    });
  });

  it('paints raised and sunken from the host theme\'s named surfaces', () => {
    const host = createTheme({ uiSurfaces: { raised: '#fafbf9', sunken: '#d7ddd5' } });
    render(
      <ThemeProvider theme={host}>
        <Box bg="raised" dataTestId="raised" />
        <Box bg="sunken" dataTestId="sunken" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('raised')).toHaveStyle({ backgroundColor: '#fafbf9' });
    expect(screen.getByTestId('sunken')).toHaveStyle({ backgroundColor: '#d7ddd5' });
  });

  it('lets a tint win over a named surface, as over any bg', () => {
    const host = createTheme({ uiSurfaces: { raised: '#fafbf9' } });
    render(
      <ThemeProvider theme={host}>
        <Box bg="raised" tint={{ color: 'primary', alpha: 0.12 }} dataTestId="washed" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('washed')).not.toHaveStyle({ backgroundColor: '#fafbf9' });
  });

  it('paints raised as paper and sunken as the page when the host names no surfaces', () => {
    const plain = createTheme({ palette: { background: { default: '#eeeeee', paper: '#ffffff' } } });
    render(
      <ThemeProvider theme={plain}>
        <Box bg="raised" dataTestId="raised" />
        <Box bg="sunken" dataTestId="sunken" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('raised')).toHaveStyle({ backgroundColor: '#ffffff' });
    expect(screen.getByTestId('sunken')).toHaveStyle({ backgroundColor: '#eeeeee' });
  });

  it('reads the host theme: spacing unit and radius', () => {
    render(
      <ThemeProvider theme={createTheme({ spacing: 4, shape: { borderRadius: 12 } })}>
        <Box p={2} radius="md" dataTestId="host" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('host')).toHaveStyle({ paddingTop: '8px', borderRadius: '12px' });
  });

  it('draws a px corner between the scale\'s steps as px, whatever the host radius', () => {
    render(
      <ThemeProvider theme={createTheme({ shape: { borderRadius: 4 } })}>
        <Box radius={12} dataTestId="px" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('px')).toHaveStyle({ borderRadius: '12px' });
  });

  it('writes the flex-item longhands and the floor, basis and floor in rem like width', () => {
    expect(layoutToSx({ flexGrow: 0, flexShrink: 1, flexBasis: 250, minHeight: 152 }, createTheme())).toEqual({
      flexGrow: 0,
      flexShrink: 1,
      flexBasis: '15.625rem',
      minHeight: '9.5rem',
    });
    render(<Box grow={1} shrink={0} basis="auto" minHeight={0} dataTestId="item" />);
    expect(screen.getByTestId('item')).toHaveStyle({ flexGrow: '1', flexShrink: '0', flexBasis: 'auto', minHeight: '0rem' });
  });

  it('writes the per-axis gaps in px, the width floor in rem, and the grid area', () => {
    expect(layoutToSx({ rowGap: 6, columnGap: 12, minWidth: 64, gridArea: 'code' }, createTheme())).toEqual({
      rowGap: '6px',
      columnGap: '12px',
      minWidth: '4rem',
      gridArea: 'code',
    });
    render(<Box area="code" minWidth={0} dataTestId="cell" />);
    expect(screen.getByTestId('cell')).toHaveStyle({ gridArea: 'code', minWidth: '0rem' });
  });

  it('scrolls itself, vertically, only when asked', () => {
    render(
      <>
        <Box scroll dataTestId="scroll" />
        <Box dataTestId="still" />
      </>,
    );
    expect(screen.getByTestId('scroll')).toHaveStyle({ overflowY: 'auto' });
    expect(screen.getByTestId('still')).not.toHaveStyle({ overflowY: 'auto' });
    expect(screen.getByTestId('scroll')).not.toHaveAttribute('scroll');
  });

  it('lets the caller sx win over the resolved layout', () => {
    render(<Box p={2} sx={{ paddingTop: '1px' }} dataTestId="sx" />);
    expect(screen.getByTestId('sx')).toHaveStyle({ paddingTop: '1px', paddingLeft: '16px' });
  });

  it('honours every spelling of the test id and leaves none on the DOM', () => {
    render(
      <>
        <Box testID="a" />
        <Box dataTestId="b" />
        <Box {...{ 'data-testid': 'c' }} />
      </>,
    );
    for (const id of ['a', 'b', 'c']) {
      const el = screen.getByTestId(id);
      expect(el).not.toHaveAttribute('testID');
      expect(el).not.toHaveAttribute('dataTestId');
    }
  });

  describe('inert', () => {
    it('dims to the disabled opacity, stops selection and marks the box inert and disabled', () => {
      render(
        <Box inert dataTestId="gated">
          <button type="button">Ativar</button>
        </Box>,
      );
      const gated = screen.getByTestId('gated');
      expect(gated).toHaveStyle({ opacity: '0.38', userSelect: 'none' });
      expect(gated).toHaveAttribute('inert');
      expect(gated).toHaveAttribute('aria-disabled', 'true');
    });

    it('reads the host theme\'s disabled opacity', () => {
      const theme = createTheme({ palette: { action: { disabledOpacity: 0.5 } } });
      render(
        <ThemeProvider theme={theme}>
          <Box inert dataTestId="host" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId('host')).toHaveStyle({ opacity: '0.5' });
    });

    it('draws the opacity the box sets over the dim, still inert (FUT-9055)', () => {
      render(<Box inert opacity={0} dataTestId="reserved" />);
      const reserved = screen.getByTestId('reserved');
      expect(reserved).toHaveStyle({ opacity: '0', userSelect: 'none' });
      expect(reserved).toHaveAttribute('inert');
    });

    it('adds nothing when it is off', () => {
      render(<Box inert={false} dataTestId="open" />);
      const open = screen.getByTestId('open');
      expect(open).not.toHaveAttribute('inert');
      expect(open).not.toHaveAttribute('aria-disabled');
      expect(open).not.toHaveStyle({ opacity: '0.38' });
    });
  });
  describe('focusable', () => {
    it('is focusable from code through its ref, no Tab stop, and draws no ring there', () => {
      const ref = React.createRef<HTMLDivElement>();
      render(
        <Box ref={ref} focusable dataTestId="target">
          <span>Não foi possível salvar.</span>
        </Box>,
      );
      const target = screen.getByTestId('target');
      expect(target).toHaveAttribute('tabindex', '-1');
      // The ref is the element, so `ref.current.focus()` is its own; tabindex -1 lets it take it.
      // The real focus is proven in a browser by the `Layout/Box/Tests` "Focus Target" story.
      expect(ref.current).toBe(target);
      expect(focusRules(target)).toContain('outline:none');
    });

    it('adds nothing when it is off', () => {
      render(<Box dataTestId="plain" />);
      expect(screen.getByTestId('plain')).not.toHaveAttribute('tabindex');
      expect(screen.getByTestId('plain')).not.toHaveAttribute('focusable');
    });
  });
  describe('scrollMarginTop', () => {
    it('keeps a box scrolled into view that many spacing units below the scroller edge', () => {
      render(<Box scrollMarginTop={2} dataTestId="reveal" />);
      expect(screen.getByTestId('reveal')).toHaveStyle({ scrollMarginTop: '16px' });
    });

    it('adds nothing when it is unset, and never reaches the DOM as an attribute', () => {
      render(<Box dataTestId="plain" />);
      expect(getComputedStyle(screen.getByTestId('plain')).scrollMarginTop).toBe('');
      render(<Box scrollMarginTop={1} dataTestId="set" />);
      expect(screen.getByTestId('set')).not.toHaveAttribute('scrollmargintop');
    });
  });
});
