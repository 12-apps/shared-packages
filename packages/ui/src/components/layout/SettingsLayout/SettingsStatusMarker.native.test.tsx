import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { SettingsStatusMarker, SettingsStatusWord } from './SettingsStatusMarker.native';
import { statusWordStyle } from './SettingsLayout.look.native';
import { Box } from '../Box/Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { tintOf } from '../../../tokens/declared-role';

const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

const draw = (node: React.ReactNode, mode: Mode = 'light') =>
  render(<UiProvider theme={createUiTheme({ mode })}>{node}</UiProvider>);

/** A colour as the DOM spells it, so a token compares with a computed style. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const markOf = (testId: string): CSSStyleDeclaration =>
  getComputedStyle(screen.getByTestId(testId).firstElementChild!);

describe.each(MODES)('SettingsStatusMarker (native, %s)', (mode) => {
  it.each([
    ['ok', '8px', (p: ReturnType<typeof createUiTheme>['palette']) => p.success.main],
    ['off', '8px', (p: ReturnType<typeof createUiTheme>['palette']) => p.text.disabled],
    ['attention', '10px', (p: ReturnType<typeof createUiTheme>['palette']) => p.warning.main],
  ] as const)('draws %s as a filled %s dot', (status, size, color) => {
    draw(<SettingsStatusMarker status={status} testId="m" />, mode);
    const mark = markOf('m');
    expect([mark.width, mark.height]).toEqual([size, size]);
    expect(mark.borderTopLeftRadius).toBe(`${parseInt(size, 10) / 2}px`);
    expect(mark.backgroundColor).toBe(css(color(createUiTheme({ mode }).palette)));
    expect(screen.getByTestId('m')).toHaveAttribute('data-status', status);
  });

  it('draws new as a hollow ring in the primary colour', () => {
    draw(<SettingsStatusMarker status="new" testId="m" />, mode);
    const mark = markOf('m');
    expect([mark.width, mark.borderTopWidth]).toEqual(['9px', '2px']);
    expect(mark.borderTopColor).toBe(css(createUiTheme({ mode }).palette.primary.main));
    expect(['transparent', 'rgba(0, 0, 0, 0)']).toContain(mark.backgroundColor);
  });

  it('draws locked as a 16px padlock, not a dot', () => {
    draw(<SettingsStatusMarker status="locked" testId="m" />, mode);
    const lock = screen.getByTestId('icon-LockOutlined');
    expect(lock).toHaveAttribute('width', '16');
    expect(lock).toHaveAttribute('fill', createUiTheme({ mode }).palette.text.disabled);
    expect(screen.getByTestId('m')).toHaveAttribute('data-status', 'locked');
  });

  it.each(['inverse', 'inverse-opaque'] as const)('takes a body ink that reads where no step of the warning does, on a Box in %s', (bg) => {
    draw(<Box bg={bg} dataTestId="box"><SettingsStatusWord text="Pendente" testId="w" /></Box>, mode);
    const { color } = getComputedStyle(screen.getByTestId('w'));
    expect(getContrastRatio(color, getComputedStyle(screen.getByTestId('box')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('inks the word at 4.5:1 or better on the panel, the attention chip and the selected row', () => {
    draw(<SettingsStatusWord text="Pendente" testId="w" />, mode);
    const { palette, contrast } = createUiTheme({ mode });
    const { paper } = palette.background;
    const ink = getComputedStyle(screen.getByTestId('w')).color;
    for (const ground of [paper, blend(paper, palette.warning.main, 0.08), blend(paper, tintOf(palette.primary), 0.18)]) {
      expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(contrast.text);
    }
  });
});

describe('the status word on a theme that declares its contrast (FUT-8028)', () => {
  it.each(['light', 'dark'] as const)('holds a declared 7 on every ground of its own, %s', (mode) => {
    const theme = createUiTheme({ mode, contrast: { text: 7 } });
    const { background, primary, warning } = theme.palette;
    const ink = statusWordStyle(theme).color as string;
    for (const ground of [background.paper, blend(background.paper, warning.main, 0.08), blend(background.paper, tintOf(primary), 0.18)]) {
      expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('SettingsStatusMarker names (native)', () => {
  it('is an image named by its label', () => {
    draw(<SettingsStatusMarker status="ok" label="Ligado" testId="m" />);
    expect(screen.getByRole('img', { name: 'Ligado' })).toBe(screen.getByTestId('m'));
    expect(screen.getByTestId('m')).not.toHaveAttribute('aria-hidden');
  });

  it('is hidden without one', () => {
    draw(<SettingsStatusMarker status="ok" testId="m" />);
    expect(screen.getByTestId('m')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('m')).not.toHaveAttribute('role');
  });
});

describe('SettingsStatusWord (native)', () => {
  it('is a bold 13px word a screen reader skips', () => {
    const { container } = draw(<SettingsStatusWord text="Pendente" testId="w" />);
    const word = screen.getByTestId('w');
    expect(word).toHaveTextContent(/^Pendente$/);
    expect(word).toHaveAttribute('aria-hidden', 'true');
    expect(statusWordStyle(createUiTheme({ mode: 'light' }))).toMatchObject({
      fontSize: 13,
      fontWeight: '700',
      letterSpacing: 0,
    });
    expect(container).toHaveTextContent(/^Pendente$/);
  });

  it('follows a middle dot when separated, hidden too', () => {
    draw(<SettingsStatusWord text="Pendente" separated testId="w" />);
    const pair = screen.getByText('·').parentElement!;
    expect(pair).toHaveTextContent('·Pendente');
    expect(pair).toHaveAttribute('aria-hidden', 'true');
    expect(pair).toHaveStyle({ gap: '4px' });
    expect(screen.getByTestId('w')).toHaveTextContent(/^Pendente$/);
    // One line in the strip, whose chips have one height.
    expect(getComputedStyle(screen.getByTestId('w')).whiteSpace).toBe('nowrap');
  });
});
