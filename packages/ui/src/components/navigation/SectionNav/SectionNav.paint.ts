import { controlPaint, type SolidPaint } from '../../../tokens/brand-fill';
import { dimmedInk } from '../../../tokens/dimmed-ink';
import { paintedOver } from '../../../tokens/hold-contrast';
import type { InkLayer } from '../../../tokens/ink-for';
import type { SurfaceKeys } from '../../../tokens/page-around';
import { solidRole } from '../../../tokens/palette-role';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { maybeOver, roleBannerWash, roleMark, roleSelectedMark, roleSelectedWord, roleTyped } from '../../../tokens/role-paint';
import { edgeOnFill, markHere, mutedHere, statedMark, statedWord, wordHere } from '../../../tokens/words-on-fill';
import { ENTRY_WASH, SLOT_PILL } from './SectionNav.metrics';

/** The nav's colours, for both renderers: each is the theme's, held on what the part under it paints on the nav's paper. */

/** What lies under a part of the nav: its paper, and the wash the part may lay there, or always does. */
const onPaper = (theme: RendererTheme, ...wash: InkLayer[]): InkLayer[] => [theme.palette.background.paper, ...wash];

/** The keyboard's ring, inside a part that lies on the nav's paper and lays any of `washes` there. */
export const navRing = (theme: RendererTheme, ...washes: string[]): string =>
  statedMark(theme, roleMark(theme, theme.palette.primary), onPaper(theme, ...(washes.length > 0 ? [washes.flatMap((wash) => maybeOver(wash))] : [])));

/** The muted words and glyphs straight on the nav's paper: a slot at rest, a heading, the way back. */
export const navMuted = (theme: RendererTheme): string => mutedHere(theme, onPaper(theme));

/** The lit slot's pill and the icon in it. */
export const litPill = (theme: RendererTheme): { ground: string; ink: string } => {
  const { primary } = theme.palette;
  const ground = roleBannerWash(primary, SLOT_PILL.litAlpha);
  return { ground, ink: statedMark(theme, roleMark(theme, primary), onPaper(theme, ground)) };
};

/** A device's slot under a press: the ground a pointer lays on the rail's row, and the slot's inks held on it. */
export const pressedSlot = (theme: RendererTheme, inks: { icon: string; label: string }, lit: boolean): { ground: string; icon: string; label: string } => {
  const { hover } = theme.palette.action;
  return {
    ground: hover,
    icon: statedMark(theme, inks.icon, onPaper(theme, hover, ...(lit ? [litPill(theme).ground] : []))),
    label: statedWord(theme, inks.label, onPaper(theme, hover)),
  };
};

/** The quiet count's pill: the selected wash on the paper, one flat colour where both can be read. */
export const quietPill = (theme: RendererTheme): { ground: string; ink: string } => {
  const { action, text } = theme.palette;
  return { ground: paintedOver([action.selected], onPaper(theme).flat()).join(), ink: statedWord(theme, text.primary, onPaper(theme, action.selected)) };
};

/** A row's inks: its word, its icon and its muted words. */
export interface RowInks {
  word: string;
  icon: string;
  muted: string;
}

const rowInks = (theme: RendererTheme, active: boolean, wash: InkLayer): RowInks => {
  const { primary, text } = theme.palette;
  const over = onPaper(theme, wash);
  return {
    word: statedWord(theme, active ? roleSelectedWord(primary) : text.primary, over),
    icon: statedMark(theme, active ? roleSelectedMark(theme, primary) : roleMark(theme, primary), over),
    muted: mutedHere(theme, over),
  };
};

/** A rail row: bare at rest, and washed where it is the present place or under a pointer. */
export const railRow = (theme: RendererTheme, active: boolean): RowInks & { ground: string; hover: string } => {
  const { hover, selected } = theme.palette.action;
  return active
    ? { ...rowInks(theme, true, selected), ground: selected, hover: selected }
    : { ...rowInks(theme, false, maybeOver(hover)), ground: 'transparent', hover };
};

/** An entry of a sheet, which is washed at rest too. */
export const sheetEntry = (theme: RendererTheme, active: boolean): RowInks & { ground: string } => {
  const ground = theme.palette.action[active ? 'selected' : 'hover'];
  return { ...rowInks(theme, active, ground), ground };
};

/** An entry of the create menu: the washes of a selected one, and inks that read on each wash it may lay. */
export const createEntry = (theme: RendererTheme, active: boolean): RowInks & { washes: { selected: string; selectedHover: string }; ring: string } => {
  const { action, primary, text } = theme.palette;
  const washes = { selected: roleTyped(primary, ENTRY_WASH.rest), selectedHover: roleTyped(primary, ENTRY_WASH.hot) };
  const laid = active ? Object.values(washes) : [action.hover, action.focus];
  const wash = active ? laid : laid.flatMap((layer) => maybeOver(layer));
  return { ...rowInks(theme, active, wash), word: statedWord(theme, text.primary, onPaper(theme, wash)), washes, ring: navRing(theme, ...laid) };
};

/** The raised button: the brand as typed and its ink, the line that shows where it ends on a ground that swallows it, and the ring outside it. */
export const raisedPaint = (theme: RendererTheme & SurfaceKeys): SolidPaint & { edge: string | undefined; ring: string } => {
  const { primary } = theme.palette;
  const paint = controlPaint(theme, 'primary', primary);
  return {
    ...paint,
    // The outline the theme solved is the page's: inside a filled Box it may sink into that fill.
    edge: edgeOnFill(theme, paint.ink, paint.fill, false) ?? solidRole(theme, primary).outline ?? undefined,
    ring: markHere(theme, primary),
  };
};

/** The word under the raised button, which stands on what lies around it. A dimmed button still answers a tap, so its word is read too. */
export const raisedCaption = (theme: RendererTheme & SurfaceKeys, { inert, dimmed }: { inert: boolean; dimmed: boolean }): string => {
  if (dimmed) return statedWord(theme, dimmedInk(theme));
  return inert ? theme.palette.text.disabled : wordHere(theme, 'primary');
};
