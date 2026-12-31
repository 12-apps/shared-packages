import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { RowButton } from '../RowButton/RowButton.native';
import { Stack } from '../Stack/Stack.native';

/** What native makes of a CSS expression as a height, and of `position="fixed"` (FUT-9657). */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      {/* @ts-expect-error an expression, not any CSS string */}
      <Box height="100dvh" />
      {/* @ts-expect-error a row stays in its list */}
      <RowButton aria-label="x" onClick={() => {}} position="fixed" />
    </>
  );
}

const warn = vi.fn();
beforeEach(() => {
  warn.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(warn);
});
afterEach(() => vi.restoreAllMocks());

const styleOf = (id = 'box') => screen.getByTestId(id).style;

describe.each([['Box', Box], ['Stack', Stack]] as const)('%s (native)', (name, Piece) => {
  it('leaves an expression out, and says so once for each value', () => {
    const height = `calc(100dvh - var(--${name}, 0px))` as const;
    const { rerender } = render(<Piece testID="box" height={height} minHeight={`var(--${name})`} width={40} />);
    rerender(<Piece testID="box" height={height} minHeight={`var(--${name})`} width={41} />);
    expect([styleOf().height, styleOf().minHeight, styleOf().width]).toEqual(['', '', '41px']);
    expect(warn.mock.calls.map(([said]) => String(said).split(' is a CSS')[0])).toEqual([
      `Box: \`height="${height}"\``, `Box: \`minHeight="var(--${name})"\``,
    ]);
  });

  it('draws a fixed box absolute, with its offsets and its layer', () => {
    render(<Piece testID="box" position="fixed" inset={0} top={8} zIndex={5} />);
    const { position, top, right, bottom, left, zIndex } = styleOf();
    expect({ position, top, right, bottom, left, zIndex }).toEqual({ position: 'absolute', top: '8px', right: '0px', bottom: '0px', left: '0px', zIndex: '5' });
  });

  it('draws every other height as before, silently', () => {
    render(<Piece testID="box" height="px(16)" minHeight="50%" />);
    expect([styleOf().height, styleOf().minHeight]).toEqual(['16px', '50%']);
    expect(warn).not.toHaveBeenCalled();
  });
});

it('keeps a height cap beside a floor it cannot read', () => {
  render(<Box testID="box" maxHeight={200} minHeight="var(--floor-beside-cap)" />);
  expect([styleOf().maxHeight, styleOf().minHeight]).toEqual(['200px', '']);
});

it('stretches a grid item whose height it left out, as an item with none', () => {
  const grown = (height?: 'calc(1px + 2px)') => {
    const { unmount } = render(<Box columns={2}><Box testID="box" height={height} /><Box /></Box>);
    const { flexGrow } = styleOf();
    unmount();
    return flexGrow;
  };
  expect(grown('calc(1px + 2px)')).toBe(grown());
  expect(grown()).not.toBe('');
});

it('says nothing in a production build', () => {
  vi.stubEnv('NODE_ENV', 'production');
  render(<Box testID="box" height="calc(3px + 4px)" />);
  vi.unstubAllEnvs();
  expect(styleOf().height).toBe('');
  expect(warn).not.toHaveBeenCalled();
});
