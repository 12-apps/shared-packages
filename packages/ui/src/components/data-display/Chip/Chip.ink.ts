import { heldText, inkOn, type Absolutes } from '../../form/Button/Button.hover';

/** Each theme's inks, by the ink and the wash they were asked for: a theme nobody holds takes its inks with it. */
const inksOf = new WeakMap<object, Map<string, string>>();

/**
 * A soft chip's ink on `wash`, held at 4.5:1 over each of `pages`; both
 * renderers read it (FUT-7781). A chip asks for it once per slot and state on
 * every render, so the answer is worked out once per theme object, ink and wash.
 * `pages` and `absolutes` have to come from `theme` alone: they are not in the key.
 */
export function inkOnWash(theme: object, ink: string, wash: string, pages: () => readonly string[], absolutes: Absolutes): string {
  const inks = inksOf.get(theme) ?? new Map<string, string>();
  inksOf.set(theme, inks);
  const key = `${ink} on ${wash}`;
  const known = inks.get(key);
  if (known !== undefined) return known;
  const held = heldText(ink, () => pages().map((page) => inkOn(wash, page)), absolutes);
  inks.set(key, held);
  return held;
}
