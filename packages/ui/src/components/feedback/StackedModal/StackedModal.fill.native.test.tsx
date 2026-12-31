import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

import { stackedPanelWidthPx } from './StackedModal.metrics';
import { ModalStackProvider, StackedModal } from './StackedModal.native';
import type { StackedModalProps } from './StackedModal.types';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const panel = (props: Partial<StackedModalProps> = {}): React.JSX.Element => (
  <ModalStackProvider>
    <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Order 12" modalId="p" dataTestId="p" {...props}>
      Two items
    </StackedModal>
  </ModalStackProvider>
);
const css = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** react-native-web reads the window from `documentElement`, which jsdom leaves at 0. */
function setWindow(width: number, height: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => setWindow(0, 0));

const FULL = { fullFrom: { widthPx: 900, heightPx: 480 } };

describe('StackedModal fillTitle (native)', () => {
  it('lets the title and what holds it grow', () => {
    render(panel({ fillTitle: true }));
    expect(css('p-title').flexGrow).toBe('1');
    expect(getComputedStyle(screen.getByTestId('p-title').parentElement as Element).flexGrow).toBe('1');
  });

  it('holds a node in a box, still the one heading', () => {
    render(panel({ fillTitle: true, navigationTitle: <View testID="row" /> }));
    expect(css('p-title')).toMatchObject({ display: 'flex', flexGrow: '1' });
    expect(screen.getByRole('heading', { level: 2 })).toContainElement(screen.getByTestId('row'));
  });

  it('inks the words of a node with the theme, as it does a plain title', () => {
    render(
      <UiProvider theme={createUiTheme({ mode: 'dark' })}>
        {panel({ fillTitle: true, navigationTitle: <>Order {12}</> })}
      </UiProvider>,
    );
    const ink = getComputedStyle(screen.getByText(/Order/)).color;
    expect(ink).toBe('rgb(255, 255, 255)');
  });

  it('leaves the title as wide as its words otherwise', () => {
    render(panel());
    expect(css('p-title').flexGrow).not.toBe('1');
  });
});

describe('StackedModal panelWidth.fullFrom (native)', () => {
  it.each([
    { name: 'a tablet', width: 1024, height: 768, px: 1024 },
    { name: 'the very threshold', width: 900, height: 480, px: 900 },
    { name: 'a phone held sideways', width: 932, height: 430, px: 932 * 0.8 },
    { name: 'a narrow window', width: 899, height: 900, px: 899 * 0.8 },
  ])('$name', ({ width, height, px }) => {
    expect(stackedPanelWidthPx(width, { role: 'primary', panelWidth: FULL, windowHeight: height })).toBeCloseTo(px);
  });

  it('goes with an exact width too', () => {
    const exact = { share: '72vw', maxPx: 600, ...FULL };
    expect(stackedPanelWidthPx(1280, { role: 'primary', panelWidth: exact, windowHeight: 800 })).toBe(1280);
    expect(stackedPanelWidthPx(1280, { role: 'primary', panelWidth: exact, windowHeight: 400 })).toBe(600);
  });

  it("reads the window's own height", () => {
    setWindow(1000, 700);
    render(panel({ panelWidth: FULL }));
    expect(css('p').width).toBe('1000px');
    setWindow(1000, 400);
    expect(css('p').width).toBe('800px');
  });
});
