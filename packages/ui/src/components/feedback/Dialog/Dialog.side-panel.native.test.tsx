import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog } from './Dialog.native';
import { dialogKeyboardLift, dialogLook, dialogSheetGrip } from './Dialog.look.native';
import { DIALOG_SHEET, DIALOG_SIDE_PANEL_FROM_PX } from './Dialog.metrics';
import { DialogContent } from './DialogParts.native';
import { createUiTheme } from '../../../tokens/theme';

/**
 * `variant="side-panel"` ON NATIVE: THE SHAPE BY WINDOW WIDTH (FUT-6980).
 *
 * The native renderer reads `useWindowDimensions()` where the web reads its
 * media query: the right-hand `drawer` panel from 900px, the edge-to-edge
 * bottom sheet with a grip below it. react-native-web takes the window from
 * `documentElement.clientWidth`, which jsdom leaves at 0, so each case sets it
 * and fires the `resize` react-native-web listens for.
 */
function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => {
  setWindowWidth(0);
  vi.restoreAllMocks();
});

function panel(onClose: () => void = () => undefined): React.JSX.Element {
  return (
    <Dialog open variant="side-panel" size="xs" title="Entregador" closeLabel="Fechar painel" onClose={onClose} dataTestId="panel">
      <DialogContent>corpo</DialogContent>
    </Dialog>
  );
}

describe('Dialog variant="side-panel" (native), by window width', () => {
  it('is the right-hand panel from 900px: 400 wide, full height, square, no grip', () => {
    setWindowWidth(1280);
    render(panel());
    const paper = screen.getByTestId('panel');
    const style = getComputedStyle(paper);
    expect(style.width).toBe('400px');
    expect(style.height).toBe('100%');
    expect(screen.queryAllByTestId('panel-grip')).toHaveLength(0);
  });

  it('turns at exactly 900px: 899 is the sheet, 900 the panel', () => {
    setWindowWidth(DIALOG_SIDE_PANEL_FROM_PX - 1);
    const { unmount } = render(panel());
    expect(screen.getAllByTestId('panel-grip')).toHaveLength(1);
    unmount();

    setWindowWidth(DIALOG_SIDE_PANEL_FROM_PX);
    render(panel());
    expect(screen.queryAllByTestId('panel-grip')).toHaveLength(0);
  });

  it('is an edge-to-edge bottom sheet below 900px: full width, rounded top only, a grip first', () => {
    setWindowWidth(390);
    render(panel());
    const paper = screen.getByTestId('panel');
    const style = getComputedStyle(paper);
    expect(style.width).toBe('100%');
    expect(style.borderTopLeftRadius).toBe('16px');
    expect(style.borderTopRightRadius).toBe('16px');
    expect(style.borderBottomLeftRadius).toBe('0px');
    expect(style.borderBottomRightRadius).toBe('0px');
    const grip = screen.getByTestId('panel-grip');
    expect(paper.firstElementChild).toBe(grip);
  });

  it.each([1280, 390])('is a dialog whose header closes it with the caller\'s label at %ipx', (width) => {
    setWindowWidth(width);
    const onClose = vi.fn();
    render(panel(onClose));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar painel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the side-panel sheet look (native)', () => {
  const sheetLook = (): ReturnType<typeof dialogLook> => dialogLook(createUiTheme(), {
    variant: 'sheet',
    size: 'xs',
    borderRadius: 'lg',
    glass: false,
    glow: false,
    pulse: false,
  });

  it('sits at the bottom of the overlay, edge to edge, with the top gap above it', () => {
    const theme = createUiTheme();
    const sheet = sheetLook();
    expect(sheet.overlay).toMatchObject({
      flex: 1,
      justifyContent: 'flex-end',
      paddingTop: theme.spacing(DIALOG_SHEET.topGapUnits),
    });
    expect(sheet.overlay.padding).toBeUndefined();
    expect(sheet.paper).toMatchObject({
      width: '100%',
      maxWidth: undefined,
      maxHeight: '100%',
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
    });
  });

  it('lifts by exactly the keyboard overlap, with no margin of its own', () => {
    const theme = createUiTheme();
    expect(dialogKeyboardLift(theme, 'sheet', 300)).toEqual({ paddingBottom: 300 });
  });

  it('draws the grip in the kitchen sheet grip\'s units, in the divider colour', () => {
    const theme = createUiTheme();
    expect(dialogSheetGrip(theme)).toMatchObject({
      width: theme.spacing(5),
      height: theme.spacing(0.5),
      backgroundColor: theme.palette.divider,
      alignSelf: 'center',
    });
  });
});
