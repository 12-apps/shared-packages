import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { Stack } from '../Stack/Stack';

/** `basis="min-content"`: a flex item that starts at its longest word (FUT-9412). */

/** Compiled, never rendered: `pnpm check-types` fails when the marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box basis="min-content" />
      {/* @ts-expect-error no other content keyword */}
      <Box basis="max-content" />
    </>
  );
}

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

describe('Box basis="min-content" (web)', () => {
  it('writes the keyword beside the grow, shrink and floor it was given', () => {
    render(<Box grow={1} shrink={1} basis="min-content" minWidth={0} dataTestId="name" />);
    const { flexGrow, flexShrink, flexBasis, minWidth } = styleOf('name');
    expect([flexGrow, flexShrink, flexBasis]).toEqual(['1', '1', 'min-content']);
    expect(minWidth).toMatch(/^0(px|rem)?$/u);
  });

  it('writes it on a Stack, with the unset longhands at their CSS initial values', () => {
    render(<Stack basis="min-content" dataTestId="stack" />);
    const { flexGrow, flexShrink, flexBasis } = styleOf('stack');
    expect([flexGrow, flexShrink, flexBasis]).toEqual(['0', '1', 'min-content']);
  });
});
