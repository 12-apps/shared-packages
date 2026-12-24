import * as React from 'react';
import { Text as RNText, useWindowDimensions, View } from 'react-native';

import {
  backdropStyle,
  contentStyle,
  countStyle,
  footerStyle,
  layerStyle,
  paperStyle,
  spacerStyle,
} from './CommandPalette.look.native';
import { PaletteResults, PaletteSearch } from './CommandPalette.parts.native';
import { usePaletteState } from './CommandPalette.state';
import type { CommandPaletteProps } from './CommandPalette.types.native';
import { EN_US_COMMAND_PALETTE_COPY } from '../../../en-US.navigation';
import { useFocusOnShow } from '../../../platform/focus-on-show.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { resolveTestId } from '../../../platform/test-id';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { dialogKeyboardLift } from '../../feedback/Dialog/Dialog.look.native';

const TEST_ID = 'command-palette';

/**
 * The native `CommandPalette`: a fuzzy search over commands, by the web's rules
 * (`CommandPalette.state`), in the layer a `Dialog` stands on.
 *
 * The hardware back button, the button beside the field and a press on the
 * backdrop close it. With the keyboard up, the room above the paper gives way
 * first and then the list, which scrolls; a row runs at the first tap.
 */
export function CommandPalette(props: CommandPaletteProps): React.JSX.Element {
  const { open, onClose, commands, showRecent = true, recentCommands = [] } = props;
  const theme = usePageTheme();
  const screen = useWindowDimensions();
  const text = resolveLabels(EN_US_COMMAND_PALETTE_COPY, props.copy);
  const focus = useFocusOnShow(open, true);
  const testId = resolveTestId(props) ?? TEST_ID;
  const { setSearchQuery, executeCommand, ...state } = usePaletteState({
    commands,
    showRecent,
    recentCommands,
    onCommandExecute: props.onCommandExecute,
    onClose,
    generalLabel: text.general,
  });

  // The next opening starts from an empty field, as on the web.
  React.useEffect(() => {
    if (!open) setSearchQuery('');
  }, [open, setSearchQuery]);

  return (
    <ModalLayer
      open={open}
      onShow={focus.onShow}
      onRequestDismiss={onClose}
      backdrop={{ testID: `${testId}-backdrop`, style: backdropStyle }}
      layerStyle={layerStyle(theme)}
      liftStyle={(overlap) => dialogKeyboardLift(theme, 'default', overlap)}
    >
      <View testID={`${testId}-spacer`} style={spacerStyle(theme, screen.height)} />
      <View testID={testId} style={[paperStyle(theme, props, screen), props.style]}>
        <View style={contentStyle(theme)}>
          <PaletteSearch
            testId={testId}
            fieldRef={focus.fieldRef}
            autoFocus={focus.autoFocus}
            value={state.searchQuery}
            placeholder={props.placeholder ?? text.placeholder}
            closeLabel={text.closeSearch}
            onChange={setSearchQuery}
            onClose={onClose}
          />
          <PaletteResults
            {...state}
            testId={testId}
            text={text}
            commands={commands}
            showRecent={showRecent}
            onExecute={executeCommand}
          />
          <View style={footerStyle(theme)}>
            <RNText style={countStyle(theme)}>{text.commandCount(state.filteredCommands.length)}</RNText>
          </View>
        </View>
      </View>
    </ModalLayer>
  );
}

CommandPalette.displayName = 'CommandPalette';
(CommandPalette as InlineLevel).inlineLevel = true;
