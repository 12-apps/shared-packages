import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { iconInk } from './Accordion.look.native';
import { Accordion, AccordionDetails, AccordionSummary } from './index.native';
import { drawnColour, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** FUT-8538: an expand icon that is text reads inside a `Text`, in the ink the house glyph takes. */
describe('AccordionSummary (native) text icon', () => {
  it('draws a string and a number expand icon inside a Text, in the icon ink', () => {
    const { container } = render(
      <>
        <Accordion>
          <AccordionSummary expandIcon="▾">Entrega</AccordionSummary>
          <AccordionDetails>a</AccordionDetails>
        </Accordion>
        <Accordion>
          <AccordionSummary expandIcon={7}>Retirada</AccordionSummary>
          <AccordionDetails>b</AccordionDetails>
        </Accordion>
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = drawnColour(iconInk(theme, { expanded: false, pressed: false, disabled: false }));
    expect(textRun(container, '▾')).toHaveStyle({ color: ink });
    expect(textRun(container, '7')).toHaveStyle({ color: ink });
  });
});
