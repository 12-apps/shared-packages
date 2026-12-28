import type { SearchPaletteBaseProps } from './SearchPalette.base';

export type { SearchFilterChip, SearchResultLead } from './SearchPalette.base';

export interface SearchPaletteProps<T> extends SearchPaletteBaseProps<T> {
  /**
   * The key legend beside the footer's return glyph. A key's printed name is
   * not universal — an `ABNT2` keyboard says `Enter`, an `ISO` one may not —
   * so the host names the key its own users are looking at.
   */
  submitKeyLabel: string;

  className?: string;
}
