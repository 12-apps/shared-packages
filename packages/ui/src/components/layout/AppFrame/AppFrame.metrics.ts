import type { AppFrameBreakpoint, AppFrameSpacing } from './AppFrame.base';

// AppFrame's numbers: spacing units, and px the web reads through the type
// scale and native as dp.

/** The page gutter: 16px on a phone, 24px from `md` up, at the default 8px unit. */
export const APP_FRAME_GUTTER: AppFrameSpacing = { xs: 2, md: 3 };

/** MUI's default breakpoints in px, for the renderer that has no media query. */
export const APP_FRAME_BREAKPOINTS: Record<AppFrameBreakpoint, number> = { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 };

/**
 * THE NARROWEST PHONES (`xxs`, below 375px): the shell's chrome a size smaller,
 * and only there. The bars' targets stay at 40px or more; what shrinks is the
 * glyphs, the padding and the raised action's lift.
 */
export const APP_FRAME_XXS = {
  /** The widest viewport that still gets the small chrome, px. */
  maxWidth: 374,
  /** The bottom bar's height, px: 52 labelled, 44 folded to icons. */
  barHeight: 52,
  compactBarHeight: 44,
  /** The bar's glyphs, px. */
  barGlyph: 20,
  /** The raised action: its size, its lift above the bar and its glyph, px. */
  raisedSize: 44,
  raisedLift: -14,
  raisedGlyph: 24,
  /** The top bar's gap and padding, and its groups' gaps, in spacing units. */
  headerGap: 0.75,
  headerPx: 1.5,
  headerPy: 1,
  headerGroupGap: 0.75,
  headerLastGroupGap: 0.25,
} as const;

/** The layer the bottom bar stands on, over the page's own stacked content (a sticky footer is 1). */
export const APP_FRAME_BAR_LAYER = 2;


/**
 * The custom property `AppFrame.Main` sets on itself from `endRoom`: the room
 * its end edge keeps clear. A page part that bleeds into the gutter reads it
 * (`appFrameEndBleed`), so it ends where the room starts, never under it.
 */
export const APP_FRAME_END_ROOM_VAR = '--app-frame-end-room';

/**
 * The end-side bleed of a band that cancels `gutter` (a CSS length), cut short
 * by Main's end room: `mr` pulls the band out by the gutter beyond the room,
 * and `pr` puts that much back, so its content stays on the page's edge. With
 * no room it is the plain gutter, as before.
 */
export function appFrameEndBleed(gutter: string): { mr: string; pr: string } {
  const beyond = `max(0px, ${gutter} - var(${APP_FRAME_END_ROOM_VAR}, 0px))`;
  return { mr: `calc(-1 * ${beyond})`, pr: beyond };
}

/**
 * The end-side bleed of a band that runs to Main's very edge, under its end
 * room too: `mr` pulls the band out by the larger of `gutter` (a CSS length)
 * and the room, and `pr` puts that much back, so the band's ground reaches the
 * edge while its content stays clear of the room. With no room it is the plain
 * gutter. `Box`'s `bleed="end"` and the DataViews bands write it.
 */
export function appFrameEndBleedUnder(gutter: string): { mr: string; pr: string } {
  const end = `max(${gutter}, var(${APP_FRAME_END_ROOM_VAR}, 0px))`;
  return { mr: `calc(-1 * ${end})`, pr: end };
}

/**
 * The custom property web `AppFrame.Main` sets on itself per breakpoint its
 * `p` sets: its end gutter, the larger of that gutter and its `endRoom`. Unset
 * outside a Main. Native passes the same number through `AppFrameEndGutter`.
 */
export const APP_FRAME_END_GUTTER_VAR = '--app-frame-end-gutter';

/** The attribute web `AppFrame.Main` carries, so a box can tell it sits in one (a portaled layer never does). */
export const APP_FRAME_MAIN_ATTR = 'data-app-frame-main';

/**
 * The selector a rule holds under only inside a web `AppFrame.Main`. `:where()`
 * adds no specificity, so a rule under it wins or loses by its place alone.
 */
export const APP_FRAME_MAIN_SCOPE = `*:where([${APP_FRAME_MAIN_ATTR}]) &`;

/**
 * `Box`'s `bleed="end"` on web: out by the end gutter of the Main it sits in
 * (`APP_FRAME_END_GUTTER_VAR`), to Main's very edge under its end room, and
 * padded back by as much. The rule holds only under a Main's element, so
 * outside one, and in a layer portaled out of it, the box keeps its own `mr`
 * and `pr`, as on native (FUT-9273). Under `APP_FRAME_MAIN_SCOPE` the rule
 * wins by its place: over the box's own spacing, written before it, and under
 * its `below` entries, written after it, and the caller's `sx`, which `Box`
 * repeats under the same scope after it.
 */
export function appFrameMainEndBleed(): Record<string, { mr: string; pr: string }> {
  const end = `var(${APP_FRAME_END_GUTTER_VAR}, 0px)`;
  return { [APP_FRAME_MAIN_SCOPE]: { mr: `calc(-1 * ${end})`, pr: end } };
}
