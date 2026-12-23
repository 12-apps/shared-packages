import * as React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text as RNText, type TextInput, View } from 'react-native';

import type { PaletteCommand } from './CommandPalette.base';
import {
  descriptionStyle,
  dividerStyle,
  emptyBoxStyle,
  emptyTextStyle,
  fieldStyle,
  headingRowStyle,
  headingStyle,
  labelStyle,
  rowStyle,
  searchRowStyle,
  shortcutBoxStyle,
  shortcutTextStyle,
} from './CommandPalette.look.native';
import { recentSection, slug } from './CommandPalette.state';
import type { CommandPaletteCopy } from '../../../copy';
import { Icon } from '../../../icons/Icon.native';
import History from '../../../icons/glyphs/History';
import { webKeepsFocus, webRole } from '../../../platform/aria';
import { CloseButton } from '../../../platform/close-button.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { PlaceholderField } from '../../../platform/placeholder-field.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The search row: the icon, the field, and the button that closes the palette. */
export function PaletteSearch(props: {
  testId: string;
  fieldRef: React.RefObject<TextInput | null>;
  autoFocus: boolean;
  value: string;
  placeholder: string;
  closeLabel: string;
  onChange: (query: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={searchRowStyle(theme)}>
      <Icon name="Search" color={theme.palette.text.secondary} />
      <PlaceholderField
        fieldRef={props.fieldRef}
        value={props.value}
        onChangeText={props.onChange}
        autoFocus={props.autoFocus}
        placeholder={props.placeholder}
        placeholderInk={theme.palette.text.secondary}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="search"
        // The key puts a device's keyboard away, to show more of the list; in a
        // browser Enter leaves the caret in the field, as in the web's.
        blurOnSubmit={Platform.OS !== 'web'}
        testID={`${props.testId}-input`}
        style={fieldStyle(theme)}
      />
      <CloseButton label={props.closeLabel} testID={`${props.testId}-close`} onPress={props.onClose} />
    </View>
  );
}

function PaletteEmpty({ testId, title, hint }: { testId: string; title: string; hint: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <ScrollView
      testID={`${testId}-no-results`}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={emptyBoxStyle(theme)}
    >
      <RNText style={emptyTextStyle(theme, 'body2')}>{title}</RNText>
      <RNText style={[emptyTextStyle(theme, 'caption'), { marginTop: theme.spacing(1) }]}>{hint}</RNText>
    </ScrollView>
  );
}

function Heading({ testID, icon, children }: { testID: string; icon?: React.ReactNode; children: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testID} style={headingRowStyle(theme)}>
      {icon}
      <RNText style={headingStyle(theme)}>{children}</RNText>
    </View>
  );
}

/** One command. Its shortcut takes a line of its own where the words leave it no room. */
function PaletteRow({ command, testID, onPress }: { command: PaletteCommand; testID: string; onPress: () => void }): React.JSX.Element {
  const theme = useUiTheme();
  const ring = useFocusRing();
  return (
    <View {...webRole('listitem')}>
      <Pressable
        role="button"
        onPress={onPress}
        testID={testID}
        {...webKeepsFocus()}
        {...ring.handlers}
        style={({ pressed }) => rowStyle(theme, { pressed, focused: ring.focused })}
      >
        {command.icon ? <View style={styles.icon}>{renderTextChildren(command.icon, labelStyle(theme))}</View> : null}
        <View style={styles.words}>
          <View style={styles.text}>
            <RNText style={labelStyle(theme)}>{command.label}</RNText>
            {command.description ? <RNText style={descriptionStyle(theme)}>{command.description}</RNText> : null}
          </View>
          {command.shortcut ? (
            <View style={[styles.shortcut, shortcutBoxStyle(theme)]}>
              <RNText style={shortcutTextStyle(theme)}>{command.shortcut}</RNText>
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

export interface PaletteResultsProps {
  testId: string;
  text: Required<CommandPaletteCopy>;
  searchQuery: string;
  showRecent: boolean;
  commands: PaletteCommand[];
  recentCommandIds: string[];
  filteredCommands: PaletteCommand[];
  groupedCommands: Record<string, PaletteCommand[]>;
  onExecute: (command: PaletteCommand) => void;
}

/** The list, its recent section, and what stands there when nothing was found. */
export function PaletteResults({ testId, text, filteredCommands, groupedCommands, onExecute, ...search }: PaletteResultsProps): React.JSX.Element {
  const theme = useUiTheme();
  if (filteredCommands.length === 0) {
    return <PaletteEmpty testId={testId} title={text.noCommandsFound(search.searchQuery)} hint={text.tryAnotherTerm} />;
  }

  const recent = recentSection(search);
  const groups = Object.entries(groupedCommands);
  const row = (command: PaletteCommand): React.JSX.Element => (
    <PaletteRow
      key={command.id}
      command={command}
      testID={`${testId}-item-${command.id}`}
      onPress={() => onExecute(command)}
    />
  );

  return (
    <ScrollView
      testID={`${testId}-list`}
      {...webRole('list')}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={{ padding: theme.spacing(1) }}
    >
      {recent ? (
        <>
          <Heading
            testID={`${testId}-group-recent`}
            icon={<Icon glyph={History} size={14} color={theme.palette.text.secondary} />}
          >
            {text.recent}
          </Heading>
          {recent.map(row)}
          {filteredCommands.length > search.recentCommandIds.length ? (
            <View {...webRole('separator')} testID={`${testId}-divider`} style={dividerStyle(theme)} />
          ) : null}
        </>
      ) : null}
      {groups.map(([category, categoryCommands]) => (
        <View key={category} testID={`${testId}-group-${slug(category)}`}>
          {groups.length > 1 ? <Heading testID={`${testId}-group-label-${slug(category)}`}>{category}</Heading> : null}
          {categoryCommands.map(row)}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  icon: { minWidth: 40, alignItems: 'flex-start' },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  text: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', marginVertical: 4 },
  /** The auto margin keeps it at the row's end on a line of its own too. */
  shortcut: { maxWidth: '100%', marginLeft: 'auto' },
});
