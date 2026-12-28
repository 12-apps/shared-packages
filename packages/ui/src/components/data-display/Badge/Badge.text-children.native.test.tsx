import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Badge } from './Badge.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: an icon that is text reads inside a `Text`, in the badge's ink, as the web's inherits it. */
describe('Badge (native) text icon', () => {
  it('draws a string and a number icon inside a Text, in the content’s colour', () => {
    const { container } = render(
      <>
        <Badge icon="★" badgeContent="n" dataTestId="a" />
        <Badge icon={7} badgeContent="m" dataTestId="b" />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = runLook(textRun(container, 'n'))?.color;
    expect(ink).toBeDefined();
    expect(runLook(textRun(container, '★'))?.color).toBe(ink);
    expect(runLook(textRun(container, '7'))?.color).toBe(ink);
  });
});
