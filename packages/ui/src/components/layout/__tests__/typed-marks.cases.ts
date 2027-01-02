import { expect } from 'vitest';

import { expectRead, FILLS, groundsOf } from './pointed-parts-contrast.cases';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/**
 * Themes whose every role is stated whole, as a host may: pale on a light page, dark on a dark one. The library holds a seed as it
 * makes the role, so with a seed the typed colour and the drawn one are the same, and a part that draws the first looks right.
 */
const TYPED = {
  light: { main: '#ffd54f', light: '#ffe082', dark: '#ffca28', contrastText: '#3e2723' },
  dark: { main: '#1b2a4a', light: '#24365c', dark: '#111c33', contrastText: '#ffffff' },
} as const;
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;

export const TYPED_THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }].map((contrast) => {
    const palette = Object.fromEntries(ROLES.map((role) => [role, TYPED[mode]]));
    return [`${mode} at ${contrast.text}`, createUiTheme({ mode, contrast, palette })] as const;
  }),
);

/** Where a part stands: the page, and the two filled `Box`es. */
export const PLACES = FILLS.map((fill) => ({ fill, filled: fill !== undefined }));

/** `mark` seen on what lies around the part. */
export const expectSeenAround = (theme: UiTheme, mark: string, around: Element, filled: boolean): void =>
  expectRead(theme, 'nonText', mark, groundsOf(theme, around, filled));

/** `mark` seen on the card's own paper, whatever lies around the card. */
export const expectSeenOnCard = (theme: UiTheme, mark: string): void => expectRead(theme, 'nonText', mark, [theme.palette.background.paper]);

/** The typed colour itself would not pass: without this the cases above say nothing. */
export const expectTypedFails = (theme: UiTheme): void => {
  expect(() => expectSeenOnCard(theme, theme.palette.primary.main)).toThrow();
};
