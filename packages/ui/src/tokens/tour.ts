import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { holdContrast, paintedOver } from './hold-contrast';
import { inkFor, nearestHeld } from './ink-for';
import { inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';
import { surroundings } from './notice';

/**
 * THE COLOURS OF A TOUR (`TutorialOverlay`), for both renderers: its card, which lets a little of the page through, the
 * inks on it, its step dots, and the two buttons painted in a celebration.
 */

type TourTheme = Parameters<typeof surroundings>[0] & {
  palette: { primary: { main: string }; success: { main: string }; divider: string; text: { primary: string; secondary: string }; action: { active: string; hover: string } };
};

/** How much of the paper the card keeps, at the start of its sweep and at the end. */
const CARD_PAPER = [0.98, 0.95] as const;
/** The share of its colour the card's hairline keeps. */
const CARD_EDGE = 0.18;
/** The share of the word ink a step still to come is drawn in, before the theme's number is asked. */
const NEXT_DOT = 0.3;
/** What a bare button of the card lays under a pointer. */
const LINK_WASH = 0.04;

/** The black a tour lays over the page, and the white of the ring round its target. */
export const tourScrim = (share: number): string => alpha(ABSOLUTE_INK.black, share);
export const tourSheen = (share: number): string => alpha(ABSOLUTE_INK.white, share);

export interface TourPaint {
  /** The two ends of the card's sweep; a renderer with no gradient paints the first. */
  card: readonly [from: string, to: string];
  edge: string;
  title: string;
  /** The step's text and its count. */
  body: string;
  /** A bare button's label and its glyph. */
  link: string;
  /** A bare icon button. */
  mark: string;
  dots: { done: string; current: string; next: string };
}

/** `dim` is how much black the tour lays over the page: the card stands on the page as it is, dimmed once, or twice round a ringed target. */
export const tourPaint = (theme: TourTheme, dim: number): TourPaint => {
  const { background, divider, primary, success, text, action } = theme.palette;
  const scrim = tourScrim(dim);
  const page = surroundings(theme);
  const once = paintedOver([scrim], page);
  const under = [...page, ...once, ...paintedOver([scrim], once)];
  const card = [alpha(background.paper, CARD_PAPER[0]), alpha(background.paper, CARD_PAPER[1])] as const;
  const held = (ink: string, as?: ContrastLevel, wash?: string): string =>
    inkFor(theme, { ink, as, on: [under, card, ...(wash === undefined ? [] : [[alpha(wash, 0), wash]])] });
  return {
    card,
    edge: alpha(divider, CARD_EDGE),
    title: held(text.primary),
    body: held(text.secondary),
    link: held(primary.main, 'text', alpha(primary.main, LINK_WASH)),
    mark: held(action.active, 'nonText', action.hover),
    dots: { done: held(success.main, 'nonText'), current: held(primary.main, 'nonText'), next: held(alpha(text.primary, NEXT_DOT), 'nonText') },
  };
};

/**
 * A celebration's ends and the one ink of the label on them: the product's ink that reads best on both, and each end as the
 * product typed it, or the nearest shade that ink reads on at the number the theme declares.
 */
export const celebrationPaint = (theme: TourTheme, stops: readonly string[]): { ink: string; fills: readonly string[] } => {
  const { text } = resolveContrast(theme.contrast);
  const ink = nearestHeld(inkOver(stops, LIGHT_TEXT_PRIMARY), stops, text);
  return { ink, fills: stops.map((stop) => holdContrast(stop, [ink], text, ABSOLUTE_INK)) };
};
