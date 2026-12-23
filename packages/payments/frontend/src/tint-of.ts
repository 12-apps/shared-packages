/**
 * The colour a wash is laid from: the role as the theme's author typed it. A theme
 * at a high contrast may move a role's `main` so that a label reads on it, and
 * then keeps the typed one in `declared`; a wash carries no such label.
 */
export const tintOf = (role: { main: string; declared?: { main: string } }): string => role.declared?.main ?? role.main;
