/**
 * EVERY WASH OF EVERY NATIVE PART IS PAINTED FROM THE BRAND AS TYPED (FUT-8028).
 *
 * One row per source file that paints a wash, a tint or a held ground from a role. A theme with a
 * contrast of its own moves the role's solid fill, and the row turns red if the wash moves with it.
 * The wash is read from the rendered part, or from the style function the part paints with.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { alertPalette, semanticSurface } from '../../components/data-display/Alert/Alert.metrics';
import { alertDialogLook } from '../../components/data-display/AlertDialog/AlertDialog.look.native';
import { chipPaint } from '../../components/data-display/Chip/Chip.look.native';
import { nativeBlockPaint } from '../../components/data-display/ScheduleGrid/block-paint.native';
import { StatusMark } from '../../components/data-display/StatusMark/StatusMark.native';
import { chipStyle } from '../../components/data-display/Timeline/Timeline.styles.native';
import { countBadgeStyle } from '../../components/feedback/SequenceResolver/SequenceResolver.look.native';
import { badgeStyle } from '../../components/form/CodeEditor/CodeEditor.look.native';
import { PhoneInput } from '../../components/form/PhoneInput/PhoneInput.native';
import { PT_BR_PHONE_INPUT_COPY } from '../../pt-BR';
import { UiProvider } from '../../provider/UiProvider.native';
import { createUiTheme, type UiTheme } from '../theme';

const MODES = ['light', 'dark'] as const;
const ROLES = ['primary', 'danger', 'warning', 'info', 'success'] as const;
/** Mid tones: no label reads at 7 on any of them, so the theme moves every one, in light and in dark. */
const MID = { primary: '#0E9F6E', danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A' };
const themeAt = (mode: (typeof MODES)[number]): UiTheme => createUiTheme({ mode, contrast: { text: 7 }, palette: MID });

/** `theme` with the `main` of each of its roles as typed or as calculated, and nothing left of how it was calculated. */
const restated = (theme: UiTheme, as: 'typed' | 'calculated'): UiTheme => {
  const roles = ROLES.map((name) => {
    const { declared, ...role } = theme.palette[name];
    return [name, { ...role, main: as === 'typed' ? (declared?.main ?? role.main) : role.main }];
  });
  return { ...theme, palette: { ...theme.palette, ...Object.fromEntries(roles) } };
};

type Read = (theme: UiTheme) => unknown;
const LOOKS: [string, Record<string, Read>][] = [
  ['Alert.metrics.ts', Object.fromEntries((['info', 'success', 'warning', 'danger'] as const).map((variant) => [variant, (theme: UiTheme) => semanticSurface(theme, alertPalette(theme, variant)).backgroundColor]))],
  ['AlertDialog.look.native.ts', { paper: (theme) => alertDialogLook(theme, 'destructive', false, false).paper.backgroundColor }],
  ['Chip.look.native.ts', {
    soft: (theme) => chipPaint(theme, 'soft', 'primary', false).container.backgroundColor,
    'soft, pressed': (theme) => chipPaint(theme, 'soft', 'primary', false).pressed.backgroundColor,
    'outlined, pressed': (theme) => chipPaint(theme, 'outlined', 'primary', false).pressed.backgroundColor,
  }],
  ['block-paint.native.ts', { 'running shift': (theme) => nativeBlockPaint(theme, 'onduty').background }],
  ['Timeline.styles.native.ts', { chip: (theme) => chipStyle(theme, (size) => size).backgroundColor }],
  ['SequenceResolver.look.native.ts', { count: (theme) => countBadgeStyle(theme).box.backgroundColor }],
  ['CodeEditor.look.native.ts', { badge: (theme) => badgeStyle(theme).backgroundColor }],
];

describe.each(LOOKS)('%s', (_file, parts) => {
  it.each(MODES)('paints its grounds from the brand as typed, %s', (mode) => {
    const theme = themeAt(mode);
    const read = (from: UiTheme) => Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part(from)]));
    const typed = read(restated(theme, 'typed'));
    const moved = read(restated(theme, 'calculated'));
    expect(Object.keys(parts).filter((name) => typed[name] === moved[name])).toEqual([]);
    expect(read(theme)).toEqual(typed);
  });
});

const ground = (testId: string): string => getComputedStyle(screen.getByTestId(testId)).backgroundColor;
const press = async (testId: string): Promise<void> => {
  const rest = ground(testId);
  fireEvent.mouseDown(screen.getByTestId(testId));
  await waitFor(() => expect(ground(testId)).not.toBe(rest));
};
const RENDERED: [string, ReactElement, string, boolean][] = [
  ...(['success', 'warning', 'error', 'info'] as const).map((tone): [string, ReactElement, string, boolean] => [`StatusMark.native.tsx, ${tone}`, <StatusMark tone={tone} glyph="!" testID="mark" />, 'mark', false]),
  ['PhoneInput.country.native.tsx, pressed', <PhoneInput copy={PT_BR_PHONE_INPUT_COPY} />, 'country-selector', true],
];

describe.each(MODES)('a rendered wash is the brand as typed, %s', (mode) => {
  afterEach(cleanup);
  it.each(RENDERED)('%s', async (_file, part, testId, pressed) => {
    const paint = async (theme: UiTheme): Promise<string> => {
      cleanup();
      render(<UiProvider theme={theme}>{part}</UiProvider>);
      if (pressed) await press(testId);
      return ground(testId);
    };
    const theme = themeAt(mode);
    const typed = await paint(restated(theme, 'typed'));
    expect(await paint(restated(theme, 'calculated'))).not.toBe(typed);
    expect(await paint(theme)).toBe(typed);
  });
});
