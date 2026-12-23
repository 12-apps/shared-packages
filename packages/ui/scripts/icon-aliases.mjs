import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Shipped name -> the @mui/icons-material module it is read from, for a glyph
 * whose MUI name the vocabulary-portability gate refuses in shipped source
 * (`restaurant` is a domain noun). Every other glyph ships under its MUI name.
 */
const ALIASES = { ForkKnife: 'Restaurant' };

/**
 * The aliases, once they are safe to use: no MUI name behind one is `listed`
 * for shipping too, and MUI (its modules are in `muiDir`) has no icon of its
 * own under a shipped name. The generator gets them only from here, so it
 * cannot draw an aliased glyph without both checks.
 */
export function checkedAliases(listed, muiDir, aliases = ALIASES) {
  for (const [shipped, muiName] of Object.entries(aliases)) {
    if (listed.includes(muiName)) {
      throw new Error(`generate-icon-paths: ${muiName} ships as ${shipped}: list that name instead`);
    }
    if (existsSync(join(muiDir, `${shipped}.js`))) {
      throw new Error(`generate-icon-paths: @mui/icons-material has its own ${shipped} now: rename the alias of ${muiName}`);
    }
  }
  return aliases;
}
