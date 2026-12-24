/**
 * FUT-8315: the one map between a role's stored level and the panels' word
 * for it. Each way is the other's inverse, and every stored level has a word.
 */
import { describe, expect, it } from 'vitest';

import { LEVEL_OF_PANEL, PANEL_LEVEL, panelLevelOf, type PanelLevel } from '../panel-level';
import type { NetworkRoleLevel } from '../react/network-team/types';
import { ROLE_LEVELS } from '../role-levels';

describe('the panel level map', () => {
  it('every stored level goes to its word and back', () => {
    for (const level of ROLE_LEVELS) expect(LEVEL_OF_PANEL[PANEL_LEVEL[level]]).toBe(level);
  });

  it('every word goes to its stored level and back', () => {
    for (const word of Object.keys(LEVEL_OF_PANEL) as PanelLevel[]) expect(PANEL_LEVEL[LEVEL_OF_PANEL[word]]).toBe(word);
  });

  it('a level the panels do not know is no word', () => {
    expect(panelLevelOf('every_store')).toBe('stores');
    expect(panelLevelOf('everywhere')).toBeNull();
  });

  it("the panel's word is react's level, both ways", () => {
    const toReact = (word: PanelLevel): NetworkRoleLevel => word;
    const fromReact = (word: NetworkRoleLevel): PanelLevel => word;
    expect(fromReact(toReact('store'))).toBe('store');
  });
});
