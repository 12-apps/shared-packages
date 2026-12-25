import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: an icon that is text reads inside a `Text`, in the label's ink, as the web's start and end icons inherit it. */
describe('Button (native) text icon', () => {
  it.each(['left', 'right'] as const)('%s: draws a string and a number icon inside a Text, in the label’s colour', (iconPosition) => {
    const { container } = render(
      <>
        <Button icon="★" iconPosition={iconPosition}>
          Salvar
        </Button>
        <Button icon={7} iconPosition={iconPosition} loading>
          Enviar
        </Button>
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    // Each icon takes its own button's label ink: a loading button is disabled, so its ink differs.
    for (const [icon, words] of [['★', 'Salvar'], ['7', 'Enviar']] as const) {
      const ink = runLook(textRun(container, words))?.color;
      expect(ink).toBeDefined();
      expect(runLook(textRun(container, icon))?.color).toBe(ink);
    }
  });
});
