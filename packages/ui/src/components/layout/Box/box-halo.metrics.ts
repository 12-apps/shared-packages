/**
 * `breathingHalo`: the ring breathes between `rest` and `peak` and back once
 * every `durationMs`, each half eased in and out. Both ends stay visible, so it
 * never flashes. `still` is the ring of a person who asked for less motion.
 * The spreads are design px: the web writes them through the theme's type scale.
 */
export const BOX_HALO = {
  durationMs: 1600,
  rest: { spread: 2, alpha: 0.15 },
  peak: { spread: 5, alpha: 0.45 },
  still: { spread: 3, alpha: 0.35 },
} as const;
