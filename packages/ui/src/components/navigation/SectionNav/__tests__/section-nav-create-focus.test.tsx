/** The create button under the keyboard's focus shows the theme's ring alone: MUI's pulse is its word's own ink over its fill, for as long as the focus stays (FUT-8241). */
import { act, render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { rail } from './section-nav-menus.cases';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { createUiTheme } from '../../../../tokens/theme';

it('has no pulse', async () => {
  render(webShell.wrap(createUiTheme(), rail({ more: undefined })));
  const button = document.querySelector('[data-testid="section-nav-primary"]');
  await act(async () => button && HTMLElement.prototype.focus.call(button));
  expect(button?.classList.contains('Mui-focusVisible')).toBe(true);
  expect(button?.querySelector('.MuiTouchRipple-ripplePulsate')).toBeNull();
});
