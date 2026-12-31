/** Where a Chip ends inside a filled Box, on the web (FUT-8232): jsdom hovers nothing, so the emitted rules are read. */
import { screen } from '@testing-library/react';

import { boxEdgeCases } from './chip-box-edges.cases';
import { Box } from '../../../layout/Box/Box';
import { Chip } from '../Chip';
import { UiProvider } from '../../../../provider/UiProvider';

/** The last value the chip's own class is given for `property` in a rule ending in `state`. */
function emitted(state: string, property: string): string {
  const own = [...screen.getByTestId('chip').classList].filter((name) => name.startsWith('css-'));
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  const values = rules
    .filter(({ selectorText }) => own.some((name) => selectorText?.startsWith(`.${name}`)) && selectorText.endsWith(state))
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean);
  return values.at(-1) ?? '';
}

boxEdgeCases({
  Chip,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  bounds: (state) => {
    const rest = getComputedStyle(screen.getByTestId('chip'));
    const read = (property: string): string => (state === 'pressed' ? emitted(':hover', property) : rest.getPropertyValue(property));
    const inset = /inset .*?(#[\da-f]+|rgba?\([^)]*\))/iu.exec(read('box-shadow'))?.[1];
    const border = rest.borderTopStyle === 'solid' ? read('border-color') : undefined;
    return Promise.resolve({ ground: read('background-color'), line: border ?? inset });
  },
});
