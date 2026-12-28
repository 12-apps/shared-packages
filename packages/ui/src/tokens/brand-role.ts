import { brandPaint, type FillRole, type FillTheme, typedOf } from './brand-fill';
import type { DeclaredRole } from './declared-role';

/**
 * `role` as a brand's, resolved for its theme: `main` as typed, `contrastText` the ink that reads on it, and the `hover`
 * under that ink. The typed role stays beside it, marked `exact`: whoever holds a role on a ground leaves this one's `main` alone.
 */
export const brandRole = <R extends FillRole>(theme: FillTheme, role: R): R & { light: string; dark: string; hover: string; declared: DeclaredRole } => {
  const typed = typedOf(role);
  const { fill, ink, hover } = brandPaint(theme, role);
  const { light, dark } = typed;
  const to = { main: fill, contrastText: ink, light, dark, hover };
  return { ...role, ...to, declared: { main: fill, contrastText: typed.contrastText, light, dark, inkStated: typed.stated, exact: true, to } };
};
