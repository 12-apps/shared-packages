import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { RadioGroup } from './RadioGroup.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: an option icon that is text reads inside a `Text`, in its label's colour. */
describe('RadioGroup (native) text icon', () => {
  it('draws a string and a number option icon inside a Text, in the label’s colour', () => {
    const { container } = render(
      <RadioGroup
        aria-label="Caixa"
        value="a"
        options={[
          { value: 'a', label: 'Caixa 1', icon: '★' },
          { value: 'b', label: 'Caixa 2', icon: 7 },
        ]}
      />,
    );
    expect(textOutsideText(container)).toEqual([]);
    expect(runLook(textRun(container, '★'))?.color).toBe(runLook(textRun(container, 'Caixa 1'))?.color);
    expect(runLook(textRun(container, '7'))?.color).toBe(runLook(textRun(container, 'Caixa 2'))?.color);
    expect(textRun(container, '7')).not.toBeNull();
  });
});
