import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { StackedModal, StackedModalContent, StackedModalProvider } from './index';
import type { StackedModalProps } from './StackedModal.types';

const panel = (props: Partial<StackedModalProps> = {}, content: React.ReactNode = 'Two items') => (
  <StackedModalProvider>
    <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Order 12" modalId="p" dataTestId="p" {...props}>
      <StackedModalContent data-testid="box">{content}</StackedModalContent>
    </StackedModal>
  </StackedModalProvider>
);
const css = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

describe('StackedModal gutter', () => {
  it('leaves the bar at 16 by 20 and the content at 24 for a panel that names none', () => {
    render(panel());
    expect(css('p-header').padding).toBe('16px 20px');
    expect(css('box').padding).toBe('24px');
    expect(css('box').height).not.toBe('100%');
  });

  it('puts the bar and the content on the one gutter, zero included', () => {
    const { rerender } = render(panel({ gutter: 0.75 }));
    expect(css('p-header').padding).toBe('6px');
    expect(css('box').padding).toBe('6px');
    rerender(panel({ gutter: 0 }));
    expect(css('p-header').padding).toBe('0px');
    expect(css('box').padding).toBe('0px');
  });

  it('leaves no gutter attribute on the bar', () => {
    render(panel({ gutter: 0.75 }));
    expect(screen.getByTestId('p-header')).not.toHaveAttribute('gutter');
  });

  it('counts the gutter in the spacing step of the theme', () => {
    render(<ThemeProvider theme={createTheme({ spacing: 10 })}>{panel({ gutter: 0.5 })}</ThemeProvider>);
    expect(css('p-header').padding).toBe('5px');
    expect(css('box').padding).toBe('5px');
  });

  it('waits on the same gutter the content will stand on', () => {
    render(panel({ gutter: 0.75, loading: true }));
    const skeleton = screen.getByTestId('p-content').firstElementChild;
    expect(getComputedStyle(skeleton as Element).padding).toBe('6px');
  });

  it('fills the panel and ends at its bottom edge with fillContent, whatever the gutter', () => {
    const { rerender } = render(panel({ fillContent: true }));
    expect(css('box')).toMatchObject({ height: '100%', boxSizing: 'border-box', paddingTop: '24px', paddingBottom: '0px' });
    rerender(panel({ fillContent: true, gutter: 0.75 }));
    expect(css('box')).toMatchObject({ height: '100%', paddingTop: '6px', paddingLeft: '6px', paddingBottom: '0px' });
  });

  it('stops at its own panel: one opened from inside it keeps the default', () => {
    render(
      panel(
        { gutter: 0.75, fillContent: true },
        <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Note" modalId="q" dataTestId="q">
          <StackedModalContent data-testid="inner">A note</StackedModalContent>
        </StackedModal>,
      ),
    );
    expect(css('q-header').padding).toBe('16px 20px');
    expect(css('inner').padding).toBe('24px');
  });

  it("still yields to the content's own sx, and still hands its ref on", () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <StackedModalProvider>
        <StackedModal open onClose={() => undefined} backLabel="Back" gutter={0.75} modalId="p" dataTestId="p">
          <StackedModalContent ref={ref} sx={{ p: 1 }} data-testid="box">x</StackedModalContent>
        </StackedModal>
      </StackedModalProvider>,
    );
    expect(css('box').padding).toBe('8px');
    expect(ref.current).toBe(screen.getByTestId('box'));
  });
});
