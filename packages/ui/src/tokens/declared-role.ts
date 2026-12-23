interface Pair {
  main: string;
  contrastText: string;
}

/** The pair a role was declared with, before the theme's contrast moved it; the role itself where nothing moved. */
export const declaredPair = (role: Pair & { declared?: Pair }): Pair => role.declared ?? role;

/**
 * The colour a role's tints are painted from: the brand as the host typed it. A solid
 * fill moves so that its label reads on it; a wash, a tint or a held ground has no label
 * of its own to serve, and one that moved with the fill came nearer to the text on it.
 */
export const tintOf = (role: { main: string; declared?: { main: string } }): string => role.declared?.main ?? role.main;
