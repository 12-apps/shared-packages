import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { StackedModal, StackedModalProvider } from './index';
import type { StackedModalProps } from './StackedModal.types';

const panel = (props: Partial<StackedModalProps> = {}): React.JSX.Element => (
  <StackedModalProvider>
    <StackedModal open onClose={() => undefined} backLabel="Back" navigationTitle="Order 12" modalId="p" dataTestId="p" {...props}>
      Two items
    </StackedModal>
  </StackedModalProvider>
);
const css = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** The rules written for the panel's paper under a media query, by query, in the order they were written. */
function paperRules(): { query: string; style: CSSStyleDeclaration }[] {
  const own = [...(screen.getByTestId('p').classList)].map((name) => `.${name} .MuiDialog-paper`);
  const mine = (rule: CSSRule): rule is CSSStyleRule => rule instanceof CSSStyleRule && own.includes(rule.selectorText);
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
  return rules.flatMap((rule) => {
    if (mine(rule)) return [{ query: '', style: rule.style }];
    if (!(rule instanceof CSSMediaRule)) return [];
    return [...rule.cssRules].filter(mine).map(({ style }) => ({ query: rule.conditionText, style }));
  });
}

const FULL = { fullFrom: { widthPx: 900, heightPx: 480 } };
const FULL_QUERY = '(min-width:900px) and (min-height:480px)';
const widths = (): string[] => paperRules().map(({ style }) => style.width);

describe('StackedModal fillTitle', () => {
  it('lets the title take the bar, and shrink in it', () => {
    render(panel({ fillTitle: true }));
    expect(css('p-title').flexGrow).toBe('1');
    expect(css('p-title').minWidth).toMatch(/^0(px)?$/);
    expect(getComputedStyle(screen.getByTestId('p-title').parentElement as Element).minWidth).toMatch(/^0(px)?$/);
  });

  it('leaves the title as wide as its words otherwise', () => {
    render(panel());
    expect(css('p-title').flexGrow).not.toBe('1');
    expect(css('p-title').minWidth).not.toMatch(/^0/);
  });
});

describe('StackedModal panelWidth.fullFrom', () => {
  it('fills the screen from that width and height, written after the size steps', () => {
    render(panel({ panelWidth: FULL }));
    const last = paperRules().at(-1);
    expect(last?.query).toBe(FULL_QUERY);
    expect(last?.style.getPropertyValue('width')).toBe('100%');
    expect(last?.style.getPropertyValue('max-width')).toBe('100%');
    expect(widths()).toEqual(expect.arrayContaining(['60vw', '80vw']));
  });

  it('does not contract to a narrower panel first when a child over it closes', () => {
    render(panel({ panelWidth: FULL }));
    expect(paperRules().at(-1)?.style.getPropertyValue('animation')).toBe('none');
  });

  it('goes with an exact width too', () => {
    render(panel({ panelWidth: { share: '72vw', maxPx: 1040, ...FULL } }));
    expect(paperRules().at(-1)?.query).toBe(FULL_QUERY);
    expect(paperRules().at(-1)?.style.width).toBe('100%');
    expect(paperRules()[0]?.style.width).toBe('var(--stacked-modal-width)');
  });

  it('writes no height query for a panel that names none', () => {
    render(panel());
    expect(paperRules().length).toBeGreaterThan(1);
    expect(paperRules().filter(({ query }) => query.includes('height'))).toEqual([]);
  });
});
