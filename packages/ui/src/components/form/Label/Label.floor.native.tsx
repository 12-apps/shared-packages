import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text as RNText,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { LabelBaseProps } from './Label.base';
import { LABEL_GAP_UNITS } from './Label.metrics';
import type { UiTheme } from '../../../tokens/theme';

/** Longer than a word of Portuguese or English on a form: an e-mail or a code, which breaks rather than cross the screen. */
const UNBROKEN_WORD_LETTERS = 18;

/** Wider than 18 capitals at `xl` in the largest system type, so that no word wraps where it is measured. */
const UNWRAPPED_WIDTH = 2000;

/** The spinner's size: iOS has two, and `small` is 20. */
export const spinnerSize = (fontSize: number): React.ComponentProps<typeof ActivityIndicator>['size'] =>
  Platform.OS === 'ios' ? 'small' : fontSize;
const spinnerWidth = (fontSize: number): number => (Platform.OS === 'ios' ? 20 : fontSize);

/**
 * The words the label may not break, each once. None when it keeps its own
 * width: it is one word, or its words cannot be read (a component child).
 */
export function unbrokenWords(words: string): string[] {
  const all = words.split(/\s+/).filter(Boolean).map((word) => [...word]);
  if (all.length < 2 && (all[0]?.length ?? 0) <= UNBROKEN_WORD_LETTERS) return [];
  return [...new Set(all.map((letters) => letters.slice(0, UNBROKEN_WORD_LETTERS).join('')))];
}

interface Measured {
  words: number;
  mark: number;
  icon: number;
  /** Of the drawn words, wrapped as they are. */
  height: number;
}

export type LabelMeasure = Record<keyof Measured, (event: LayoutChangeEvent) => void>;

/** What the label drew, as laid out. The handlers keep their identity, so a render observes nothing anew. */
export function useLabelMeasure(): [Measured, LabelMeasure] {
  const [measured, setMeasured] = React.useState<Measured>({ words: 0, mark: 0, icon: 0, height: 0 });
  const measure = React.useMemo<LabelMeasure>(() => {
    const note = (key: keyof Measured, side: 'width' | 'height') => (event: LayoutChangeEvent): void => {
      const value = event.nativeEvent.layout[side];
      setMeasured((last) => (last[key] === value ? last : { ...last, [key]: value }));
    };
    return { words: note('words', 'width'), mark: note('mark', 'width'), icon: note('icon', 'width'), height: note('height', 'height') };
  }, []);
  return [measured, measure];
}

/**
 * Every word drawn once more, one a line, in the label's own type: this box is
 * as wide as the widest. It is out of the flow, clipped to nothing, takes no
 * touch and is not read, and its width never depends on the label's.
 */
export function WidestWord({ words, text, onLayout }: { words: string[]; text: TextStyle; onLayout: LabelMeasure['words'] }): React.JSX.Element {
  return (
    // iOS reads a hidden view's words into the name of a pressable around it, unless the view has a name: a blank one.
    <View aria-hidden accessibilityLabel={Platform.OS === 'ios' ? ' ' : undefined} style={styles.unseen}>
      <View style={styles.unwrapped}>
        <View onLayout={onLayout}>
          {words.map((word) => <RNText key={word} style={[text, styles.whole]}>{word}</RNText>)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' },
  unwrapped: { width: UNWRAPPED_WIDTH, alignItems: 'flex-start' },
  whole: { flexShrink: 0 },
});

const px = (value: unknown): number => (typeof value === 'number' ? value : 0);

/** A width that surely holds what was measured: react-native-web reports the nearest whole pixel, which can be under it. */
const holding = (width: number): number => Math.ceil(width) + 1;

/** A floor wins over a size in Yoga, as in CSS, so it stops at the caller's, and is left out for one it cannot compare with. */
function floorUnder(floor: number, sizes: unknown[]): number | undefined {
  const given = sizes.filter((size) => size !== undefined && size !== null && size !== 'auto');
  if (given.some((size) => typeof size !== 'number')) return undefined;
  return Math.min(floor, ...(given as number[]));
}

interface FloorInput {
  theme: UiTheme;
  /** The label's own box, and the style its caller gave. */
  box: ViewStyle;
  style: StyleProp<ViewStyle>;
  fontSize: number;
  pieces: Pick<LabelBaseProps, 'required' | 'loading'> & { hasIcon: boolean };
}

/**
 * HOW A LABEL GIVES WAY IN A ROW: down to its widest word, as `FormLabel` and
 * `Text` do in a browser through CSS's `min-width: auto`. Yoga has no such
 * minimum, so there a view that may shrink ends at one letter a line: the
 * minimum is measured (`WidestWord`) and given. `minHeight` is the same for a
 * column too short for the label.
 *
 * UNTIL THE MEASURE LANDS the label does not shrink: its first frame has whole
 * words. In a row with room, that frame is the final one; in a tight one, the
 * control beside it moves in on the next. Shrinking from the start would draw
 * one letter a line for a frame, and would measure the height of that.
 */
export function labelFloor(measured: Measured, { theme, box, style, fontSize, pieces }: FloorInput): ViewStyle | null {
  if (measured.words === 0 || measured.height === 0) return null;
  const own = StyleSheet.flatten(style) ?? {};
  const { paddingHorizontal, paddingVertical, borderWidth, gap } = { ...box, ...own };
  const margin = theme.spacing(LABEL_GAP_UNITS);
  const width =
    holding(measured.words) +
    (pieces.required ? holding(measured.mark) + margin + px(gap) : 0) +
    (pieces.hasIcon ? holding(measured.icon) + px(gap) : 0) +
    (pieces.loading ? spinnerWidth(fontSize) + margin + px(gap) : 0) +
    2 * (px(paddingHorizontal) + px(borderWidth));
  // The nearest whole pixel again, this time never over the words: a taller box would move what is under it.
  const height = Math.floor(measured.height - 0.5) + 2 * (px(paddingVertical) + px(borderWidth));
  return {
    flexShrink: 1,
    minWidth: floorUnder(width, [own.width, own.maxWidth]),
    minHeight: floorUnder(height, [own.height, own.maxHeight]),
  };
}
