import { inFormOf } from './color';
import { type DeclaredRole, declaredPair, type Pair, type Shades, statesInk, tintStep } from './declared-role';

/**
 * `role` in the colours calculated for it, with the ones it was typed in kept as `declared`. Each is written in the
 * form its own shade was typed in ({@link inFormOf}), a `hover` in the form of `main`.
 */
export const calculatedRole = <R extends Pair & Shades & { hover?: string; declared?: DeclaredRole }>(role: R, held: Pair & Shades & { hover?: string }): R => {
  const { light, dark } = role;
  const typed: Pair & Shades = {
    ...declaredPair(role),
    ...(light === undefined ? {} : { light: tintStep({ light, declared: role.declared }, 'light') }),
    ...(dark === undefined ? {} : { dark: tintStep({ dark, declared: role.declared }, 'dark') }),
  };
  const written = { ...held };
  for (const key of ['main', 'contrastText', 'light', 'dark', 'hover'] as const) {
    const shade = held[key];
    if (shade !== undefined) written[key] = inFormOf((key === 'hover' ? undefined : typed[key]) ?? typed.main, shade);
  }
  const to = { main: written.main, contrastText: written.contrastText, hover: written.hover, light: written.light ?? light, dark: written.dark ?? dark };
  return { ...role, ...written, declared: { ...typed, inkStated: statesInk(role), to } };
};
