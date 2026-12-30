import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject } from '@mui/material/styles/index.js';

import { UnmeasuredGround } from './Button.ground.warning';
import { paperWash, type PaperGroundOptions } from './Button.paper';
import { getColorFromTheme } from './Button.styles';
import type { ButtonGround } from './Button.types';

/**
 * The value `Button`'s `ground` takes for a button that brings its own paper:
 * `<Button variant="outline" ground={paperGround()}>`. The outline is filled
 * with the theme's paper, so it is read on the ground its inks are held
 * against wherever it is put, and its hover lays the button's colour over that
 * paper instead of replacing it. Any other variant ignores it.
 */
export const paperGround =
  (options: PaperGroundOptions = {}): ButtonGround =>
  (theme, variant, color) => {
    if (variant !== 'outline') return undefined;
    const tint = alpha(color === 'neutral' ? theme.palette.text.primary : getColorFromTheme(theme, color).main, paperWash(options));
    const backgroundColor = theme.palette.background.paper;
    return {
      // The hover is written last: the outline's own press takes its fill off under a mouse, and this one stays.
      styles: ({ '&:hover': hover, ...own }, over) => ({
        ...own,
        backgroundColor,
        '&:hover': { ...(hover as CSSObject), backgroundColor, backgroundImage: `linear-gradient(${tint}, ${tint})` },
        ...over,
      }),
      // The paper is the ground the outline was already held on: there is nothing to warn of.
      notice: <UnmeasuredGround color={undefined} />,
    };
  };
