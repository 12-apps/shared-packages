/**
 * The native `Transition`'s numbers. The web reads them from the MUI theme's
 * `transitions`, which the native theme does not carry: these are MUI's
 * defaults, the values that theme holds.
 */
export const TRANSITION_DURATIONS = { shorter: 200, enteringScreen: 225, standard: 300 } as const;

export const TRANSITION_EASINGS = {
  easeOut: 'cubic-bezier(0.0, 0, 0.2, 1)',
  easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

/** The CSS keywords as the four numbers of their curve. */
export const CSS_EASING_KEYWORDS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

/** MUI `Grow`'s resting scale while out: `scale(0.75, 0.5625)`. */
export const GROW_SCALE_X = 0.75;
export const GROW_SCALE_Y = 0.5625;

/** How far into the way in a slid content turns visible: at once. */
export const SLIDE_SHOWN_AT = 0.001;
