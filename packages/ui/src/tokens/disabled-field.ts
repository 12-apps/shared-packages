import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { paintedOver, rgbaValues, stepUntilHeld, worstRatio } from './hold-contrast';
import type { InkTheme } from './ink-for';
import { groundPainted } from './painted-ground';
import { remember } from './remember';

/** What a disabled field lies on inside a filled `Box`: the tint of the theme, and the one its other states gave way to, which are the same anywhere else. */
export interface DisabledGround {
  own: readonly string[];
  given: readonly string[];
}

interface DisabledWord {
  /** A label, half on the fill around. */
  straddles?: boolean;
  as?: ContrastLevel;
}

type DisabledTheme = InkTheme & { palette: { text: { secondary: string; disabled: string }; action: { active: string; disabled: string } } };

const same = ({ own, given }: DisabledGround): boolean => own.join() === given.join();

const SHARES = Array.from({ length: 50 }, (_, step) => (step + 1) / 50);

const inks = remember<string>(500);

/** What the ink read before is a floor, and `worstRatio` answers the lower of two readings: a screen may show this much more of a low ratio at most. */
const PIXELS = 1.015;

/** `ink` moved until it reads on `given` what it read on `own`, the number of the theme at most, and a label or an edge on the fill around too: its nearest shade, else the faintest absolute. Nothing where none does. */
const readingAsBefore = (theme: InkTheme, ink: string, ground: DisabledGround, { straddles, as = 'text' }: DisabledWord): string =>
  inks(
    JSON.stringify([ink, ground, straddles, as]),
    () => {
      const min = resolveContrast(theme.contrast)[as];
      const floorOn = (under: readonly string[]): number => Math.min(min, worstRatio(ink, under, min));
      const around = groundPainted(theme);
      const [before, now] = [paintedOver(ground.own, around), paintedOver(ground.given, around)];
      // Stop by stop: a word over the better end of a gradient would lose there what the other end never had.
      const stops = before.length === now.length ? now.map((under, stop) => ({ under: [under], floor: floorOn(before.slice(stop, stop + 1)) * PIXELS })) : [];
      const halves = [{ under: now, floor: floorOn(before) * PIXELS }, ...stops, ...(straddles ? [{ under: around, floor: floorOn(around) }] : [])];
      /** 1 where `shade` reads all it has to on each half. */
      const kept = (shade: string): number => Math.min(...halves.map(({ under, floor }) => worstRatio(shade, under, min) / floor));
      const near = stepUntilHeld(ink, kept, 1, ABSOLUTE_INK);
      if (kept(near) >= 1) return near;
      const typed = rgbaValues(ink)[3] ?? 1;
      const absolutes = SHARES.filter((share) => share > typed).flatMap((share) => [ABSOLUTE_INK.white, ABSOLUTE_INK.black].map((absolute) => alpha(absolute, share)));
      return absolutes.find((shade) => kept(shade) >= 1) ?? '';
    },
    theme,
  );

/**
 * THE TINT OF A DISABLED FIELD (FUT-8240): the one its rest state gave way to, so that it does not stand out among the
 * fields one can use, as long as every disabled ink of the theme can read there what it read on the theme's own tint.
 * Where one cannot, the theme's own tint stays.
 * Apart from `./disabled-ink`: that puts a control's label between two ratios of the theme, and its upper one could lower
 * the inks of a field that read higher today.
 */
export const disabledFieldTints = (theme: DisabledTheme, ground: DisabledGround): readonly string[] => {
  const { text, action } = theme.palette;
  const words: [string, DisabledWord][] = [[text.disabled, { straddles: true }], [text.disabled, {}], [text.secondary, {}], [action.active, {}], [action.disabled, { as: 'nonText', straddles: true }]];
  return same(ground) || words.every(([ink, word]) => readingAsBefore(theme, ink, ground, word)) ? ground.given : ground.own;
};

/** `ink` of a disabled field on {@link disabledFieldTints}: itself wherever the field keeps the tint of the theme. */
export const disabledFieldInk = (theme: DisabledTheme, ink: string, ground: DisabledGround, word: DisabledWord = {}): string =>
  same(ground) || disabledFieldTints(theme, ground) === ground.own ? ink : readingAsBefore(theme, ink, ground, word) || ink;
