import type { UiThemeMode } from './theme';

/**
 * The platform's own seeds. The pair `@12-apps/ui`'s Storybook preview and
 * `@12-apps/app-shell`'s `DEFAULT_THEME_TOKENS` both carry — keep the three in
 * step if the design tokens change.
 *
 * In a module of its own: a page that solves a palette reads them, and must not load the theme builder for them.
 */
export const DEFAULT_BRAND: Record<UiThemeMode, { primary: string; secondary: string }> = {
  light: { primary: '#6366F1', secondary: '#8B5CF6' },
  dark: { primary: '#818CF8', secondary: '#A78BFA' },
};
