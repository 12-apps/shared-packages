import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { ErrorState } from './ErrorState.native';
import { drawnColour, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** FUT-8538: an icon that is text reads inside a `Text`, in the ink the web's icon inherits. */
describe('ErrorState (native) text icon', () => {
  it.each(['disc', 'none'] as const)('%s frame: draws a string and a number icon inside a Text', (iconFrame) => {
    const { container } = render(
      <>
        <ErrorState message="a" icon="★" iconFrame={iconFrame} />
        <ErrorState message="b" icon={7} iconFrame={iconFrame} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = drawnColour(theme.palette.text.primary);
    expect(textRun(container, '★')).toHaveStyle({ color: ink });
    expect(textRun(container, '7')).toHaveStyle({ color: ink });
  });
});
