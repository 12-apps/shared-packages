import * as React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ToolbarFormatsConfig } from './RichTextEditor.base';
import { COUNTER_WARNING_RATIO, limitWordsOf } from './RichTextEditor.base';
import type { RichTextFormat } from './RichTextEditor.bridge.native';
import { actionInk, actionRoundColor } from './RichTextEditor.look.native';
import { RICH_TEXT_ACTION, RICH_TEXT_TOOLBAR_HEIGHT } from './RichTextEditor.metrics';
import type { RichTextEditorLabels } from '../../../copy/labels';
import { Icon } from '../../../icons/Icon.native';
import type { IconGlyph } from '../../../icons/Icon.types';
import Code from '../../../icons/glyphs/Code';
import FormatBold from '../../../icons/glyphs/FormatBold';
import FormatItalic from '../../../icons/glyphs/FormatItalic';
import FormatListBulleted from '../../../icons/glyphs/FormatListBulleted';
import FormatListNumbered from '../../../icons/glyphs/FormatListNumbered';
import FormatQuote from '../../../icons/glyphs/FormatQuote';
import FormatStrikethrough from '../../../icons/glyphs/FormatStrikethrough';
import FormatUnderlined from '../../../icons/glyphs/FormatUnderlined';
import Image from '../../../icons/glyphs/Image';
import Link from '../../../icons/glyphs/Link';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/index.native';

type LabelKey = 'bold' | 'italic' | 'underline' | 'strikethrough' | 'numberedList' | 'bulletedList' | 'insertLink' | 'insertImage' | 'codeBlock' | 'quote';

interface ToolbarItem {
  key: RichTextFormat;
  glyph: IconGlyph;
  label: LabelKey;
}

/** The web's groups, in render order; a separator only between two groups that both show something. */
const GROUPS: ReadonlyArray<ReadonlyArray<ToolbarItem>> = [
  [
    { key: 'bold', glyph: FormatBold, label: 'bold' },
    { key: 'italic', glyph: FormatItalic, label: 'italic' },
    { key: 'underline', glyph: FormatUnderlined, label: 'underline' },
    { key: 'strikethrough', glyph: FormatStrikethrough, label: 'strikethrough' },
  ],
  [
    { key: 'orderedList', glyph: FormatListNumbered, label: 'numberedList' },
    { key: 'unorderedList', glyph: FormatListBulleted, label: 'bulletedList' },
  ],
  [
    { key: 'link', glyph: Link, label: 'insertLink' },
    { key: 'image', glyph: Image, label: 'insertImage' },
    { key: 'codeBlock', glyph: Code, label: 'codeBlock' },
    { key: 'quote', glyph: FormatQuote, label: 'quote' },
  ],
];

/** The buttons that switch a format on and off, and so say whether it is on. The others are actions. */
const TOGGLE_KEYS: ReadonlySet<RichTextFormat> = new Set([
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'orderedList',
  'unorderedList',
]);

interface ActionProps {
  item: ToolbarItem;
  label: string;
  /** `undefined` for an action, which never says it is pressed. */
  pressed: boolean | undefined;
  disabled: boolean;
  onPress: (key: RichTextFormat) => void;
}

/** A `size="small"` `IconButton` in its 40dp press box. */
function Action({ item, label, pressed, disabled, onPress }: ActionProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const active = pressed === true;
  return (
    <Pressable
      {...handlers}
      role="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      testID={`toolbar-${item.key}`}
      onPress={() => onPress(item.key)}
      style={styles.pressBox}
    >
      {({ pressed: down }) => (
        <View
          style={[
            styles.round,
            { backgroundColor: actionRoundColor(theme, active, down && !disabled) },
            { outlineColor: theme.palette.primary.main, outlineWidth: focused ? 2 : 0 },
          ]}
        >
          <Icon glyph={item.glyph} size={RICH_TEXT_ACTION.glyph} color={actionInk(theme, active, disabled)} />
        </View>
      )}
    </Pressable>
  );
}

function Separator(): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.separator, { backgroundColor: theme.palette.divider, marginHorizontal: theme.spacing(0.5) }]} />;
}

interface CounterProps {
  maxLength: number;
  characterCount: number;
  limitReached: boolean;
  words: string;
}

/**
 * The n/max counter, red in the last fifth, and the limit words before it while
 * an input was refused. They are only seen: the editor's live region speaks them.
 */
function Counter({ maxLength, characterCount, limitReached, words }: CounterProps): React.JSX.Element {
  const theme = useUiTheme();
  const warn = characterCount > maxLength * COUNTER_WARNING_RATIO;
  return (
    <View style={[styles.counter, { gap: theme.spacing(1), marginEnd: theme.spacing(1) }]}>
      {limitReached ? (
        <Text variant="caption" color="danger" fade={false} aria-hidden numberOfLines={1} dataTestId="editor-limit-reached" style={styles.words}>
          {words}
        </Text>
      ) : null}
      <Text variant="caption" color={warn ? 'danger' : 'secondary'} fade={false} dataTestId="editor-counter">
        {`${characterCount}/${maxLength}`}
      </Text>
    </View>
  );
}

export interface RichTextEditorToolbarProps {
  formats: Required<ToolbarFormatsConfig>;
  disabled: boolean;
  activeFormats: ReadonlySet<RichTextFormat>;
  labels: RichTextEditorLabels;
  maxLength?: number;
  characterCount: number;
  limitReached: boolean;
  onAction: (key: RichTextFormat) => void;
}

/** The groups that show at least one button, each with whether a separator comes before it. */
function shownGroups(formats: Required<ToolbarFormatsConfig>) {
  const shown = GROUPS.map((group) => group.filter((item) => formats[item.key]));
  return shown.flatMap((items, index) => (items.length > 0 ? [{ items, separated: shown.slice(0, index).some((g) => g.length > 0) }] : []));
}

/** The web's dense toolbar: the format groups, then the counter at the far end. */
export function RichTextEditorToolbar(props: RichTextEditorToolbarProps): React.JSX.Element {
  const { formats, disabled, activeFormats, labels, maxLength, onAction } = props;
  const theme = useUiTheme();
  const hasLimit = maxLength !== undefined && maxLength > 0;
  return (
    <View
      testID="editor-toolbar"
      role="toolbar"
      style={[
        styles.toolbar,
        { paddingHorizontal: theme.spacing(1), rowGap: theme.spacing(0.5) },
        { borderBottomColor: theme.palette.divider, backgroundColor: theme.palette.background.paper },
      ]}
    >
      {shownGroups(formats).map(({ items, separated }) => (
        <React.Fragment key={items[0]?.key}>
          {separated ? <Separator /> : null}
          {items.map((item) => (
            <Action
              key={item.key}
              item={item}
              label={labels[item.label]}
              pressed={TOGGLE_KEYS.has(item.key) ? activeFormats.has(item.key) : undefined}
              disabled={disabled}
              onPress={onAction}
            />
          ))}
        </React.Fragment>
      ))}
      <View style={styles.spacer} />
      {hasLimit ? (
        <Counter maxLength={maxLength} characterCount={props.characterCount} limitReached={props.limitReached} words={limitWordsOf(labels)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: RICH_TEXT_TOOLBAR_HEIGHT,
    borderBottomWidth: 1,
  },
  /** The 40dp press box, laid out. A solid 0 outline keeps a browser's own focus ring off it: the ring is the round's. */
  pressBox: { width: TAP_FLOOR_PX, height: TAP_FLOOR_PX, alignItems: 'center', justifyContent: 'center', outlineStyle: 'solid', outlineWidth: 0 },
  round: { padding: RICH_TEXT_ACTION.padding, borderRadius: 9999, outlineStyle: 'solid', outlineOffset: 0 },
  separator: { width: 1, alignSelf: 'stretch', marginVertical: 8 },
  spacer: { flexGrow: 1 },
  counter: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
  words: { flexShrink: 1 },
});
