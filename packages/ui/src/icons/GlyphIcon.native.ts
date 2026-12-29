import type * as React from 'react';

import { Icon, type IconGlyphProps } from './Icon.native';

export type { IconGlyphProps };

/** The native `Icon`, typed for its `glyph` form alone, so everything that knows an `Icon` knows this one. */
export const GlyphIcon: (props: IconGlyphProps) => React.JSX.Element = Icon;
