export interface Pair {
  main: string;
  contrastText: string;
}

export interface Shades {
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
  /**
   * A brand's: its `main` is painted as typed on every ground, and only the ink and the hover are calculated (`./brand-fill`).
   * `solved` is a status of a solved palette, painted as it is while it still has the `main` and the ink it was solved with.
   */
  exact?: boolean | 'solved';
  /** The number its ink was calculated at, where the answer is the same on every ground: a role still in `to` is then read, and nothing is calculated. */
  solvedAt?: number;
  to?: Partial<Pair> & Shades & { hover?: string };
}

type Carrying<K extends keyof Pair | keyof Shades> = { [Key in K]: string } & { declared?: { [Key in K]?: string } & { to?: DeclaredRole['to'] } };

/** One colour of a role as typed: the re-stated one where a host re-stated it, the role's own where nothing was calculated. */
const asTyped = <K extends keyof Pair | keyof Shades>(role: Carrying<K>, key: K): string => {
  const { declared } = role;
  const current: string = role[key];
  const to = declared?.to;
  return to && current != null && to[key] !== current ? current : ((declared?.[key] as string | undefined) ?? current);
};

/** The pair a role was declared with, before the theme's contrast moved it; the role itself where nothing moved. */
export const declaredPair = (role: Carrying<'main' | 'contrastText'>): Pair => ({
  main: asTyped<'main'>(role, 'main'),
  contrastText: asTyped<'contrastText'>(role, 'contrastText'),
});

/**
 * Whether the ink of `role` is the host's word: told when the role was calculated, or stated over a calculated one since.
 * One stated as null is no word, and the role stays as it was calculated.
 * A role that calculated its `main` alone left its ink to MUI, which is no one's word.
 */
export const statesInk = ({ contrastText, declared }: { contrastText?: string; declared?: DeclaredRole }): boolean =>
  contrastText != null && declared?.to?.contrastText !== undefined && declared.to.contrastText !== contrastText
    ? true
    : (declared?.inkStated ?? false);

/** The ink of a seed: the one it states, else the one its role was calculated with, else `derived`. */
export const inkOfSeed = (ink: string | null | undefined, declared: DeclaredRole | undefined, derived: string): string => ink ?? declared?.to?.contrastText ?? derived;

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
