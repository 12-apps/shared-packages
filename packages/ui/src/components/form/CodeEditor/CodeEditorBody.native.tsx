import * as React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEvent,
  type TextStyle,
} from 'react-native';

import {
  bodyStyle,
  codeInset,
  codeTextStyle,
  contentPadding,
  gutterStyle,
  lineNumberStyle,
  type EditorChrome,
} from './CodeEditor.look.native';
import { CODE_EDITOR_BODY_PADDING, CODE_EDITOR_GUTTER_PADDING, editorLines, gutterWidth } from './CodeEditor.metrics';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

export interface EditorBodyProps {
  value: string;
  onChangeText: (value: string) => void;
  readOnly: boolean;
  lineNumbers: boolean;
  fontSize: number;
  wrapped: boolean;
  placeholder?: string;
  chrome: EditorChrome;
  /** The placeholder's ink, held on the editor's ground. */
  placeholderColor: string;
  /** A height in dp, or `undefined` to fill the fullscreen layer. */
  height: number | undefined;
  testId: (suffix: string) => string;
}

/** The logical line the caret is on. */
const lineAt = (value: string, offset: number): number => value.slice(0, offset).split('\n').length - 1;

/**
 * Keeps the caret's line in view: the field never scrolls itself (its scroller
 * is the body's), so the body follows it. A wrapped line counts as one.
 */
function useCaretFollow(lineHeight: number) {
  const scroller = React.useRef<ScrollView>(null);
  const view = React.useRef({ y: 0, height: 0 });
  const follow = (line: number): void => {
    const top = CODE_EDITOR_BODY_PADDING + line * lineHeight;
    const { y, height } = view.current;
    if (height === 0) return;
    if (top < y) scroller.current?.scrollTo({ y: top - CODE_EDITOR_BODY_PADDING, animated: false });
    else if (top + lineHeight > y + height) scroller.current?.scrollTo({ y: top + lineHeight - height + CODE_EDITOR_BODY_PADDING, animated: false });
  };
  return {
    scroller,
    follow,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      view.current.y = event.nativeEvent.contentOffset.y;
    },
    onLayout: (event: LayoutChangeEvent) => {
      view.current.height = event.nativeEvent.layout.height;
    },
  };
}

interface FieldProps extends Pick<EditorBodyProps, 'value' | 'onChangeText' | 'readOnly' | 'chrome'> {
  text: TextStyle;
  /** Where the field sits over the mirrored lines. */
  inset: { left: number; right: number };
  onCaretLine: (line: number) => void;
}

/** The text field itself, laid exactly over the lines it is mirrored by. */
function CodeField({ value, onChangeText, readOnly, chrome, text, inset, onCaretLine }: FieldProps) {
  return (
    <TextInput
      multiline
      value={value}
      onChangeText={onChangeText}
      readOnly={readOnly}
      scrollEnabled={false}
      autoCapitalize="none"
      autoComplete="off"
      autoCorrect={false}
      spellCheck={false}
      selectionColor={chrome.selection}
      textAlignVertical="top"
      onSelectionChange={(event: TextInputSelectionChangeEvent) => onCaretLine(lineAt(value, event.nativeEvent.selection.end))}
      style={[styles.field, text, { color: chrome.foreground, left: inset.left, right: inset.right }]}
    />
  );
}

/** The lines, drawn clear: they give the field its size and each gutter row its height. */
const Mirror = ({ line, text }: { line: string; text: TextStyle }) => (
  <Text aria-hidden selectable={false} style={[text, styles.clear]}>
    {line === '' ? ' ' : line}
  </Text>
);

interface LinesProps {
  lines: string[];
  text: TextStyle;
  numbers: TextStyle | null;
  gutter: number;
  active: number;
  chrome: EditorChrome;
  field: React.ReactNode;
  /** The sideways scroller's id, unwrapped. */
  scrollerId: string;
}

/** Wrapped: one row a line, its number beside it, so a line that wraps takes its number down with it. */
function WrappedLines({ lines, text, numbers, gutter, active, chrome, field }: LinesProps) {
  return (
    <View>
      {lines.map((line, index) => (
        <View key={index} style={styles.row}>
          {numbers ? (
            <Text style={[text, numbers, { width: gutter, paddingHorizontal: CODE_EDITOR_GUTTER_PADDING }, index === active ? { color: chrome.lineNumberActive } : null]}>
              {index + 1}
            </Text>
          ) : null}
          <View style={[styles.code, codeInset]}>
            <Mirror line={line} text={text} />
          </View>
        </View>
      ))}
      {field}
    </View>
  );
}

/** Unwrapped: the numbers stay put while the code scrolls sideways, as Monaco's do. */
function UnwrappedLines({ lines, text, numbers, gutter, active, chrome, field, scrollerId }: LinesProps) {
  return (
    <View style={styles.row}>
      {numbers ? (
        <View style={{ width: gutter, paddingHorizontal: CODE_EDITOR_GUTTER_PADDING }}>
          {lines.map((_, index) => (
            <Text key={index} style={[text, numbers, index === active ? { color: chrome.lineNumberActive } : null]}>
              {index + 1}
            </Text>
          ))}
        </View>
      ) : null}
      <ScrollView horizontal testID={scrollerId} style={styles.sideways} contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled">
        <View style={[styles.grow, codeInset]}>
          {lines.map((line, index) => (
            <Mirror key={index} line={line} text={text} />
          ))}
          {field}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * The editing area: the gutter, the lines and the field over them, in a body
 * of the editor's height that scrolls.
 *
 * A text field cannot number its own lines, so the lines are drawn a second
 * time, clear, under it, in the same font and at the same width: each one is
 * as tall as the field draws it, and the gutter reads its rows from them.
 */
export function EditorBody(props: EditorBodyProps): React.JSX.Element {
  const { value, lineNumbers, fontSize, wrapped, placeholder, placeholderColor, chrome, height, testId } = props;
  const theme = useUiTheme();
  const text = codeTextStyle(theme, fontSize);
  const lines = editorLines(value);
  const gutter = lineNumbers ? gutterWidth(lines.length, fontSize) : 0;
  const caret = useCaretFollow(Number(text.lineHeight));
  const [active, setActive] = React.useState(-1);
  const onCaretLine = (line: number): void => {
    setActive(line);
    caret.follow(line);
  };
  const inset = wrapped
    ? { left: gutter + CODE_EDITOR_GUTTER_PADDING, right: CODE_EDITOR_GUTTER_PADDING }
    : { left: CODE_EDITOR_GUTTER_PADDING, right: 0 };
  const field = <CodeField {...props} text={text} inset={inset} onCaretLine={onCaretLine} />;
  const Lines = wrapped ? WrappedLines : UnwrappedLines;
  return (
    <View testID={testId('editor-wrapper')} style={[bodyStyle(chrome), height === undefined ? styles.fill : { height }]}>
      {lineNumbers ? <View style={[styles.strip, gutterStyle(chrome, gutter)]} /> : null}
      <ScrollView
        ref={caret.scroller}
        onScroll={caret.onScroll}
        onLayout={caret.onLayout}
        scrollEventThrottle={16}
        contentContainerStyle={contentPadding}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <Lines lines={lines} text={text} numbers={lineNumbers ? lineNumberStyle(chrome) : null} gutter={gutter} active={active} chrome={chrome} field={field} scrollerId={testId('code-scroller')} />
      </ScrollView>
      {placeholder && value === '' ? (
        <Text testID={testId('placeholder')} style={[text, { color: placeholderColor }, styles.placeholder, { left: gutter + CODE_EDITOR_GUTTER_PADDING }]}>
          {placeholder}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  code: { flex: 1 },
  // No width of its own, so the longest line never widens the editor (a grid
  // column, a narrow card): the code scrolls sideways inside it instead.
  sideways: { flex: 1, width: 0 },
  grow: { flexGrow: 1 },
  clear: { color: 'transparent' },
  strip: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  field: { position: 'absolute', top: 0, bottom: 0, padding: 0, margin: 0, borderWidth: 0, outlineWidth: 0, overflow: 'hidden' },
  placeholder: { position: 'absolute', top: CODE_EDITOR_BODY_PADDING, pointerEvents: 'none' },
});
