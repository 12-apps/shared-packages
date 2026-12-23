import type { Theme } from '@12-apps/ui/mui/styles';
import { inkFor } from '@12-apps/ui/tokens';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'error', 'info'] as const;

/**
 * `theme` with every role's `ink` filled in: the role as a word on the page and
 * the paper, at the contrast the theme declares, as `createUiTheme` fills it for
 * the native renderer.
 *
 * It takes the BUILT theme, because the grounds a host leaves out are MUI's own.
 */
export function withRoleInks(theme: Theme): Theme {
  for (const role of ROLES) {
    theme.palette[role] = { ...theme.palette[role], ink: inkFor(theme, { ink: role === 'error' ? 'danger' : role }) };
  }
  return theme;
}
