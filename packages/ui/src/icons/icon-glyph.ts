import type { IconGlyph, IconSource } from './Icon.types';
import { ICON_PATHS } from './paths.generated';

/** The glyph either spelling names: the imported one, or the built-in table's. */
export const iconGlyph = (source: IconSource): IconGlyph =>
  source.glyph ?? { name: source.name, paths: ICON_PATHS[source.name] };

/** How a line glyph's paths are drawn, on both renderers, beside their ink and width. */
export const ICON_LINE = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** The stroke width of a line glyph, in viewBox units: the one asked for or its own; none for a filled glyph. */
export const iconStrokeWidth = (glyph: IconGlyph, asked: number | undefined): number | undefined =>
  glyph.strokeWidth === undefined ? undefined : asked ?? glyph.strokeWidth;
