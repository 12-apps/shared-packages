import type { IconGlyph, IconSource } from './Icon.types';
import { ICON_PATHS } from './paths.generated';

/** The glyph either spelling names: the imported one, or the built-in table's. */
export const iconGlyph = (source: IconSource): IconGlyph =>
  source.glyph ?? { name: source.name, paths: ICON_PATHS[source.name] };
