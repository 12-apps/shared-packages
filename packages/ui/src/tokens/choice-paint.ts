import { alpha } from './color';
import type { FillRole } from './brand-fill';
import { disabledInk, type DisabledTheme } from './disabled-ink';
import { EFFECT_GLOW } from './effect-glow.core';
import { paintedOver } from './hold-contrast';
import { inkFor } from './ink-for';
import { type NoticeTheme, surroundings } from './notice';
import { remember } from './remember';

/**
 * THE COLOURS OF A BOX OR A DOT THAT IS TICKED, FOR BOTH RENDERERS (FUT-8235): the mark in each state, held at the number
 * the theme declares for what is not text on everything that can lie behind it, and the washes under a pointer, which go
 * UNDER the mark and are counted here.
 */

type ChoiceTheme = NoticeTheme & DisabledTheme;

/** The share of its colour each wash keeps; `pressed` is MUI's own ripple. */
const WASH = { hover: 0.1, pressed: 0.3 } as const;
const HALO = { glow: { from: 0.5, to: 0.8 }, pulse: 0.7 } as const;

/** A halo is a blur or a spreading ring round the box: what stands beside it lies on half of its share at most. */
const BESIDE = 0.5;

export interface ChoiceMark {
  rest: string;
  /** Under a pointer, a finger or the keyboard. */
  touched: string;
}

export interface ChoiceColours {
  on: ChoiceMark;
  un: ChoiceMark;
  /** The mark, and the label beside it, while it is off. */
  off: string;
  hover: string;
  /** What the ripple is laid in, and the see-through colour it makes. */
  ripple: string;
  pressed: string;
  /** The keyboard's ring. */
  ring: string;
  spinner: string;
}

const calculated = (theme: ChoiceTheme, role: FillRole, around: readonly string[]): ChoiceColours => {
  const [hover, pressed] = [alpha(role.main, WASH.hover), alpha(role.main, WASH.pressed)];
  const hovered = [...around, ...paintedOver([hover], around)];
  const touched = [...new Set([...hovered, ...paintedOver([pressed], hovered)])];
  const held = (ink: string, on: readonly string[]): string => inkFor(theme, { ink, on: [on], as: 'nonText' });
  const mark = (ink: string): ChoiceMark => ({ rest: held(ink, around), touched: held(ink, touched) });
  const on = mark(role.main);
  return { on, un: mark(theme.palette.text.secondary), off: disabledInk(theme, { on: around }), hover, ripple: role.main, pressed, ring: on.touched, spinner: on.rest };
};

const looks = remember<ChoiceColours>(100);

/** `on` is what lies under the mark, where its part paints something there. */
export const choiceColours = (theme: ChoiceTheme, role: FillRole, on?: readonly string[]): ChoiceColours =>
  looks(JSON.stringify([role, on]), () => calculated(theme, role, on ?? surroundings(theme)), theme);

export interface ChoiceHalo {
  glow: { from: string; to: string };
  pulse: { from: string; to: string };
  /** What the words round the box may stand on. */
  beside: readonly string[];
  /** The label there while the box is off. */
  off: string;
}

/** The two halos of a checkbox, in the hue the host states for them (`theme.uiInk.effectGlow`) or MUI's own blue. */
export const choiceHalo = (theme: ChoiceTheme, hue: string = EFFECT_GLOW.muiBlue): ChoiceHalo => {
  const around = surroundings(theme);
  const beside = [...around, ...paintedOver([alpha(hue, HALO.glow.to * BESIDE)], around)];
  return {
    glow: { from: alpha(hue, HALO.glow.from), to: alpha(hue, HALO.glow.to) },
    pulse: { from: alpha(hue, HALO.pulse), to: alpha(hue, 0) },
    beside,
    off: disabledInk(theme, { on: beside }),
  };
};
