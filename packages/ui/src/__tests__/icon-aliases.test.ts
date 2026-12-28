import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';

import { checkedAliases } from '../../scripts/icon-aliases.mjs';

/** The installed `@mui/icons-material`, read and never written. */
const MUI_DIR = dirname(createRequire(import.meta.url).resolve('@mui/icons-material/Close'));

/** The names a glyph ships under when its MUI name may not ship (`scripts/generate-icon-paths.mjs` reads them). */
describe('checkedAliases', () => {
  it('reads ForkKnife from the MUI icon it stands for', () => {
    expect(checkedAliases(['Close', 'ForkKnife'], MUI_DIR)).toEqual({ ForkKnife: 'Restaurant' });
  });

  it('refuses the MUI name of an aliased glyph on a list', () => {
    expect(() => checkedAliases(['Close', 'Restaurant'], MUI_DIR)).toThrow(
      'Restaurant ships as ForkKnife: list that name instead',
    );
  });

  it('refuses an alias that MUI has an icon of its own for', () => {
    expect(() => checkedAliases(['LockOpen'], MUI_DIR, { LockOpen: 'Restaurant' })).toThrow(
      '@mui/icons-material has its own LockOpen now: rename the alias of Restaurant',
    );
  });
});
