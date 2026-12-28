import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { FactList } from './FactList.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: a value that is not a lone string still reads inside a `Text`, set as a string value is. */
describe('FactList (native) text values', () => {
  it('draws a fragment and a number value inside a Text, in the string value’s style', () => {
    const { container } = render(
      <FactList
        facts={[
          { key: 's', label: 'Estado', value: 'Ligado' },
          { key: 'f', label: 'Itens', value: <>{3} itens</> },
          { key: 'n', label: 'Mesas', value: 42 },
        ]}
      />,
    );
    expect(textOutsideText(container)).toEqual([]);
    const plain = runLook(textRun(container, 'Ligado'));
    expect(runLook(textRun(container, '3 itens'))).toEqual(plain);
    expect(runLook(textRun(container, '42'))).toEqual(plain);
  });
});
