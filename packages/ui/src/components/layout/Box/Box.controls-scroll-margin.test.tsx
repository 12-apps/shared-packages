import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { Stack } from '../Stack/Stack';

/** `controlsScrollMargin`: a control the focus brings into view stops clear of a bar that sticks (FUT-8509). */

/** Every rule the page's style tags hold, as written. */
const allCss = (): string => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText).join('\n');
const marginsOf = (id: string): string[] => {
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(screen.getByTestId(id));
  return [scrollMarginTop, scrollMarginBottom];
};

const BAR = 'calc(var(--bar-height, 0px) + var(--heading-height, 0px))';

describe('controlsScrollMargin (web)', () => {
  it('is on every control inside, at any depth, and not on the box or its words', () => {
    render(
      <Box controlsScrollMargin={{ top: 2, bottom: 1 }} dataTestId="list">
        <Box><button data-testid="button">a</button></Box>
        <a href="#x" data-testid="link">b</a>
        <input data-testid="input" />
        <select data-testid="select" />
        <textarea data-testid="textarea" />
        <Box tabIndex={0} dataTestId="stop" />
        <Box dataTestId="words">c</Box>
      </Box>,
    );
    for (const id of ['button', 'link', 'input', 'select', 'textarea', 'stop']) expect(marginsOf(id), id).toEqual(['16px', '8px']);
    for (const id of ['list', 'words']) expect(marginsOf(id), id).toEqual(['', '']);
  });

  it('takes an expression, and one side alone, on Stack too', () => {
    render(<Stack controlsScrollMargin={{ top: BAR }}><button data-testid="button">a</button></Stack>);
    expect(marginsOf('button')).toEqual([BAR, '']);
  });

  it('weighs nothing, so a control\'s own margin wins', () => {
    render(<Box controlsScrollMargin={{ top: 2 }}><Box focusable scrollMarginTop={5} dataTestId="own" /></Box>);
    expect(marginsOf('own')[0]).toBe('40px');
    // From the start of the line: a class written in front of it would weigh as much as the control's own rule.
    expect(allCss()).toMatch(/^\*:where\(\.[\w-]+\) :where\(button, ?a, ?input, ?select, ?textarea, ?\[tabindex\]\) ?\{ ?scroll-margin-top: ?16px;? ?\}/mu);
  });

  it('writes nothing unset, or with neither side', () => {
    render(<><Box><button data-testid="unset">a</button></Box><Box controlsScrollMargin={{}} dataTestId="empty"><button data-testid="none">a</button></Box></>);
    expect([...marginsOf('unset'), ...marginsOf('none')]).toEqual(['', '', '', '']);
    expect(screen.getByTestId('empty')).not.toHaveAttribute('controlsscrollmargin');
  });
});
