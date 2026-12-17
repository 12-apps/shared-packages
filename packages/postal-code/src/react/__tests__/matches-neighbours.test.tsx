// @vitest-environment jsdom
/**
 * The field looks like its neighbours (FUT-2758): the form's `size` reaches
 * the `Input`, and the label is always the `Input`'s own, inside the box.
 */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EMPTY, Form, WORDS, fromAnswers } from './harness';

const inputProps = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>> }));

vi.mock('@12-apps/ui/form/Input/outlined', () => ({
  Input: (props: Record<string, unknown>) => {
    inputProps.calls.push(props);
    return null;
  },
}));

function renderField(size?: 'sm' | 'md' | 'lg'): Record<string, unknown> {
  render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} {...(size ? { size } : {})} />);
  return inputProps.calls[inputProps.calls.length - 1] as Record<string, unknown>;
}

describe('PostalCodeField › Input', () => {
  beforeEach(() => {
    inputProps.calls.length = 0;
  });

  it("forwards a staff dialog's sm size, with the label inside", () => {
    const props = renderField('sm');
    expect(props.size).toBe('sm');
    expect(props.label).toBe(WORDS.label);
  });

  it("leaves the size to Input's own default (md) when the host passes none", () => {
    const props = renderField();
    expect(props.size).toBeUndefined();
    expect(props.label).toBe(WORDS.label);
  });
});
