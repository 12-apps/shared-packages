import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { TargetCard } from './TargetCard.native';
import { drawnColour, runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';

const theme = createUiTheme();

/** FUT-8538: an icon and children that are text read inside a `Text`. */
describe('TargetCard (native) text icon and children', () => {
  it('draws a string and a number icon inside a Text, in the text ink', () => {
    const { container } = render(
      <>
        <TargetCard heading="Impressoras" icon="★" onClick={vi.fn()} />
        <TargetCard heading="Balanças" icon={7} onClick={vi.fn()} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = drawnColour(theme.palette.text.primary);
    expect(textRun(container, '★')).toHaveStyle({ color: ink });
    expect(textRun(container, '7')).toHaveStyle({ color: ink });
  });

  it('draws a fragment and a number child inside a Text, set as body text', () => {
    const { container } = render(
      <>
        <Text variant="body">Texto</Text>
        <TargetCard heading="Pedidos" onClick={vi.fn()}>
          <>{3} itens</>
        </TargetCard>
        <TargetCard heading="Mesas" onClick={vi.fn()}>
          {42}
        </TargetCard>
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const plain = runLook(textRun(container, 'Texto'));
    expect(runLook(textRun(container, '3 itens'))).toEqual(plain);
    expect(runLook(textRun(container, '42'))).toEqual(plain);
  });
});
