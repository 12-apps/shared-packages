import type { IconGlyph, IconSource } from './Icon.types';
import { ICON_PATHS } from './paths.generated';

/** The glyph either spelling names: the imported one, or the built-in table's. */
export const iconGlyph = (source: IconSource): IconGlyph =>
  source.glyph ?? { name: source.name, paths: ICON_PATHS[source.name] };

/** How a line glyph's paths are drawn, on both renderers. */
interface IconStroke {
  readonly fill: 'none';
  readonly strokeWidth: number;
  readonly strokeLinecap: 'round';
  readonly strokeLinejoin: 'round';
}

/** The stroke of a line glyph, at the width asked for or its own; `null` for a filled one. */
export const iconStroke = (glyph: IconGlyph, strokeWidth: number | undefined): IconStroke | null =>
  glyph.strokeWidth === undefined
    ? null
    : { fill: 'none', strokeWidth: strokeWidth ?? glyph.strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' };
