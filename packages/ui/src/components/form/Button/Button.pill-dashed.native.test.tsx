import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** `shape="pill"` and `borderStyle` on the native button (FUT-9455). */
describe('Button pill and dashed (native)', () => {
  const theme = createUiTheme({ mode: 'light' });
  const edgeOf = (props: ButtonProps): [string, string] => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Button variant="outline" dataTestId="edge" {...props}>Another</Button>
      </UiProvider>,
    );
    const { borderTopStyle, borderTopLeftRadius } = getComputedStyle(screen.getByTestId('edge'));
    unmount();
    return [borderTopStyle, borderTopLeftRadius];
  };

  it('draws the field corner and a solid line when neither is asked', () => {
    expect(edgeOf({})).toEqual(['solid', `${theme.radius.field}px`]);
  });

  it.each([['at rest', {}], ['disabled', { disabled: true }], ['loading', { loading: true }]] as const)(
    'keeps the ends round and the line dashed %s',
    (_name, props) => {
      expect(edgeOf({ ...props, shape: 'pill', borderStyle: 'dashed' })).toEqual(['dashed', '999px']);
    },
  );

  it('rounds the progress fill with the button', () => {
    render(
      <UiProvider theme={theme}>
        <Button shape="pill" progress={{ fraction: 0.5, label: 'Sending' }} dataTestId="edge">Another</Button>
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('edge-progress-track')).borderTopLeftRadius).toBe('999px');
  });
});
