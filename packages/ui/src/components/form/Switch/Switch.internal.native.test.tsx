import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { SwitchInternalsContext, type SwitchInternals } from './Switch.internal.native';
import { Switch } from './Switch.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const RESTING = 'rgb(1, 2, 3)';
const track = () => screen.getByRole('checkbox').firstElementChild;

const within = (internals: SwitchInternals, checked: boolean) => (
  <SwitchInternalsContext.Provider value={internals}>
    <Switch checked={checked} onChange={vi.fn()} aria-label="s" />
  </SwitchInternalsContext.Provider>
);

describe('what a composition changes on the native Switch', () => {
  it('repaints the track while off, and leaves it alone while on', () => {
    const { rerender } = render(within({ restingTrack: RESTING }, false));
    expect(track()).toHaveStyle({ backgroundColor: RESTING });
    rerender(within({ restingTrack: RESTING }, true));
    expect(track()).toHaveStyle({ backgroundColor: theme.palette.primary.main });
  });

  it('lays the control style over the control, which keeps its size', () => {
    render(within({ controlStyle: { outlineWidth: 2 } }, false));
    expect(screen.getByRole('checkbox').style).toMatchObject({ outlineWidth: '2px', width: '50px', height: '26px' });
  });

  it('changes nothing on a Switch of its own', () => {
    render(<Switch checked={false} onChange={vi.fn()} aria-label="s" />);
    expect(track()).toHaveStyle({ backgroundColor: alpha(theme.palette.action.disabled, 0.3) });
    expect(screen.getByRole('checkbox').style.outlineWidth).toBe('');
  });
});
