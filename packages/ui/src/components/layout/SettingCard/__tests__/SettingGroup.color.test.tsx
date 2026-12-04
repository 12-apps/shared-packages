/**
 * `SettingGroup` — its main switch takes `color` like `SettingToggle` (FUT-6181).
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SETTING_SWITCH_COPY as COPY } from '../../../../en-US';
import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { SettingGroup } from '../SettingGroup';
import type { SettingGroupProps } from '../SettingCard.types';
import { emittedCss } from './emitted-css';

afterEach(cleanup);

const theme = createTheme();

function renderGroup(props: Partial<SettingGroupProps> = {}) {
  render(
    <ThemeProvider theme={theme}>
      <SettingGroup
        title="Notifications"
        inactiveHint="Turn on notifications to choose them"
        copy={COPY}
        dataTestId="group"
        checked
        onChange={vi.fn()}
        {...props}
      >
        <p>rows</p>
      </SettingGroup>
    </ThemeProvider>,
  );
  const root = screen.getByTestId('group-switch').closest('.MuiSwitch-root') as HTMLElement;
  return emittedCss(root).replace(/\s+/g, '');
}

/** The checked track's fill: the last declaration in a block ending with the checked-track selector. */
const checkedTrack = (css: string): string | undefined =>
  css
    .split('}')
    .map((block) => block.split('{'))
    .filter(([selector]) => Boolean(selector?.endsWith('.Mui-checked+.MuiSwitch-track')))
    .flatMap(([, body]) => Array.from((body ?? '').matchAll(/(?:^|;)background-color:([^;]+)/g), (match) => match[1]))
    .at(-1);

describe('SettingGroup colour (FUT-6181)', () => {
  it('fills the main switch with primary by default', () => {
    expect(checkedTrack(renderGroup())).toBe(theme.palette.primary.main);
  });

  it('fills it with the colour the host names', () => {
    expect(checkedTrack(renderGroup({ color: 'success' }))).toBe(theme.palette.success.main);
  });
});
