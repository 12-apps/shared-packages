import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from './Chip.native';
import { chipColours } from './Chip.paint';
import { drawnColour, runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

/** FUT-8538: an icon that is text reads inside a `Text`, in the chip's icon colour: the label's ink, and an outlined chip's mark. */
describe('Chip (native) text icon', () => {
  it.each(['filled', 'outlined'] as const)('%s: draws a string and a number icon inside a Text, in the chip’s icon colour', (variant) => {
    const { container } = render(
      <>
        <Chip variant={variant} label="Etiqueta" icon="★" />
        <Chip variant={variant} label="Outra" icon={7} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const words = runLook(textRun(container, 'Etiqueta'))?.color;
    const { mark } = chipColours(createUiTheme(), { variant: 'outlined', color: 'primary' }, 'rest');
    const ink = variant === 'outlined' ? drawnColour(mark) : words;
    expect(ink).toBeDefined();
    expect(runLook(textRun(container, '★'))?.color).toBe(ink);
    expect(runLook(textRun(container, '7'))?.color).toBe(ink);
  });
});
