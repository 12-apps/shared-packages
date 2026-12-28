import { inFormOf } from './color';

interface Pair {
  main: string;
  contrastText: string;
}

interface Shades {
  light?: string;
  dark?: string;
}

/**
 * What a calculated role keeps of the way it was typed, beside the colours it was calculated `to`.
 * A host that spreads the role and states a colour of its own (`{ ...primary, main }`) carries this
 * along, so a colour is read from here only while the role still paints the one in `to`.
 */
export interface DeclaredRole extends Shades {
  main: string;
  /** Left out where the host stated none and MUI derived it from `main`. */
  contrastText?: string;
  /** Whether the host stated `contrastText`; the package's own default ink is not its word. */
  inkStated?: boolean;
  /** A brand's: its `main` is painted as typed on every ground, and only the ink and the hover are calculated (`./brand-fill`). */
  exact?: boolean;
  to?: Partial<Pair> & Shades & { hover?: string };
}

type Carrying<K extends keyof Pair | keyof Shades> = { [Key in K]: string } & { declared?: { [Key in K]?: string } & { to?: DeclaredRole['to'] } };

/** One colour of a role as typed: the re-stated one where a host re-stated it, the role's own where nothing was calculated. */
const asTyped = <K extends keyof Pair | keyof Shades>(role: Carrying<K>, key: K): string => {
  const { declared } = role;
  const current: string = role[key];
  const to = declared?.to;
  return to && to[key] !== current ? current : ((declared?.[key] as string | undefined) ?? current);
};

/** The pair a role was declared with, before the theme's contrast moved it; the role itself where nothing moved. */
export const declaredPair = (role: Carrying<'main' | 'contrastText'>): Pair => ({
  main: asTyped<'main'>(role, 'main'),
  contrastText: asTyped<'contrastText'>(role, 'contrastText'),
});

/**
 * Whether the ink of `role` is the host's word: told when the role was calculated, or stated over a calculated one since.
 * A role that calculated its `main` alone left its ink to MUI, which is no one's word.
 */
export const statesInk = ({ contrastText, declared }: { contrastText?: string; declared?: DeclaredRole }): boolean =>
  declared?.to?.contrastText !== undefined && declared.to.contrastText !== contrastText ? contrastText !== undefined : (declared?.inkStated ?? false);

/**
 * The colour a role's tints are painted from: the brand as the host typed it. A solid
 * fill moves so that its label reads on it; a wash, a tint or a held ground has no label
 * of its own to serve, and one that moved with the fill came nearer to the text on it.
 */
export const tintOf = (role: Carrying<'main'>): string => asTyped<'main'>(role, 'main');

/** {@link tintOf} for a tint painted from the role's `light` or `dark` step. */
export const tintStep = <K extends keyof Shades>(role: Carrying<K>, step: K): string => asTyped<K>(role, step);

/** A role's `hover`, unless it was calculated for a `main` the host has since re-stated. */
export const hoverOf = ({ main, hover, declared }: { main: string; hover?: string; declared?: { to?: DeclaredRole['to'] } }): string | undefined =>
  declared?.to && declared.to.main !== main && declared.to.hover === hover ? undefined : hover;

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
