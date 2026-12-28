import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { alpha, blend } from './color';
import { resolveContrast } from './contrast.core';
import { absoluteOver, type MovedGrounds, rgbaValues, washAway, worstRatio } from './hold-contrast';
import { absoluteInk } from './ink';
import { pageAround, surfaceAround } from './page-around';
import { disabledOn } from './palette-role';

/** The stops around `theme`, where any of them is not as typed. */
const movedAround = (theme: Theme): MovedGrounds | undefined => {
  const around = surfaceAround(theme);
  return around?.grounds.some((ground, i) => ground !== around.typedOn[i]) ? around : undefined;
};

const under = (on: readonly string[], fill: string): string[] => on.map((ground) => blend(ground, alpha(fill, 1), rgbaValues(fill)[3] ?? 1));

/**
 * The see-through fill of a glass field: the page's paper, laid at `share`. On the stops of a filled surface that
 * moved, that paper can take the words written there back under their number. It is then laid away from them, and
 * shows as well as the paper did on the stops as typed.
 */
export const glassGround = (theme: Theme, share: number): string => {
  const { background, text: ink } = theme.palette;
  const paper = alpha(background.paper, share);
  const moved = movedAround(theme);
  const { text } = resolveContrast(theme.contrast);
  if (!moved || worstRatio(ink.primary, under(moved.grounds, paper), text) >= text) return paper;
  const wash = washAway(ink.primary, { color: background.paper, share }, { palette: theme.palette, contrast: theme.contrast, heldOn: moved.grounds, typedOn: moved.typedOn }, absoluteInk(theme));
  return alpha(wash.color, wash.share);
};

/** A disabled value on that glass, at rest and hovered: as readable as the page's own was on the stops as typed. */
export const glassDisabled = (theme: Theme, shares: readonly number[]): CSSObject => {
  const [page, moved] = [pageAround(theme), movedAround(theme)];
  if (!page || !moved) return {};
  const heldOn = shares.flatMap((share) => under(moved.grounds, glassGround(theme, share)));
  const typedOn = shares.flatMap((share) => under(moved.typedOn, alpha(page.palette.background.paper, share)));
  const ink = disabledOn({ ...page, heldOn, typedOn }, page.palette.text.disabled, absoluteOver(heldOn, absoluteInk(theme)));
  return { '& .MuiInputBase-input.Mui-disabled': { color: ink, WebkitTextFillColor: ink } };
};
