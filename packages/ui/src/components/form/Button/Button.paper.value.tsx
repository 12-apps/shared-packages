import type { CSSObject } from '@mui/material/styles/index.js';

import { UnmeasuredGround } from './Button.ground.warning';
import { paperWash, type PaperGroundOptions } from './Button.paper';
import { getColorFromTheme } from './Button.styles';
import type { ButtonGround } from './Button.types';
import { offStyles, variantStyles } from './Button.variants';
import { backOnPage } from '../../../tokens/page-around';
import { washLayer } from '../../../tokens/washed-paper';

/**
 * The value `Button`'s `ground` takes for a button that brings its own paper:
 * `<Button variant="outline" ground={paperGround()}>`. The outline is filled
 * with the theme's paper and takes the inks it has on the page, whatever fill
 * lies around it, and its hover lays the button's colour over that paper
 * instead of replacing it. Any other variant ignores it.
 */
export const paperGround =
  (options: PaperGroundOptions = {}): ButtonGround =>
  (around, variant, color) => {
    if (variant !== 'outline') return undefined;
    // Inside a filled Box or a gradient Card the theme's inks are held on that fill, and this label never stands on it.
    const theme = backOnPage(around);
    const palette = getColorFromTheme(theme, color);
    const tint = color === 'neutral' ? theme.palette.text.primary : palette.main;
    const backgroundColor = theme.palette.background.paper;
    const { '&:hover': litInks, ...inks } = variantStyles(theme, variant, palette, color);
    return {
      // The hover is written last: the outline's own press takes its fill off under a mouse, and this one stays.
      styles: ({ '&:hover': hover, ...own }, over) => ({
        ...own,
        ...inks,
        backgroundColor,
        ...('&.Mui-disabled' in own ? { '&.Mui-disabled': offStyles(theme, variant, palette, color, backgroundColor) } : {}),
        '&:hover': { ...(hover as CSSObject), ...(litInks as CSSObject), backgroundColor, backgroundImage: washLayer(tint, paperWash(options)) },
        ...over,
      }),
      // The paper is the ground the outline was already held on: there is nothing to warn of.
      notice: <UnmeasuredGround color={undefined} />,
    };
  };
