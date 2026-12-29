import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Textarea } from './Textarea';

/** `labelWeight`, by the names `Text` has (FUT-9455). */
describe('Textarea labelWeight (web)', () => {
  const weight = (node: React.ReactElement): string => {
    const { unmount } = render(node);
    const painted = getComputedStyle(screen.getByText('Note')).fontWeight;
    unmount();
    return painted;
  };

  it('draws the label medium when unset, as before', () => {
    expect(weight(<Textarea label="Note" />)).toBe('500');
  });

  it.each([['normal', '400'], ['semibold', '600'], ['bold', '700']] as const)('draws %s as %s', (name, value) => {
    expect(weight(<Textarea label="Note" labelWeight={name} />)).toBe(value);
  });

  it('keeps the prop off the textarea element', () => {
    render(<Textarea label="Note" labelWeight="bold" data-testid="field" />);
    expect(screen.getByTestId('field').getAttributeNames().map((name) => name.toLowerCase())).not.toContain('labelweight');
  });
});
