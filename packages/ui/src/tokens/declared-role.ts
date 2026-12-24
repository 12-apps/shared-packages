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
export interface DeclaredRole extends Pair, Shades {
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

/** `role` in the colours calculated for it, with the ones it was typed in kept as `declared`. */
export const calculatedRole = <R extends Pair & Shades & { hover?: string; declared?: DeclaredRole }>(role: R, held: Pair & Shades & { hover?: string }): R => {
  const { light, dark } = role;
  const to = { main: held.main, contrastText: held.contrastText, hover: held.hover, light: held.light ?? light, dark: held.dark ?? dark };
  return {
    ...role,
    ...held,
    declared: {
      ...declaredPair(role),
      ...(light === undefined ? {} : { light: tintStep({ light, declared: role.declared }, 'light') }),
      ...(dark === undefined ? {} : { dark: tintStep({ dark, declared: role.declared }, 'dark') }),
      to,
    },
  };
};
