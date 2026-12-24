import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { layOut, type LaidOut } from '../../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { tintOf } from '../../../../tokens/declared-role';
import { createUiTheme } from '../../../../tokens/theme';
import { Button } from '../../../form/Button/Button.native';
import { Text } from '../../../typography/Text/Text.native';
import { InteractiveTooltip } from '../index.native';

/** What a host writes in a bubble is read on the bubble, whose fill is not the page's paper (FUT-8028). */
let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const inkOf = (words: string): string => getComputedStyle(screen.getByText(words)).color;

describe.each(['light', 'dark'] as const)('InteractiveTooltip (native): what is in the bubble, %s page', (mode) => {
  it.each(
    (['default', 'dark', 'light', 'glass'] as const).flatMap((variant) => [4.5, 7].map((text) => ({ variant, text }))),
  )('$variant at $text', ({ variant, text }) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    render(
      <UiProvider theme={theme}>
        <InteractiveTooltip
          dataTestId="tip"
          variant={variant}
          hoverContent="mais"
          pinnedContent={
            <>
              <Text>Mesa 4</Text>
              <Text color="primary">Aberta</Text>
              <Button variant="text">Fechar</Button>
            </>
          }
        >
          <Button>Terça</Button>
        </InteractiveTooltip>
      </UiProvider>,
    );
    fireEvent.click(screen.getByTestId('tip-trigger'));
    const ground = getComputedStyle(screen.getByTestId('tip-content')).backgroundColor;
    for (const words of ['Mesa 4', 'Fechar']) expect(exactSeen(inkOf(words), ground), words).toBeGreaterThanOrEqual(text);
    // A role as text is drawn in its fill, as on the page: no worse than the brand as typed.
    const typed = exactSeen(tintOf(theme.palette.primary), ground);
    expect(exactSeen(inkOf('Aberta'), ground), 'Aberta').toBeGreaterThanOrEqual(Math.min(text, typed) - 0.02);
  });
});
