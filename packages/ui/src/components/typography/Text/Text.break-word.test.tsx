import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { Text } from './Text';

/** `wrapAnywhere="break-word"`: the word stays whole while it fits a line, and still counts in the box's width (FUT-9412). */

/** Compiled, never rendered: `pnpm check-types` fails when the marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Text wrapAnywhere="break-word">x</Text>
      {/* @ts-expect-error not a wrap */}
      <Text wrapAnywhere="break-all">x</Text>
    </>
  );
}

it('writes overflow-wrap: break-word, and leaves the attribute off the DOM', () => {
  render(<Text wrapAnywhere="break-word" dataTestId="name">Supercalifragilistico</Text>);
  expect(screen.getByTestId('name')).toHaveStyle({ overflowWrap: 'break-word' });
  expect(screen.getByTestId('name')).not.toHaveAttribute('wrapAnywhere');
});

it('keeps true at anywhere, false at normal, and unset declaring nothing', () => {
  render(<><Text wrapAnywhere dataTestId="on">x</Text><Text wrapAnywhere={false} dataTestId="off">x</Text><Text dataTestId="unset">x</Text></>);
  expect(screen.getByTestId('on')).toHaveStyle({ overflowWrap: 'anywhere' });
  expect(getComputedStyle(screen.getByTestId('off')).overflowWrap).toBe('normal');
  expect(getComputedStyle(screen.getByTestId('unset')).overflowWrap).toBe('');
});
