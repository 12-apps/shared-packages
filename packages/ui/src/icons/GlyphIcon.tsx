import type { Theme } from '@mui/material/styles/index.js';
import SvgIcon from '@mui/material/SvgIcon/index.js';
import * as React from 'react';

import { iconFill } from './icon-color';
import { ICON_LINE, iconCircles, iconPress, iconStrokeWidth, iconViewBox } from './icon-line';
import { ICON_INLINE_DROP, ICON_TEXT_DROP, ICON_TEXT_SCALE, iconSize, type IconGlyphBaseProps } from './Icon.types';
import { parsePx, pxAsDp } from '../components/layout/Box/box-px';
import { lengthCss } from '../components/layout/Box/box-px-css';
import { resolveTestId } from '../platform/test-id';
import { useUiTheme } from '../provider/use-ui-theme';

export interface IconWebProps {
  className?: string;
  style?: React.CSSProperties;
}

export interface IconGlyphProps extends IconGlyphBaseProps, IconWebProps {}

/** `text` stays in em, so the browser follows the text; `px(N)` is that px; every other size is its px, in rem. */
const sizeSx = (size: IconGlyphProps['size'], inline: boolean) => {
  if (size === 'text') return { fontSize: `${ICON_TEXT_SCALE}em`, verticalAlign: `-${ICON_TEXT_DROP}em` };
  const fixed = parsePx(size);
  const length = fixed === null ? iconSize(pxAsDp(size)) : (`px(${fixed})` as const);
  const drawn = { fontSize: (theme: Theme) => lengthCss(theme, length) };
  if (!inline) return drawn;
  // The size is not the font size here: `em` stays the text's, so the drop is a part of it.
  return { fontSize: 'inherit', width: drawn.fontSize, height: drawn.fontSize, verticalAlign: `-${ICON_INLINE_DROP}em` };
};

function GlyphShapes({ glyph, strokeWidth }: Pick<IconGlyphProps, 'glyph' | 'strokeWidth'>): React.JSX.Element {
  const line = strokeWidth === undefined ? {} : { ...ICON_LINE, stroke: 'currentColor' };
  return (
    <>
      {iconCircles(glyph).map((circle, index) => (
        <circle key={index} {...circle} {...line} strokeWidth={strokeWidth} />
      ))}
      {glyph.paths.map((d) => (
        <path key={d} d={d} {...line} strokeWidth={strokeWidth} />
      ))}
    </>
  );
}

/**
 * `<Icon glyph>` alone: MUI's `SvgIcon` drawing the glyph it is handed. It knows
 * no glyph by name, so a page that draws only its own never loads the built-in
 * table, which every importer of `Icon` does.
 */
export const GlyphIcon = React.forwardRef<SVGSVGElement, IconGlyphProps>(
  ({ glyph, size, inline = false, color, ink, label, hoverTitle = true, className, style, ...rest }, ref) => {
    const theme = useUiTheme();
    const fill = iconFill(theme, color, 'currentColor', ink);
    const { name } = glyph;
    // With a name of its own, the browser would read the <title> as a description: the same words twice.
    const description = label && hoverTitle ? '' : undefined;
    const testId = resolveTestId(rest, `icon-${name}`);

    return (
      <SvgIcon
        ref={ref}
        viewBox={iconViewBox(glyph)}
        className={className}
        style={style}
        sx={{ ...sizeSx(size, inline), color: fill, ...iconPress(glyph, label) }}
        titleAccess={hoverTitle ? label : undefined}
        role={label ? 'img' : undefined}
        aria-label={label || undefined}
        aria-description={description}
        aria-hidden={label ? undefined : true}
        data-testid={testId}
        data-icon={name}
      >
        <GlyphShapes glyph={glyph} strokeWidth={iconStrokeWidth(glyph, rest.strokeWidth)} />
      </SvgIcon>
    );
  },
);

GlyphIcon.displayName = 'GlyphIcon';
