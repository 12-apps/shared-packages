import * as React from 'react';

import { GlyphIcon, type IconGlyphProps, type IconWebProps } from './GlyphIcon';
import { iconGlyph } from './icon-glyph';
import type { IconBaseProps, IconByName } from './Icon.types';

export type { IconGlyphProps };

export interface IconProps extends IconBaseProps, IconWebProps {}

type NamedProps = IconByName<IconProps>;
type AnyIconProps = NamedProps | IconGlyphProps;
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
export const Icon: IconComponent = React.forwardRef<SVGSVGElement, AnyIconProps>((props, ref) => (
  <GlyphIcon {...props} ref={ref} name={undefined} glyph={iconGlyph(props)} />
));

Icon.displayName = 'Icon';
