import { createTheme } from '@mui/material/styles/index.js';
import { vi } from 'vitest';

import { paintedOver } from '../../../tokens/hold-contrast';
import { ANY_SEED, type Drawn, heldForAnySeed, type Setting } from '../../../tokens/__tests__/any-seed';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { roleSelectedWord, roleWord } from '../../../tokens/role-paint';
import { withStepInk } from '../../../tokens/role-step';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { countBadgeStyle } from '../../feedback/SequenceResolver/SequenceResolver.look.native';
import { defaultGlyphColor } from '../../utility/AnimatedIcon/AnimatedIcon.base';
import { iconBoxStyle } from '../ErrorState/ErrorState.native';
import { progressPaint } from '../Progress/Progress.paint';
import { deltaToneColor } from '../StatCard/stat-card-delta';
import { changeWordStyle, focusRingLook, markerLook } from '../StepCardList/StepCardList.native';

/** By its whole name: `brand-palette.native.ts` re-exports `./brand-palette`, which this suite resolves to that file itself. */
const { solveBrandPalette } = await vi.importActual<typeof import('../../../tokens/brand-palette')>('../../../tokens/brand-palette.ts');

/** Two hundred brands: solving a palette for each of the thousand, six times over, is slow. */
const SEEDS = ANY_SEED.slice(0, 200);

const groundsOf = ({ palette: { background } }: UiTheme): string[] => [background.default, background.paper];

/** A step's card: its paper, and the one MUI lightens by night, at rest and hovered. */
const cardOf = (theme: UiTheme): string[] => {
  const { paper } = theme.palette.background;
  const papers = [paper, raisedEdgeColor(paper, theme.palette.mode === 'dark' ? 1 : 0)];
  return [...papers, ...paintedOver([theme.palette.action.hover], papers)];
};

/** Every word and mark the family paints in a role, with what lies under it. */
const drawnIn = (theme: UiTheme): Drawn[] => {
  const page = groundsOf(theme);
  const card = cardOf(theme);
  const { primary, danger } = theme.palette;
  const done = markerLook(theme, 'done');
  const { fill, run } = progressPaint(theme, primary);
  const end = /, (#[0-9a-f]{6}|rgba?\([^)]*\)) 100%/i.exec(run)?.[1] ?? fill;
  const badge = countBadgeStyle(theme);
  return [
    { what: 'the check of a done step', ink: done.ink, on: [String(done.circle.backgroundColor)] },
    { what: 'the number of the current step', ink: markerLook(theme, 'current').ink, on: card },
    { what: 'the ring of the current step', ink: String(markerLook(theme, 'current').circle.borderColor), on: card, as: 'nonText' },
    { what: 'the number of a wrong step', ink: markerLook(theme, 'invalid').ink, on: card },
    { what: 'the ring of a wrong step', ink: String(markerLook(theme, 'invalid').circle.borderColor), on: card, as: 'nonText' },
    { what: 'the change word', ink: String(changeWordStyle(theme, false).color), on: card },
    { what: 'the focus line', ink: String(focusRingLook(theme, true).outlineColor), on: card, as: 'nonText' },
    { what: 'the bar', ink: fill, on: page, as: 'nonText' },
    { what: 'the end of the bar', ink: end, on: page, as: 'nonText' },
    { what: 'the count', ink: String(badge.text.color), on: [String(badge.box.backgroundColor)] },
    { what: 'a falling number', ink: deltaToneColor('negative', theme), on: page },
    { what: 'a rising number', ink: deltaToneColor('positive', theme), on: page },
    { what: 'the animated glyph', ink: defaultGlyphColor({}, theme), on: page, as: 'nonText' },
    { what: 'the glyph of an error', ink: danger.mark ?? danger.main, on: paintedOver([String(iconBoxStyle(theme, 'error').backgroundColor)], page), as: 'nonText' },
  ];
};

const solvedFor = (primary: string, { mode, contrast }: Setting): UiTheme =>
  createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { ...contrast, brand: contrast.text } }) });

heldForAnySeed('the words and marks of cards and states (FUT-8236)', (seed, setting) => drawnIn(solvedFor(seed, setting)), SEEDS);

/** A host that hands in a plain MUI theme: no role has a word of its own. */
heldForAnySeed('a word in a role of a theme that solved none (FUT-8236)', (seed, { mode, page, paper, contrast }) => {
  const theme = { ...createTheme({ palette: { mode, primary: { main: seed }, background: { default: page, paper } } }), contrast };
  const primary = withStepInk(theme, theme.palette.primary);
  const on = [page, paper, ...paintedOver([theme.palette.action.hover], [page, paper])];
  return [{ what: 'the step', ink: roleWord(primary), on }, { what: 'the step on a hovered row', ink: roleSelectedWord(primary), on }];
}, SEEDS);
