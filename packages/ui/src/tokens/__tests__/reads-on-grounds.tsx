import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { CONTRAST_SETTINGS, pagesOf, settingTheme } from './contrast-settings';
import { exactSeen } from './measure';
import { seenIn } from './seen-in';
import type { UiTheme } from '../theme';

/** What the web and the native run each bring, beside the component itself. */
export interface Renderer {
  Box: React.ComponentType<{ bg?: 'primary'; children?: React.ReactNode }>;
  wrap: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
}

/** Something a component draws: where it is, and, for a mark, the colour it is drawn in and where that stands. */
export type Word = readonly [name: string, element: Element];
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

/** Every word and mark of `scenes` read at the theme's number, in both modes and at both settings: on the page under any brand, and inside a `Box` filled with the brand. */
export const readsOnGrounds = (component: string, { Box, wrap }: Renderer, scenes: Readonly<Record<string, Scene>>): void => {
  const check = ({ words, marks, onData, marksOnData }: Scene, theme: UiTheme, text: number, nonText: number): void => {
    const pages = pagesOf(theme);
    for (const [name, element] of words?.() ?? []) expect(seenIn(element, pages), name).toBeGreaterThanOrEqual(text);
    for (const [name, ink, on] of marks?.() ?? []) expect(seenIn(on, pages, () => ink), name).toBeGreaterThanOrEqual(nonText);
    const bestOn = (element: Element): number => Math.max(...['#fff', '#000'].map((ink) => seenIn(element, pages, () => ink))) - 0.01;
    for (const [name, element] of onData?.() ?? []) expect(seenIn(element, pages), name).toBeGreaterThanOrEqual(Math.min(text, bestOn(element)));
    for (const [name, ink, on] of marksOnData?.() ?? []) expect(seenIn(on, pages, () => ink), name).toBeGreaterThanOrEqual(Math.min(nonText, bestOn(on)));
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
      // On a mid-tone fill neither black nor white makes 7: there a word has to read as well as the better of the two.
      const fill = theme.palette.primary.main;
      const best = Math.max(exactSeen('#fff', fill), exactSeen('#000', fill));
      check(scene, theme, Math.min(text, best) - 0.01, Math.min(nonText, best) - 0.01);
      cleanup();
    });
  });
};
