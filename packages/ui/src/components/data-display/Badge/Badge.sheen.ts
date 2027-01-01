import type { Theme } from '@mui/material/styles/index.js';

import { SHIMMER } from './Badge.metrics';
import { type BadgeColours, stopsOf } from './Badge.paint';
import { seenOver } from '../../../tokens/hold-contrast';
import { sheenUnder } from '../../../tokens/sheen-under';

/** The colours a badge is filled with where `wash` lies over them. */
export const underSheen = (colours: BadgeColours, wash: string): string[] => seenOver([wash], stopsOf(colours));

/** What a shimmer sweeps over the fill, at its peak. */
export const sheenOf = (theme: Theme, colours: BadgeColours): string => sheenUnder(theme, colours.words, stopsOf(colours), SHIMMER.alpha);
