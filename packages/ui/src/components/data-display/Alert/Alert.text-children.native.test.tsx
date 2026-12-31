import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Alert } from './Alert.native';
import { drawnColour, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { alertNotice } from '../../../tokens/notice';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** FUT-8538: an icon that is text reads inside a `Text`, in the variant's icon colour. */
describe('Alert (native) text icon', () => {
  it('draws a string and a number icon inside a Text, in the glyph’s colour', () => {
    const { container } = render(
      <>
        <Alert variant="info" icon="★" title="a" />
        <Alert variant="info" icon={7} title="b" />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = drawnColour(alertNotice(theme, { variant: 'info', role: theme.palette.info }).inks.rest.mark);
    expect(textRun(container, '★')).toHaveStyle({ color: ink });
    expect(textRun(container, '7')).toHaveStyle({ color: ink });
  });
});
