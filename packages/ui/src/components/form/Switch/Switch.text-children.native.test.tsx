import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { switchLook, trackInk } from './Switch.look.native';
import { Switch } from './Switch.native';
import { drawnColour, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

const offInk = trackInk(switchLook(createUiTheme(), { color: 'primary' }, 'default'), { checked: false, disabled: false });

/** FUT-8538: track icons that are text read inside a `Text`; the off one in the ink the web gives it. */
describe('Switch (native) text icons', () => {
  it('draws a string on icon and a number off icon inside a Text', () => {
    const { container } = render(
      <>
        <Switch aria-label="a" checked onIcon="★" offIcon={0} />
        <Switch aria-label="b" checked={false} onIcon="☆" offIcon={7} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    expect(textRun(container, '★')).not.toBeNull();
    expect(textRun(container, '0')).toHaveStyle({ color: drawnColour(offInk) });
    expect(textRun(container, '7')).toHaveStyle({ color: drawnColour(offInk) });
  });
});
