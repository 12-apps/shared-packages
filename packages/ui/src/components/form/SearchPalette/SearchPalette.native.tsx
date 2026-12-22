import * as React from 'react';
import { View } from 'react-native';

import { cardStyle } from './SearchPalette.look.native';
import { FilterChips, PaletteBody, PaletteInput } from './SearchPalette.parts.native';
import { PALETTE_TEST_ID, usePaletteState } from './SearchPalette.state';
import type { SearchPaletteProps } from './SearchPalette.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native `SearchPalette`: the web's card, one search field over filter
 * chips, result rows and a "see all results" footer, by the same rules
 * (`SearchPalette.state`).
 *
 * It is a panel, not an overlay. The host that opens it places it above the
 * keyboard and answers the hardware back button; this calls `onClose` only for
 * the Escape of an attached keyboard. The soft keyboard's submit key does what
 * Enter does on the web.
 */
export function SearchPalette<T>(props: SearchPaletteProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  const state = usePaletteState(props);
  return (
    <View testID={resolveTestId(props, PALETTE_TEST_ID)} style={[cardStyle(theme), props.style]}>
      <PaletteInput props={props} state={state} />
      <FilterChips props={props} />
      <PaletteBody props={props} state={state} />
    </View>
  );
}

SearchPalette.displayName = 'SearchPalette';

export default SearchPalette;
