/**
 * A PRESSED CHIP KEEPS ITS SLOT (FUT-9086) — split from
 * `data-views-overflow.core` at the file-size gate.
 *
 * Pressing a quick chip applies a filter, so "Limpar" joins the cluster and
 * costs the bar room. The keep-what-fits loop (`splitToFit`) then skipped the
 * chip, now too wide for what was left, and kept a narrower control in its
 * slot: the chip under the operator's finger went to "Mais" and "Data" took
 * its place. A press is not a resize, so the bar must not reshuffle under it.
 *
 * So the chips the bar showed BEFORE the press are held: the bar is settled
 * once with the pressed chips let go, the chips it kept up to the last pressed
 * one are forced inline, and everything else (later chips, pills, ranges) is
 * shed first. The bar then has more on it than its current rung leaves room
 * for, and the ladder takes its next rungs to pay for it — exactly what it does
 * when the window narrows. A chip that was in "Mais" before the press stays
 * there; nothing is held that even the bar's floor (every rung taken) cannot
 * fit.
 */
import { splitToFit, type FitRequest, type FitResult } from "../../utility/Overflow/overflow.base";

import type { OverflowField } from "./data-views-overflow.base";
import { isQuickActive } from "./data-views-overflow-fields";

/** Is this a chip the operator pressed (a `default` chip is the empty field, never a press)? */
function isPressed<T extends Record<string, unknown>>(field: OverflowField<T>, pills: Record<string, string[]>): boolean {
  const quick = field.group === "quick" ? field.quick : undefined;
  return quick !== undefined && quick.default !== true && isQuickActive(quick, pills);
}

/** The pills with every pressed chip let go — the bar as it stood before the press — or `null` with none pressed. */
export function withChipsReleased<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
): Record<string, string[]> | null {
  const pressed = all.filter((field) => isPressed(field, pills));
  if (pressed.length === 0) return null;
  const released = { ...pills };
  for (const field of pressed) if (field.quick) released[field.quick.fieldId] = [];
  return released;
}

/**
 * The chips to hold: those the released bar kept inline, up to and including
 * the last pressed one. Chips stay a prefix of their declared order
 * (`keepChipsInOrder`), so an unpressed chip before a pressed one is held with
 * it; one after it is not, and sheds with the rest.
 */
export function chipsToHold<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  shownBefore: OverflowField<T>[],
  pills: Record<string, string[]>,
): OverflowField<T>[] {
  const shown = new Set(shownBefore.map((field) => field.id));
  const chips = all.filter((field) => field.group === "quick" && !field.pinned && shown.has(field.id));
  let last = -1;
  chips.forEach((chip, index) => {
    if (isPressed(chip, pills)) last = index;
  });
  return chips.slice(0, last + 1);
}

/**
 * `fit` with every held chip inline, when they fit the bar's FLOOR — `floor` is
 * the room the filters have with every rung taken, "Mais" not yet paid. The
 * other candidates share what the held chips leave, in `request.priority`
 * order. `used` may then exceed `request.available`: that is the ladder's cue
 * to take the next rung. Held chips that do not fit even the floor leave `fit`
 * as it was.
 */
export function holdChips<T extends Record<string, unknown>>(
  items: OverflowField<T>[],
  fit: FitResult<OverflowField<T>>,
  held: OverflowField<T>[],
  request: FitRequest<OverflowField<T>> & { floor: number },
): FitResult<OverflowField<T>> {
  if (held.every((chip) => fit.inline.includes(chip))) return fit;
  const heldCost = held.reduce((sum, chip) => sum + request.widthOf(chip), 0);
  const others = items.filter((field) => !held.includes(field));
  // Something else is in "Mais" whenever a held chip was not (that is how it
  // got shed), so the trigger is priced here too.
  if (heldCost + request.overflowCost > request.floor) return fit;
  const rest =
    others.length === 0
      ? { inline: [], overflow: [], used: 0 }
      : splitToFit(others, {
          ...request,
          available: request.available - heldCost,
          priority: (request.priority ?? others).filter((field) => !held.includes(field)),
        });
  return {
    inline: items.filter((field) => held.includes(field) || rest.inline.includes(field)),
    overflow: rest.overflow,
    used: heldCost + rest.used,
  };
}
