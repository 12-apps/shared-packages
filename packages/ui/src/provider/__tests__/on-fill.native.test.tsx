/**
 * WHAT SITS ON A BRAND FILL READS ON IT, NATIVELY (FUT-8028).
 *
 * React Native has no inherited `color`, so a host's mark in a solid Button
 * wrote the page's black on indigo. Every case reads the ink the mark draws
 * and the ground its host paints under it, at the declared ratio.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Badge } from '../../components/data-display/Badge/Badge.native';
import { Chip } from '../../components/data-display/Chip/Chip.native';
import { buttonPalette } from '../../components/form/Button/Button.metrics';
import { Button, paintFor } from '../../components/form/Button/Button.native';
import { ToggleGroup } from '../../components/form/ToggleGroup/ToggleGroup.native';
import { Box } from '../../components/layout/Box/Box.native';
import { Icon } from '../../icons/Icon.native';
import { exactSeen } from '../../tokens/__tests__/measure';
import { pageGrounds, paintedOver } from '../../tokens/hold-contrast';
import { hoverFill } from '../../tokens/hover-fill';
import { opaqueRole } from '../../tokens/palette-role';
import { createUiTheme, type UiTheme } from '../../tokens/theme';
import { UiProvider } from '../UiProvider.native';

afterEach(cleanup);

const mark = <Icon name="Close" />;
const show = (theme: UiTheme, node: React.ReactNode): void => {
  render(<UiProvider theme={theme}>{node}</UiProvider>);
};
const markInk = (): string => screen.getByTestId('icon-Close').getAttribute('fill') ?? '';
/** The worst ratio of `ink` on `fill`, which may let the page or the paper through. */
const worst = (theme: UiTheme, ink: string, fill: string): number =>
  Math.min(...paintedOver([fill], pageGrounds(theme)).map((ground) => exactSeen(ink, ground)));

/** The nearest fill painted under the mark. */
const under = (): string => {
  let node: Element | null = screen.getByTestId('icon-Close').parentElement;
  while (node && /^(|transparent|rgba\(.*, 0\))$/.test(getComputedStyle(node).backgroundColor)) node = node.parentElement;
  return node ? getComputedStyle(node).backgroundColor : '#000';
};

const HOSTS: Record<string, (color: 'primary' | 'secondary') => React.ReactNode> = {
  'a solid Button': (color) => <Button color={color} icon={mark}>Vai</Button>,
  'a gradient Button': (color) => <Button variant="gradient" color={color} icon={mark}>Vai</Button>,
  'a chosen toggle': (color) => (
    <ToggleGroup variant="single" color={color} value="a" options={[{ value: 'a', label: 'A', icon: mark }]} />
  ),
  'a Badge': (color) => <Badge color={color} content="Novo" icon={mark}><Box /></Badge>,
  'a filled Chip': (color) => <Chip color={color} label="Novo" icon={mark} />,
};
const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0', 'rgba(21, 101, 192, 0.6)'];
const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ mode, text, primary }))),
);

describe.each(Object.entries(HOSTS))('a mark in %s', (name, host) => {
  it.each(CASES)('reads at $text at rest, and pressed, $mode, $primary', ({ mode, text, primary }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: primary === undefined ? {} : { primary } });
    // A see-through fill stays as typed, so 7 may be out of reach of either ink.
    const floor = primary?.startsWith('rgba') ? Math.min(text, 4.5) : text;
    for (const color of ['primary', 'secondary'] as const) {
      show(theme, host(color));
      // A chosen toggle keeps a see-through fill as typed; the others paint it opaque.
      const role = name === 'a chosen toggle' ? theme.palette[color] : opaqueRole(theme, theme.palette[color]);
      const gradient = paintFor(theme, 'gradient', color, buttonPalette(theme, color), false).pressed.backgroundColor;
      const pressed = name === 'a gradient Button' ? String(gradient ?? under()) : hoverFill(role, text, pageGrounds(theme));
      expect(worst(theme, markInk(), under()), `${color} at rest`).toBeGreaterThanOrEqual(floor);
      expect(worst(theme, markInk(), pressed), `${color} pressed`).toBeGreaterThanOrEqual(floor);
      cleanup();
    }
  });
});
