import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

import { expectSeenAround, expectSeenOnCard, expectTypedFails, PLACES, TYPED_THEMES } from './typed-marks.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { UiTheme } from '../../../tokens/theme';
import { breathingHalo } from '../../../box-extras/index.native';
import { Box } from '../Box/Box.native';
import { Card } from '../Card/Card.native';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const around = (): Element => screen.getByTestId('around');
const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** Draws `element` in each place and reads it there. */
const inEachPlace = (theme: UiTheme, element: React.ReactElement, read: (filled: boolean) => void): void => {
  for (const { fill, filled } of PLACES) {
    render(<UiProvider theme={theme}><Box {...fill} testID="around">{element}</Box></UiProvider>);
    read(filled);
    cleanup();
  }
};

describe.each(TYPED_THEMES)('a role the host stated whole, %s', (_name, theme) => {
  it('is no mark as typed', () => expectTypedFails(theme));

  it('shows the edge of a Card with an accent, and of one that is pressed', () => {
    inEachPlace(theme, <Card accent="success" testID="part">Delivery</Card>, () => expectSeenOnCard(theme, styleOf('part').borderLeftColor));
    inEachPlace(theme, <Card accent="success" dashed testID="part">Delivery</Card>, () => expectSeenOnCard(theme, styleOf('part-accent-edge').backgroundColor));
    inEachPlace(theme, <Card variant="outlined" interactive testID="part">Delivery</Card>, () => {
      fireEvent.mouseDown(screen.getByTestId('part'), { button: 0, buttons: 1 });
      act(() => void vi.advanceTimersByTime(500));
      expectSeenOnCard(theme, styleOf('part').borderTopColor);
    });
  });

  it('shows the halo and the pulse of a Card around it, and its spinner on it', () => {
    inEachPlace(theme, <Card halo={breathingHalo('warning')} testID="part">Delivery</Card>, (filled) => expectSeenAround(theme, styleOf('part').borderTopColor, around(), filled));
    inEachPlace(theme, <Card pulse testID="part">Delivery</Card>, (filled) => expectSeenAround(theme, styleOf('part-pulse').borderTopColor, around(), filled));
    inEachPlace(theme, <Card loading testID="part">Delivery</Card>, () => {
      const arc = screen.getByTestId('part-loading').querySelector('circle:last-of-type');
      expectSeenOnCard(theme, (arc as SVGElement).style.stroke);
    });
  });
});
