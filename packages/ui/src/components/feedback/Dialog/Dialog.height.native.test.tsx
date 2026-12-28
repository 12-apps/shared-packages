import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

import { DIALOG_SIDE_PANEL_FROM_PX } from './Dialog.metrics';
import type { DialogProps } from './Dialog.types.native';
import { Dialog, DialogActions, DialogContent } from './index.native';
import { UsableModal } from '../UsableModal/index.native';

/**
 * WHICH DIALOGS ARE AS TALL AS THEIR CONTENT.
 *
 * React Native can hand a growing body the whole of its paper's `maxHeight`, which
 * neither jsdom nor a browser does, so what is asserted is the style that decides
 * it: a body grows only in a paper that has a height to fill.
 */
function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => setWindowWidth(0));

const WIDE = DIALOG_SIDE_PANEL_FROM_PX;
const PHONE = 390;

const HUGS: Array<[string, number, Partial<DialogProps>]> = [
  ['default', PHONE, {}],
  ['glass', PHONE, { variant: 'glass' }],
  ['bottom-sheet on a phone', PHONE, { variant: 'bottom-sheet' }],
  ['bottom-sheet on a wide window', WIDE, { variant: 'bottom-sheet' }],
  ['side-panel on a phone', PHONE, { variant: 'side-panel' }],
  ['default with a maxHeight', PHONE, { style: { maxHeight: 300 } }],
  ['fullscreen whose caller takes the height away', PHONE, { variant: 'fullscreen', style: { height: 'auto' } }],
];
const FILLS: Array<[string, number, Partial<DialogProps>]> = [
  ['fullscreen', PHONE, { variant: 'fullscreen' }],
  ['drawer', PHONE, { variant: 'drawer' }],
  ['side-panel on a wide window', WIDE, { variant: 'side-panel' }],
  ['default with a height', PHONE, { style: { height: 480 } }],
  ['default with a height in a list of styles', PHONE, { style: [{ padding: 0 }, { height: '80%' }] }],
  ['default with a minHeight', PHONE, { style: { minHeight: 480 } }],
  ['default with flex', PHONE, { style: { flex: 1 } }],
];

function bodies(width: number, props: Partial<DialogProps>): { slot: HTMLElement; raw: HTMLElement } {
  setWindowWidth(width);
  render(
    <>
      <Dialog open {...props}>
        <DialogContent testID="slot">corpo</DialogContent>
        <DialogActions>ações</DialogActions>
      </Dialog>
      <Dialog open {...props} dataTestId="raw"><RNText>corpo</RNText></Dialog>
    </>,
  );
  return { slot: screen.getByTestId('slot'), raw: screen.getByTestId('raw').lastElementChild as HTMLElement };
}

describe('the body of a Dialog (native)', () => {
  it.each(HUGS)('does not grow in one as tall as its content: %s', (_name, width, props) => {
    const { slot, raw } = bodies(width, props);
    for (const body of [slot, raw]) expect(body).toHaveStyle({ flexGrow: '0', flexShrink: '1' });
  });

  it.each(FILLS)('grows in one with a height of its own: %s', (_name, width, props) => {
    const { slot, raw } = bodies(width, props);
    for (const body of [slot, raw]) expect(body).toHaveStyle({ flexGrow: '1', flexShrink: '1' });
  });

  it('answers for its own paper, whatever dialog it is rendered in', () => {
    render(
      <Dialog open>
        <DialogContent testID="outer">
          <Dialog open variant="fullscreen"><DialogContent testID="inner">corpo</DialogContent></Dialog>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('outer')).toHaveStyle({ flexGrow: '0' });
    expect(screen.getByTestId('inner')).toHaveStyle({ flexGrow: '1' });
  });

  it('keeps the style its caller gives the slot, and grows with no dialog around', () => {
    render(
      <>
        <Dialog open><DialogContent testID="asked" style={{ flexGrow: 1 }}>corpo</DialogContent></Dialog>
        <DialogContent testID="alone">corpo</DialogContent>
      </>,
    );
    expect(screen.getByTestId('asked')).toHaveStyle({ flexGrow: '1' });
    expect(screen.getByTestId('alone')).toHaveStyle({ flexGrow: '1' });
  });

  it('does not grow in the UsableModal sheet, which wears the same paper', () => {
    render(<UsableModal backLabel="Voltar" open layout="sheet" onClose={() => undefined} title="Detalhe" dataTestId="u"><RNText>corpo</RNText></UsableModal>);
    expect(screen.getByTestId('u').lastElementChild).toHaveStyle({ flexGrow: '0' });
  });
});
