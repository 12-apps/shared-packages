/**
 * What the web `Popover` hands to MUI's `Popover`, to its `Popper` and to the paper, prop by prop.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Popover, type PopoverProps } from '../index';

function anchor(): HTMLElement {
  const element = document.createElement('button');
  document.body.appendChild(element);
  return element;
}

const draw = (props: Partial<PopoverProps>): HTMLElement => {
  render(
    <Popover open anchorEl={anchor()} {...props} PaperProps={{ 'data-testid': 'paper' } as never}>
      content
    </Popover>,
  );
  return screen.getByTestId('paper');
};

/** The rules that paint an element, for what jsdom's `getComputedStyle` does not answer: a filter behind, a layer after. */
const rulesOf = (paper: HTMLElement): string[] =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => [...paper.classList].some((name) => text.startsWith(`.${name}`)));
const hasLayer = (paper: HTMLElement): boolean => rulesOf(paper).some((text) => text.includes('::after'));

describe.each([false, true])('Popover, the paper, nonModal %s', (nonModal) => {
  it('is the styled paper, painted as its variant', () => {
    expect(rulesOf(draw({ nonModal, variant: 'glass' })).join()).toContain('backdrop-filter: blur(1.25rem)');
  });

  it('glows', () => {
    expect(getComputedStyle(draw({ nonModal, glow: true })).filter).toBe('brightness(1.05)');
  });

  it('pulses', () => {
    expect(hasLayer(draw({ nonModal, pulse: true }))).toBe(true);
  });

  it('does neither unless asked', () => {
    const paper = draw({ nonModal });
    expect(getComputedStyle(paper).filter).not.toBe('brightness(1.05)');
    expect(hasLayer(paper)).toBe(false);
  });

  it("has the elevation of MUI's popover", () => {
    expect(draw({ nonModal })).toHaveClass('MuiPaper-elevation8');
  });

  it('is in a root that takes the ref, the test id, the class, the style and the sx', () => {
    const ref = React.createRef<HTMLDivElement>();
    draw({ nonModal, ref, dataTestId: 'root', className: 'mine', style: { outlineWidth: 3 }, sx: { letterSpacing: '2px' } });
    const root = screen.getByTestId('root');
    expect(ref.current).toBe(root);
    expect(root).toHaveClass('mine');
    expect(root.style.outlineWidth).toBe('3px');
    expect(getComputedStyle(root).letterSpacing).toBe('2px');
  });

  it('is drawn in the container it is given', () => {
    const container = document.body.appendChild(document.createElement('section'));
    expect(container).toContainElement(draw({ nonModal, container }));
  });

  it('is drawn where it is written when it takes no portal', () => {
    const { container } = render(
      <Popover nonModal={nonModal} open anchorEl={anchor()} disablePortal>here</Popover>,
    );
    expect(container).toContainElement(screen.getByText('here'));
  });
});

describe('Popover nonModal, its role', () => {
  it("is not the tooltip that MUI's Popper says it is", () => {
    draw({ nonModal: true });
    expect(screen.getByTestId('popover-content')).toHaveAttribute('role', 'presentation');
  });
});
