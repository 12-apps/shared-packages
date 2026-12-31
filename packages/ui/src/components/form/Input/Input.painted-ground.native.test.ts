/**
 * Inside a filled `Box` every part of a native field reads on the ground it is seen on (FUT-8240): the tint the variant
 * paints, over the fill. No part reads both under the theme's number and under the colour the theme typed for it.
 */
import { describe, expect, it } from 'vitest';

import { adornmentStyle, fieldLook, type FieldState } from './Input.look.native';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const VARIANTS = ['outlined', 'filled', 'glass', 'gradient', 'underline'] as const;
const STATES: Record<string, FieldState> = {
  rest: { focused: false, error: false, disabled: false },
  focused: { focused: true, error: false, disabled: false },
  error: { focused: false, error: true, disabled: false },
  'focused in error': { focused: true, error: true, disabled: false },
  warning: { focused: false, error: false, warning: true, disabled: false },
};

const PAGES: [string, UiTheme][] = (['light', 'dark'] as const).flatMap((mode): [string, UiTheme][] => [
  [`${mode}, solved`, createUiTheme({ mode })],
  [`${mode}, solved from a mid green`, createUiTheme({ brandPalette: solveBrandPalette({ primary: '#2F8F83', mode, contrast: { text: 4.5 } }) })],
  [`${mode}, typed`, createUiTheme({ mode, palette: { primary: '#2F8F83' } })],
]);

/** `ink` against `typed` on one ground, at the number the part is held to. */
const keeps = (ink: string, typed: string, ground: string, number: number): void =>
  expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(Math.min(number, exactSeen(typed, ground)) - 0.005);

/** The edge a field had before any was held. */
const typedEdge = ({ palette }: UiTheme, variant: (typeof VARIANTS)[number], state: FieldState): string | undefined => {
  if (!state.focused && !state.error && !state.warning && variant !== 'gradient') return undefined;
  const role = state.error ? palette.danger : state.warning ? palette.warning : palette.primary;
  return state.focused && (variant === 'gradient' || (variant === 'glass' && state.error)) ? role.dark : role.main;
};

describe.each(PAGES)('a native field in a filled Box, %s', (_name, page) => {
  const fills = [page.palette.primary.main, page.palette.success.main, page.palette.text.primary].map((fill) => paintedOver([fill], [page.palette.background.paper])[0] ?? fill);

  it.each(VARIANTS)('reads every part of the %s one on the ground it paints', (variant) => {
    for (const fill of fills) {
      const theme = wordsAsTyped(page, fill);
      for (const state of Object.values(STATES)) {
        const { box, value, placeholder } = fieldLook(theme, variant, 'md', state);
        const [inside = fill] = box.backgroundColor ? paintedOver([String(box.backgroundColor)], [fill]) : [];
        keeps(String(value.color), page.palette.text.primary, inside, 4.5);
        keeps(placeholder, page.palette.text.secondary, inside, 4.5);
        keeps(String(adornmentStyle(theme, variant, false).color), page.palette.text.secondary, inside, 4.5);
        const typed = typedEdge(page, variant, state);
        for (const side of typed ? [fill, inside] : []) keeps(String(box.borderColor), typed ?? '', side, 3);
      }
    }
  });
});

it('keeps the see-through tint of a disabled gradient field, which its disabled ink was read on', () => {
  const page = createUiTheme({ brandPalette: solveBrandPalette({ primary: '#1B263B', mode: 'light', contrast: { text: 4.5 } }) });
  const look = (disabled: boolean) => fieldLook(page, 'gradient', 'md', { focused: false, error: false, disabled });
  const paper = page.palette.background.paper;
  const seen = (tint: unknown): string => paintedOver([String(tint)], [paper])[0] ?? '';
  const main = createUiTheme({ mode: 'light', palette: { primary: '#1B263B' } });
  const before = seen(fieldLook(main, 'gradient', 'md', { focused: false, error: false, disabled: false }).box.backgroundColor);
  expect(exactSeen(page.palette.text.disabled, seen(look(true).box.backgroundColor))).toBeGreaterThanOrEqual(exactSeen(page.palette.text.disabled, before) - 0.005);
});

describe.each(['page', 'success Box'] as const)('the edge of a focused native gradient field on the %s', (place) => {
  const themes = (['light', 'dark'] as const).flatMap((mode) =>
    ['#1B263B', '#2F8F83', '#00C853', '#FFD600'].flatMap((primary) =>
      [4.5, 7].map((text) => ({ mode, primary, text, page: createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }), contrast: { text } }) })),
    ),
  );

  it.each(themes)('stands out from the fill the field draws: $primary, $mode, $text', ({ page }) => {
    const { background, success } = page.palette;
    const [fill = ''] = paintedOver([success.main], [background.paper]);
    const [theme, ground] = place === 'page' ? [page, background.paper] : [wordsAsTyped(page, fill), fill];
    const { box } = fieldLook(theme, 'gradient', 'md', { focused: true, error: false, disabled: false });
    const [inside = ''] = paintedOver([String(box.backgroundColor)], [ground]);
    expect(exactSeen(String(box.borderColor), inside)).toBeGreaterThanOrEqual(2.995);
  });
});
