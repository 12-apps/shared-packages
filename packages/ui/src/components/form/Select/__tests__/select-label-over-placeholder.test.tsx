import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MenuSelect } from '../Select';

const OPTIONS = [{ value: 'a', label: 'First' }];
const label = (): HTMLElement => screen.getByText('Pick', { selector: 'label' });

describe('the label of a menu Select', () => {
  it.each([false, true])('lifts off the placeholder of an empty field, error %s', (error) => {
    const { container } = render(<MenuSelect label="Pick" placeholder="Choose" options={OPTIONS} error={error} />);
    expect(label()).toHaveAttribute('data-shrink', 'true');
    // The outline opens for it, so no line runs through the word.
    expect(container.querySelector('fieldset legend')).toHaveStyle({ maxWidth: '100%' });
  });

  it('rests inside an empty field that shows nothing', () => {
    render(<MenuSelect label="Pick" options={OPTIONS} />);
    expect(label()).toHaveAttribute('data-shrink', 'false');
  });
});
