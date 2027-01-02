import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Icon } from '@12-apps/ui/icons';
import { UiProvider } from '@12-apps/ui/provider';

import { AttentionButton, AttentionOthersButton } from '../react/attention-button';
import type { AttentionSeverity } from '../core';

import { Finger } from './finger';

/** The open button and its "+N" on a device. */
const LABEL = 'Next: Table 1';

function mount(severity: AttentionSeverity = 'late', progress = 0.7) {
  const onOpen = vi.fn();
  render(
    <UiProvider>
      <AttentionButton entry={{ severity, progress }} icon={<Icon name="NotificationsActive" />} waited="7 min" label={LABEL} onOpen={onOpen} />
    </UiProvider>,
  );
  return { onOpen };
}

const button = (): HTMLElement => screen.getByRole('button', { name: LABEL });

describe('the open button on a device', () => {
  it('draws the disc, its ring, the glyph and the minutes', () => {
    mount();
    expect(getComputedStyle(button())).toMatchObject({ width: '64px', height: '64px' });
    expect(button().querySelectorAll('circle')).toHaveLength(2);
    expect(button().querySelectorAll('svg')).toHaveLength(2);
    const minutes = screen.getByText('7 min').style;
    expect([minutes.fontSize, minutes.fontWeight]).toEqual(['12px', '700']);
  });

  it('paints calm and late in colours of their own', () => {
    mount('calm', 0.2);
    const calm = getComputedStyle(button()).backgroundColor;
    mount('late');
    const [, late] = screen.getAllByRole('button', { name: LABEL });
    expect(getComputedStyle(late as HTMLElement).backgroundColor).not.toBe(calm);
  });

  it('paints a spent one a step deeper than late, its second outline with it', () => {
    mount('spent', 1);
    const deep = 'rgb(185, 84, 2)';
    expect(getComputedStyle(button()).backgroundColor).toBe(deep);
    const discs = [...button().children].map((disc) => getComputedStyle(disc).backgroundColor);
    expect(discs.filter((colour) => colour === deep)).toHaveLength(2);
  });

  it('opens on a press, handing over the button', () => {
    const { onOpen } = mount('spent', 1);
    new Finger().tap(button(), [30, 30]);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('the "+N" on a device', () => {
  it('draws the number on its white ball, and opens on a press', () => {
    const onClick = vi.fn();
    render(
      <UiProvider>
        <AttentionOthersButton count={12} severity="calm" label="See 12 more" expanded={false} onClick={onClick} />
      </UiProvider>,
    );
    const ball = screen.getByRole('button', { name: 'See 12 more' });
    expect(getComputedStyle(ball)).toMatchObject({ backgroundColor: 'rgb(255, 255, 255)', minWidth: '40px', height: '40px' });
    expect(ball.textContent).toBe('+12');
    expect(ball.getAttribute('aria-expanded')).toBe('false');
    new Finger().tap(ball, [20, 20]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
