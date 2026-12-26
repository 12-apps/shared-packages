import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from './Chip.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: an icon that is text reads inside a `Text`, in the label's ink (the web's `.MuiChip-icon { color: ink }`). */
describe('Chip (native) text icon', () => {
  it.each(['filled', 'outlined'] as const)('%s: draws a string and a number icon inside a Text, in the label’s colour', (variant) => {
    const { container } = render(
      <>
        <Chip variant={variant} label="Etiqueta" icon="★" />
        <Chip variant={variant} label="Outra" icon={7} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = runLook(textRun(container, 'Etiqueta'))?.color;
    expect(ink).toBeDefined();
    expect(runLook(textRun(container, '★'))?.color).toBe(ink);
    expect(runLook(textRun(container, '7'))?.color).toBe(ink);
  });
});
