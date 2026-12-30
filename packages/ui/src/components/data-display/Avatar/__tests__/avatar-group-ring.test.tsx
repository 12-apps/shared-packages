import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { hexToRgb } from '../../../../tokens/color';
import { emittedCss } from '../../../layout/SettingCard/__tests__/emitted-css';
import { Avatar, AvatarGroup } from '../Avatar';
import { FOCUS_RING } from '../Avatar.metrics';

/** The one shadow the group draws round a focused avatar, and its element. */
const focusShadow = (mode: 'light' | 'dark', glow = false) => {
  const theme = createTheme({ palette: { mode } });
  render(
    <ThemeProvider theme={theme}>
      <AvatarGroup dataTestId="team">
        <Avatar fallback="AB" color="primary" dataTestId="first" />
        <Avatar fallback="CD" color="success" glow={glow} onClick={() => undefined} dataTestId="second" />
      </AvatarGroup>
    </ThemeProvider>,
  );
  const [, drawn = ''] = /\.MuiAvatar-root:focus-visible\s*\{[^}]*box-shadow:([^;}]*)/.exec(emittedCss(screen.getByTestId('team'))) ?? [];
  return { theme, drawn };
};

describe('the focus ring of an avatar in a group (FUT-8236)', () => {
  it.each(['light', 'dark'] as const)('stands on the paper, past its outer edge, in %s mode', (mode) => {
    const { theme, drawn } = focusShadow(mode);
    const paper = theme.palette.background.paper;
    expect([paper, hexToRgb(paper)].some((color) => drawn.includes(color)), drawn).toBe(true);
    // `0 0 0 <spread>`: a shadow, which moves nothing, wider than the ring and its gap.
    const spread = /^\s*0 0 0 ([\d.]+)rem/.exec(drawn)?.[1];
    expect(Number(spread) * 16).toBeGreaterThan(FOCUS_RING.offset + FOCUS_RING.width);
  });

  it('wins over the glow, which would leave the ring on the avatar before it', () => {
    expect(focusShadow('light', true).drawn).toContain('!important');
  });

  it('is there for every avatar of the group, under the class the avatar draws', () => {
    focusShadow('light');
    for (const id of ['first', 'second']) expect(screen.getByTestId('team').querySelectorAll(`.MuiAvatar-root[data-testid="${id}"]`)).toHaveLength(1);
  });
});
