/**
 * MUI's `palette.common`, which `UiTheme` has no slot for.
 *
 * Here rather than beside each caller because the neumorphic, glass and scrim
 * arithmetic in more than one component mixes from exactly these two, and a
 * per-component copy is a per-component chance to write `#000000`.
 */
export const BLACK = '#000';
export const WHITE = '#fff';
