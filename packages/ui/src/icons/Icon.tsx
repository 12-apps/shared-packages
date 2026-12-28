import SvgIcon from '@mui/material/SvgIcon/index.js';
import * as React from 'react';

import { iconFill } from './icon-color';
import { ICON_LINE, iconGlyph, iconStrokeWidth } from './icon-glyph';
import { ICON_INLINE_DROP, ICON_TEXT_DROP, ICON_TEXT_SCALE, iconSize, type IconBaseProps, type IconByName, type IconGlyphBaseProps } from './Icon.types';
import { parsePx, pxAsDp } from '../components/layout/Box/box-px';
import { resolveTestId } from '../platform/test-id';
import { sxRem } from '../tokens/relative';
import { useUiTheme } from '../provider/use-ui-theme';

interface IconWebProps {
  className?: string;
  style?: React.CSSProperties;
}

export interface IconProps extends IconBaseProps, IconWebProps {}

export interface IconGlyphProps extends IconGlyphBaseProps, IconWebProps {}

type NamedProps = IconByName<IconProps>;
type AnyIconProps = NamedProps | IconGlyphProps;
/** `text` stays in em, so the browser follows the text; `px(N)` is that px; every other size is its px, in rem. */
const sizeSx = (size: AnyIconProps['size'], inline: boolean) => {
  if (size === 'text') return { fontSize: `${ICON_TEXT_SCALE}em`, verticalAlign: `-${ICON_TEXT_DROP}em` };
  const fixed = parsePx(size);
  const drawn = { fontSize: fixed === null ? sxRem(iconSize(pxAsDp(size))) : `${fixed}px` };
  if (!inline) return drawn;
  // The size is not the font size here: `em` stays the text's, so the drop is a part of it.
  return { fontSize: 'inherit', width: drawn.fontSize, height: drawn.fontSize, verticalAlign: `-${ICON_INLINE_DROP}em` };
};

type IconRef = React.RefAttributes<SVGSVGElement>;
type IconStatics = React.ForwardRefExoticComponent<AnyIconProps & IconRef>;

/**
 * Two signatures, `name` LAST: `ComponentProps<typeof Icon>` and
 * `Parameters<typeof Icon>` read only the last one, and hosts take the type of
 * `name` from them to pass it back.
 */
interface IconComponent extends Pick<IconStatics, keyof IconStatics> {
  (props: AnyIconProps & IconRef): React.ReactNode;
  (props: NamedProps & IconRef): React.ReactNode;
}

/**
 * The web `Icon`: MUI's `SvgIcon` drawing the generated path, so a glyph named
 * here is pixel-for-pixel the one `@mui/icons-material` would draw — and the one
 * the native `Icon` draws from the same path data.
 */
export const Icon: IconComponent = React.forwardRef<SVGSVGElement, AnyIconProps>(
  ({ size, inline = false, color, ink, label, className, style, ...rest }, ref) => {
    const theme = useUiTheme();
    const fill = iconFill(theme, color, 'currentColor', ink);
    const glyph = iconGlyph(rest);
    const { name, paths } = glyph;
    const strokeWidth = iconStrokeWidth(glyph, rest.strokeWidth);
    const testId = resolveTestId(rest, `icon-${name}`);

    return (
      <SvgIcon
        ref={ref}
        viewBox="0 0 24 24"
        className={className}
        style={style}
        sx={{ ...sizeSx(size, inline), color: fill }}
        titleAccess={label}
        aria-hidden={label ? undefined : true}
        data-testid={testId}
        data-icon={name}
      >
        {paths.map((d) => (
          <path key={d} d={d} {...(strokeWidth === undefined ? {} : { ...ICON_LINE, stroke: 'currentColor' })} strokeWidth={strokeWidth} />
        ))}
      </SvgIcon>
    );
  },
);

Icon.displayName = 'Icon';
