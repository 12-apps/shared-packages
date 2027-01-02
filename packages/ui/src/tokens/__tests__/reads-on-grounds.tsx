import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { CONTRAST_SETTINGS, pagesOf, settingTheme } from './contrast-settings';
import { channelShift, exactSeen } from './measure';
import { groundsSeen, seenIn } from './seen-in';
import { wordsAsTyped } from '../../components/layout/Box/box-colors';
import { solveBrandPalette } from '../brand-palette.js';
import { alpha } from '../color';
import { paintedOver } from '../hold-contrast';
import { onWash, type SurfaceKeys } from '../page-around';
import { createUiTheme, type UiTheme } from '../theme';

/** A `Box` that is no page: filled with a role, or washed with one. */
export interface BoxGround {
  bg?: 'primary' | 'danger' | 'inverse';
  tint?: { color: 'primary' | 'danger'; alpha: number };
}

/** Each of them, and what it is called. */
export const BOXES: readonly (readonly [name: string, ground: BoxGround])[] = [
  ['filled with the brand', { bg: 'primary' }],
  ['filled with danger', { bg: 'danger' }],
  ['filled with the body ink', { bg: 'inverse' }],
  ['tinted with the brand', { tint: { color: 'primary', alpha: 0.16 } }],
  ['tinted with danger', { tint: { color: 'danger', alpha: 0.24 } }],
];

/** What the web and the native run each bring, beside the component itself. */
export interface Renderer {
  Box: React.ComponentType<BoxGround & { children?: React.ReactNode }>;
  wrap: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
}

/** Something a component draws: where it is, and, for a mark, the colour it is drawn in and where that stands. A word of a drawing is written in its `ink`, which is no text colour. */
export type Word = readonly [name: string, element: Element, ink?: string];
/** `alsoOn`: another ground the same ink stands on, so that one shade has to answer for both. */
export type Mark = readonly [name: string, ink: string, standsOn: Element, alsoOn?: Element];

interface Scene {
  draw: (theme: UiTheme) => React.ReactNode;
  words?: () => readonly Word[];
  marks?: () => readonly Mark[];
  /** As {@link Scene.onData}, for marks. */
  marksOnData?: () => readonly Mark[];
  /** Words on a colour the data brings, which may be too near mid grey for the number: there, as well as the better of black and white. */
  onData?: () => readonly Word[];
}

/** Brands that read as a word on neither page, on the light one alone, on the dark one alone, and a mid grey. */
const BRANDS = [undefined, '#f2c94c', '#1565c0', '#90caf9', '#777777'];

const none = (): [] => [];

/** Every word and mark of `scenes` read at the theme's number, in both modes and at both settings: on the page under any brand, and inside a `Box` filled or tinted with a role. */
export const readsOnGrounds = (component: string, { Box, wrap }: Renderer, scenes: Readonly<Record<string, Scene>>): void => {
  const check = ({ words = none, marks = none, onData = none, marksOnData = none }: Scene, theme: UiTheme, text: number, nonText: number, inBox = false): void => {
    const pages = pagesOf(theme);
    /** The number on `element`, or the better of black and white where the ground is too near mid grey for it. `also` is the other ground the same ink is on. */
    const boundOn = (element: Element, number: number, mayMiss: boolean, also = element): number =>
      mayMiss ? Math.min(number, Math.max(...['#fff', '#000'].map((ink) => Math.min(seenIn(element, pages, () => ink), seenIn(also, pages, () => ink))))) - 0.01 : number;
    const readWords = (drawn: readonly Word[], mayMiss: boolean): void => {
      for (const [name, element, ink] of drawn) expect(seenIn(element, pages, ink === undefined ? undefined : () => ink), name).toBeGreaterThanOrEqual(boundOn(element, text, mayMiss));
    };
    const readMarks = (drawn: readonly Mark[], mayMiss: boolean): void => {
      for (const [name, ink, on, also] of drawn) expect(seenIn(on, pages, () => ink), name).toBeGreaterThanOrEqual(boundOn(on, nonText, mayMiss, also));
    };
    // The fill of a Box may be such a ground too, and what stands in it lets it through.
    readWords(words(), inBox);
    readMarks(marks(), inBox);
    readWords(onData(), true);
    readMarks(marksOnData(), true);
  };
  describe.each(CONTRAST_SETTINGS)(`${component}, %s, words at %s and marks at %s`, (mode, text, nonText) => {
    /** As a page's own baseline does, whose ink the words that name none inherit. */
    const page = (theme: UiTheme, children: React.ReactNode) => <div style={{ color: theme.palette.text.primary }}>{wrap(theme, children)}</div>;

    it.each(Object.keys(scenes).flatMap((scene) => BRANDS.map((brand) => [scene, brand] as const)))('%s reads on the page with the brand %s', (name, brand) => {
      const scene = scenes[name]!;
      const theme = settingTheme(mode, text, nonText, brand);
      render(page(theme, scene.draw(theme)));
      check(scene, theme, text, nonText);
      cleanup();
    });

    it.each(Object.keys(scenes).flatMap((scene) => BOXES.map(([box, ground]) => [scene, box, ground] as const)))('%s reads inside a Box %s', (name, _, ground) => {
      const scene = scenes[name]!;
      const theme = settingTheme(mode, text, nonText);
      render(page(theme, <Box {...ground}>{scene.draw(theme)}</Box>));
      check(scene, theme, text, nonText, ground.bg !== undefined);
      cleanup();
    });
  });
};

/** The theme a part reads inside a `Box` tinted with `wash`. */
const inTint = (theme: UiTheme, wash: string): UiTheme => onWash<UiTheme & SurfaceKeys>(theme, wash);

/** What a row that washes itself under a pointer or a press stands on: each ground, and the theme a part reads there. */
const washGrounds = (theme: UiTheme): (readonly [name: string, inside: UiTheme, under: readonly string[]])[] => {
  const pages = pagesOf(theme);
  const { primary, danger } = theme.palette;
  return [
    ['the page', theme, pages],
    ['a Box filled with the brand', wordsAsTyped(theme, primary.main), [primary.main]],
    ['a Box filled with danger', wordsAsTyped(theme, danger.main), [danger.main]],
    ...[alpha(primary.main, 0.16), alpha(danger.main, 0.24)].map((wash) => [`a Box tinted ${wash}`, inTint(theme, wash), pages.flatMap((page) => paintedOver([wash], [page]))] as const),
  ];
};

/** Every word of a row, read on the wash the row lays under it: at the theme's number, or at the better of black and white on the bare fill of a `Box`. */
export const readsOnWashes = (component: string, drawn: (theme: UiTheme) => readonly (readonly [name: string, word: string, wash: string])[]): void => {
  describe.each(CONTRAST_SETTINGS)(`${component} under a pointer, %s, words at %s`, (mode, text, nonText) => {
    it.each(washGrounds(settingTheme(mode, text, nonText)))('reads on %s', (_, inside, under) => {
      const atRest = Math.max(...['#fff', '#000'].map((ink) => Math.min(...under.map((ground) => exactSeen(ink, ground)))));
      for (const [name, word, wash] of drawn(inside))
        for (const ground of under) expect(exactSeen(word, paintedOver([wash], [ground])[0]!), name).toBeGreaterThanOrEqual(Math.min(text, atRest) - 0.01);
    });
  });
};

/** The least a wash moves some channel of what it lies on, 0-255: under it the eye finds no edge. */
const SHOWS = 5;
/** A solved palette states its washes opaque, mixed over the page and the card at these shares: a `Box` tinted alike is that very colour. */
const ALIKE = [0.12, 0.16, 0.24];
const SOLVED = (['light', 'dark'] as const).flatMap((mode) => ['#6366f1', '#f2c94c', '#1565c0', '#2e7d32'].map((brand) => [mode, brand] as const));
const TINTS = (['primary', 'danger'] as const).flatMap((color) => ALIKE.map((share) => [color, share] as const));

/** Something that tells a part by a wash alone: where it is drawn, or the wash itself where only a pointer brings it. */
interface Washed {
  draw: () => React.ReactNode;
  drawn: () => readonly Word[];
  /** What is written on the washes drawn. */
  words: () => readonly Word[];
  under: (theme: UiTheme) => readonly (readonly [name: string, word: string, wash: string])[];
}

/** Every wash of a component, under a solved brand inside a `Box` tinted with that brand or with danger: it still shows, and its words still read. */
export const washesShowOnTints = (component: string, { Box, wrap }: Renderer, { draw, drawn, words, under }: Washed): void => {
  describe.each(SOLVED)(`${component} in a tinted Box, %s, under the solved brand %s`, (mode, brand) => {
    const theme = createUiTheme({ brandPalette: solveBrandPalette({ mode, primary: brand }) });
    const pages = pagesOf(theme);
    it.each(TINTS)('shows its washes on %s at %s', (color, share) => {
      render(wrap(theme, <Box tint={{ color, alpha: share }}>{draw()}</Box>));
      for (const [name, element] of drawn()) {
        const behind = groundsSeen(element.parentElement!, pages);
        groundsSeen(element, pages).forEach((ground, index) => expect(channelShift(ground, behind[index]!), name).toBeGreaterThanOrEqual(SHOWS));
      }
      for (const [name, element] of words()) expect(seenIn(element, pages), name).toBeGreaterThanOrEqual(4.5);
      cleanup();
      const wash = alpha(theme.palette[color].main, share);
      for (const [name, word, own] of under(inTint(theme, wash)))
        for (const ground of pages.flatMap((page) => paintedOver([wash], [page]))) {
          const washed = paintedOver([own], [ground])[0]!;
          expect(channelShift(washed, ground), name).toBeGreaterThanOrEqual(SHOWS);
          expect(exactSeen(word, washed), name).toBeGreaterThanOrEqual(4.49);
        }
    });
  });
};
