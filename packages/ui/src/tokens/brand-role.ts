import { brandPaint, type FillRole, type FillTheme, solvedPaint, typedOf } from './brand-fill';
import { resolveContrast } from './contrast.core';
import type { DeclaredRole } from './declared-role';
import { isTranslucent } from './hold-contrast';

/**
 * `role` as a brand's, resolved for its theme: `main` as typed, `contrastText` the ink that reads on it, and the `hover`
 * under that ink. The typed role stays beside it, marked `exact`: whoever holds a role on a ground leaves this one's `main` alone.
 * One resolved already is returned as it is. A see-through colour shows its ground, so it says no `solvedAt`: another page asks again.
 */
export const brandRole = <R extends FillRole>(theme: FillTheme, role: R): R & { light: string; dark: string; hover: string; declared: DeclaredRole } => {
  const { brand: min } = resolveContrast(theme.contrast);
  if (solvedPaint(role, min)) return role as ReturnType<typeof brandRole<R>>;
  const typed = typedOf(role);
  const { fill, ink, hover } = brandPaint(theme, role);
  const { light, dark } = typed;
  const to = { main: fill, contrastText: ink, light, dark, hover };
  const solvedAt = [fill, hover].some(isTranslucent) ? undefined : min;
  return { ...role, ...to, declared: { main: fill, contrastText: typed.contrastText, light, dark, inkStated: typed.stated, exact: true, solvedAt, to } };
};
