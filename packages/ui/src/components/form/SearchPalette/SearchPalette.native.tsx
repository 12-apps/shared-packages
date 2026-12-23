import * as React from 'react';
import { View } from 'react-native';

import { cardStyle } from './SearchPalette.look.native';
import { FilterChips, PaletteBody, PaletteInput } from './SearchPalette.parts.native';
import { PALETTE_TEST_ID, usePaletteState } from './SearchPalette.state';
import type { SearchPaletteProps } from './SearchPalette.types.native';
import type { KeepsTouch } from '../../../platform/control-press';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The native `SearchPalette`: the web's card, one search field over filter
 * chips, result rows and a "see all results" footer, by the same rules
 * (`SearchPalette.state`).
 *
 * It is a panel, not an overlay. The host that opens it places it above the
 * keyboard, answers the hardware back button and closes it. On a device the
 * soft keyboard's submit key selects the first result, or submits all when
 * there are none. The arrows and Escape (`onClose`) work only under
 * react-native-web: a device reports neither key to a text input, an attached
 * keyboard's included.
 */
export function SearchPalette<T>(props: SearchPaletteProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  const state = usePaletteState(props);
  return (
    <OnPageTheme>
      <View testID={resolveTestId(props, PALETTE_TEST_ID)} style={[cardStyle(theme), props.style]}>
        <PaletteInput props={props} state={state} />
        <FilterChips props={props} />
        <PaletteBody props={props} state={state} />
      </View>
    </OnPageTheme>
  );
}

(SearchPalette as KeepsTouch).keepsItsTouch = true;
SearchPalette.displayName = 'SearchPalette';
(SearchPalette as InlineLevel).inlineLevel = false;

export default SearchPalette;
