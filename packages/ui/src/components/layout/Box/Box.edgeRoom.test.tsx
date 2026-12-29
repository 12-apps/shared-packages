import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';
import { TargetCard } from '../TargetCard/TargetCard';

/** `pr` as a CSS length expression: the strip something floating at the screen's edge covers, kept in a custom property. */

const ROOM = 'var(--edge-room, 0px)';
const BEYOND = 'max(0px, calc(var(--edge-room, 0px) - 16px))';
const right = (id: string): string => getComputedStyle(screen.getByTestId(id)).paddingRight;
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box pr="env(safe-area-inset-right)" below={{ width: 360, pr: 0 }} />
      {/* @ts-expect-error an expression, not any CSS string */}
      <Box pr="2rem" />
      {/* @ts-expect-error only `pr`: nothing asks it of the other sides */}
      <Box pl="var(--edge-room)" />
      <RowButton onClick={() => undefined} pr={2} />
      {/* @ts-expect-error a row takes spacing units */}
      <RowButton onClick={() => undefined} pr="var(--edge-room)" />
      {/* @ts-expect-error a card takes spacing units */}
      <TargetCard heading="a" onClick={() => undefined} pr="var(--edge-room)" />
    </>
  );
}

describe('Box pr as an expression (web)', () => {
  it('is written as it is, over px, on Stack too', () => {
    render(<><Box px={2} pr={ROOM} dataTestId="box" /><Stack pr={BEYOND} dataTestId="stack" /></>);
    expect(right('box')).toBe(ROOM);
    expect(getComputedStyle(screen.getByTestId('box')).paddingLeft).toBe('16px');
    expect(right('stack')).toBe(BEYOND);
  });

  it('leaves spacing units as they were, 0 too', () => {
    render(<><Box px={2} pr={3} dataTestId="three" /><Box px={2} pr={0} dataTestId="zero" /><Box px={2} dataTestId="axis" /></>);
    expect([right('three'), right('zero'), right('axis')]).toEqual(['24px', '0px', '16px']);
  });
});

describe('Box below, its pr (web)', () => {
  it('writes the room per step of the container, units by the theme', () => {
    render(
      <ThemeProvider theme={createTheme({ spacing: 10 })}>
        <Box
          pr={1}
          below={[
            { container: 'room', from: 'px(328)', width: 'px(568)', pr: ROOM },
            { container: 'room', width: 'px(328)', pr: BEYOND },
            { container: 'room', from: 'px(900)', pr: 2 },
          ]}
          dataTestId="steps"
        />
      </ThemeProvider>,
    );
    const css = allCss();
    expect(right('steps')).toBe('10px');
    const between = css.indexOf(`{padding-right:${ROOM};}`, css.indexOf('@container box-room (width >= 328px) and (width < 568px){'));
    const under = css.indexOf(`{padding-right:${BEYOND};}`, css.indexOf('@container box-room (width < 328px){'));
    const wide = css.indexOf('{padding-right:20px;}', css.indexOf('@container box-room (width >= 900px){'));
    expect(between).toBeGreaterThan(-1);
    expect(under).toBeGreaterThan(between);
    expect(wide).toBeGreaterThan(under);
  });
});
