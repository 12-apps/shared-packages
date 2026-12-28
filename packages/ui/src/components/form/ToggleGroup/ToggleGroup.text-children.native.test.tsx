import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { ToggleGroup } from './ToggleGroup.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

const OPTIONS = [
  { value: 'unit', label: 'Unidade', icon: '★' },
  { value: 'kg', label: 'Quilo', icon: 7 },
];

/** FUT-8538: an option icon that is text reads inside a `Text`, in its label's colour, framed or not. */
describe('ToggleGroup (native) text icon', () => {
  it.each(['grouped', 'framed'] as const)('%s: draws a string and a number option icon inside a Text, in the label’s colour', (look) => {
    const { container } = render(<ToggleGroup aria-label="Como vende" look={look} value="unit" options={OPTIONS} />);
    expect(textOutsideText(container)).toEqual([]);
    expect(textRun(container, '★')).not.toBeNull();
    expect(runLook(textRun(container, '★'))?.color).toBe(runLook(textRun(container, 'Unidade'))?.color);
    expect(runLook(textRun(container, '7'))?.color).toBe(runLook(textRun(container, 'Quilo'))?.color);
  });
});
