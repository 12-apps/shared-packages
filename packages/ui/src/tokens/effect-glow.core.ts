/**
 * Glows that were drawn in a FIXED hue rather than the host's primary: MUI's
 * default blue (`Checkbox`, `NavigationMenu`) and the platform's default indigo
 * (`Breadcrumbs`). Kept as they are — moving them onto `palette.primary` would
 * recolour them for every host — and named so that a host can.
 */
export const EFFECT_GLOW = { muiBlue: 'rgb(25, 118, 210)', brandIndigo: 'rgb(99, 102, 241)' } as const;
