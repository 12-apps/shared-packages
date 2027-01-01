import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { CONTRAST_SETTINGS, pagesOf, settingTheme } from './contrast-settings';
import { seenIn } from './seen-in';
import type { UiTheme } from '../theme';

/** What the web and the native run each bring, beside the component itself. */
export interface Renderer {
  Box: React.ComponentType<{ bg?: 'primary'; children?: React.ReactNode }>;
  wrap: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
}

/** Something a component draws: where it is, and, for a mark, the colour it is drawn in and where that stands. A word of a drawing is written in its `ink`, which is no text colour. */
export type Word = readonly [name: string, element: Element, ink?: string];
export type Mark = readonly [name: string, ink: string, standsOn: Element];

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

/** Every word and mark of `scenes` read at the theme's number, in both modes and at both settings: on the page under any brand, and inside a `Box` filled with the brand. */
export const readsOnGrounds = (component: string, { Box, wrap }: Renderer, scenes: Readonly<Record<string, Scene>>): void => {
  const check = ({ words = none, marks = none, onData = none, marksOnData = none }: Scene, theme: UiTheme, text: number, nonText: number, inBox = false): void => {
    const pages = pagesOf(theme);
    /** The number on `element`, or the better of black and white where the ground is too near mid grey for it. */
    const boundOn = (element: Element, number: number, mayMiss: boolean): number =>
      mayMiss ? Math.min(number, Math.max(...['#fff', '#000'].map((ink) => seenIn(element, pages, () => ink)))) - 0.01 : number;
    const readWords = (drawn: readonly Word[], mayMiss: boolean): void => {
      for (const [name, element, ink] of drawn) expect(seenIn(element, pages, ink === undefined ? undefined : () => ink), name).toBeGreaterThanOrEqual(boundOn(element, text, mayMiss));
    };
    const readMarks = (drawn: readonly Mark[], mayMiss: boolean): void => {
      for (const [name, ink, on] of drawn) expect(seenIn(on, pages, () => ink), name).toBeGreaterThanOrEqual(boundOn(on, nonText, mayMiss));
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

    it.each(Object.keys(scenes))('%s reads inside a Box filled with the brand', (name) => {
      const scene = scenes[name]!;
      const theme = settingTheme(mode, text, nonText);
      render(page(theme, <Box bg="primary">{scene.draw(theme)}</Box>));
      check(scene, theme, text, nonText, true);
      cleanup();
    });
  });
};
