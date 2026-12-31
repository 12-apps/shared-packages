import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { ModalStackProvider, StackedModal, StackedModalContent } from './StackedModal.native';
import type { StackedModalProps } from './StackedModal.types';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const panel = (props: Partial<StackedModalProps> = {}, content: React.ReactNode = 'Two items', spacingUnit = 8) => (
  <UiProvider theme={createUiTheme({ mode: 'light', spacingUnit })}>
    <ModalStackProvider>
      <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Order 12" modalId="p" dataTestId="p" {...props}>
        <StackedModalContent testID="box">{content}</StackedModalContent>
      </StackedModal>
    </ModalStackProvider>
  </UiProvider>
);
const css = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

describe('StackedModal gutter (native)', () => {
  it('leaves the bar and the content where they were for a panel that names none', () => {
    render(panel());
    expect(css('p-header')).toMatchObject({ paddingLeft: '16px', paddingTop: '0px', minHeight: '64px' });
    expect(css('box')).toMatchObject({ paddingLeft: '24px', paddingBottom: '24px' });
    expect(css('box').flexGrow).not.toBe('1');
  });

  it.each([
    { gutter: 0.75, spacingUnit: 8, px: '6px' },
    { gutter: 0, spacingUnit: 8, px: '0px' },
    { gutter: 0.5, spacingUnit: 10, px: '5px' },
  ])('puts the bar and the content on $gutter of $spacingUnit', ({ gutter, spacingUnit, px }) => {
    render(panel({ gutter }, 'Two items', spacingUnit));
    expect(css('p-header')).toMatchObject({ paddingLeft: px, paddingTop: px, minHeight: '0px' });
    expect(css('box')).toMatchObject({ paddingLeft: px, paddingTop: px, paddingBottom: px });
  });

  it('waits on the same gutter the content will stand on', () => {
    render(panel({ gutter: 0.75, loading: true }));
    const skeleton = screen.getByTestId('p-content').firstElementChild?.firstElementChild;
    expect(getComputedStyle(skeleton as Element).paddingLeft).toBe('6px');
  });

  it('fills the panel and ends at its bottom edge with fillContent, whatever the gutter', () => {
    const { rerender } = render(panel({ fillContent: true }));
    const held = (): CSSStyleDeclaration => getComputedStyle(screen.getByTestId('box').parentElement as Element);
    expect(held().flexGrow).toBe('1');
    expect(css('box')).toMatchObject({ flexGrow: '1', paddingTop: '24px', paddingBottom: '0px' });
    rerender(panel({ fillContent: true, gutter: 0.75 }));
    expect(css('box')).toMatchObject({ flexGrow: '1', paddingTop: '6px', paddingBottom: '0px' });
  });

  it("leaves the foot to a caller's own `paddingVertical`", () => {
    render(
      <UiProvider theme={createUiTheme({ mode: 'light' })}>
        <StackedModalContent testID="own" style={{ paddingVertical: 4 }}>x</StackedModalContent>
      </UiProvider>,
    );
    expect(css('own')).toMatchObject({ paddingTop: '4px', paddingRight: '24px', paddingBottom: '4px', paddingLeft: '24px' });
  });

  it('stops at its own panel: one opened from inside it keeps the default', () => {
    render(
      panel(
        { gutter: 0.75, fillContent: true },
        <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Note" modalId="q" dataTestId="q">
          <StackedModalContent testID="inner">A note</StackedModalContent>
        </StackedModal>,
      ),
    );
    expect(css('q-header').paddingLeft).toBe('16px');
    expect(css('inner').paddingLeft).toBe('24px');
  });
});
