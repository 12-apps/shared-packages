import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { RowButton } from '../RowButton';
import { TargetCard } from '../TargetCard';

const press = (): void => undefined;

/**
 * `RowButton` and `TargetCard` resolve a Box's layout themselves and do not
 * ask the host's theme for its roles, so their TYPES refuse the three props
 * that need it (FUT-9157). `tsc` is the assertion: each `@ts-expect-error`
 * fails the type check the day the prop is accepted again.
 */
describe('the host roles are a Box\'s alone', () => {
  it('RowButton refuses a soft ground, the on-sunken edge and transition', () => {
    render(
      <>
        {/* @ts-expect-error a soft ground is a Box's */}
        <RowButton aria-label="a" onClick={press} bg="soft-success" />
        {/* @ts-expect-error the on-sunken edge is a Box's */}
        <RowButton aria-label="b" onClick={press} bordered borderColor="on-sunken" />
        {/* @ts-expect-error transition is a Box's */}
        <RowButton aria-label="c" onClick={press} transition="colors" />
        <RowButton aria-label="d" onClick={press} bg="raised" bordered borderColor="text-disabled" />
      </>,
    );
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('TargetCard refuses a soft ground, the on-sunken edge and transition', () => {
    render(
      <>
        {/* @ts-expect-error a soft ground is a Box's */}
        <TargetCard heading="a" onClick={press} bg="soft-success" />
        {/* @ts-expect-error the on-sunken edge is a Box's */}
        <TargetCard heading="b" onClick={press} borderColor="on-sunken" />
        {/* @ts-expect-error transition is a Box's */}
        <TargetCard heading="c" onClick={press} transition="colors" />
        <TargetCard heading="d" onClick={press} bg="raised" borderColor="text-disabled" />
      </>,
    );
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });
});
