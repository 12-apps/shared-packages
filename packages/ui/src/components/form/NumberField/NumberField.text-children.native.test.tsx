import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { NumberField } from './NumberField.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: a suffix that is text but not a lone string reads inside a `Text`, set as a string suffix is. */
describe('NumberField (native) text suffix', () => {
  it('draws a fragment and a number suffix inside a Text, in the string suffix’s style', () => {
    const { container } = render(
      <>
        <NumberField aria-label="a" value={1} onChange={() => {}} suffix="min" />
        <NumberField aria-label="b" value={2} onChange={() => {}} suffix={<>{3} itens</>} />
        <NumberField aria-label="c" value={3} onChange={() => {}} suffix={[4, ' un']} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const plain = runLook(textRun(container, 'min'));
    expect(runLook(textRun(container, '3 itens'))).toEqual(plain);
    expect(runLook(textRun(container, '4 un'))).toEqual(plain);
  });
});
