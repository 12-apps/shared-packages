import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import type { LabelBaseProps } from './Label.base';
import { heldWords, itemsAreWords, itemsGiveWay, type LabelItem } from './Label.items.native';
import { LABEL_GAP_UNITS } from './Label.metrics';
import type { LabelTextStyle } from './Label.styles.native';
import { ownWords } from '../../../platform/words-around';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** Wider than any label's widest pieces at `xl` in the largest system type, so that nothing wraps where it is measured. */
const UNWRAPPED_WIDTH = 4000;

/** The spinner's size: iOS has two, and `small` is 20. */
export const spinnerSize = (fontSize: number): React.ComponentProps<typeof ActivityIndicator>['size'] =>
  Platform.OS === 'ios' ? 'small' : fontSize;
const spinnerWidth = (fontSize: number): number => (Platform.OS === 'ios' ? 20 : fontSize);

/**
 * What was laid out: the unseen label's `width` and the height of its `insets`,
 * the height of the drawn `words`, the drawn `mark` and `icon`, the
 * widest piece of each item's words by its place (`text0`), and the drawn width of
 * each element by its key (`drawn.0`): an element keeps its key when words come before it.
 */
type MeasuredKey = 'width' | 'insets' | 'words' | 'mark' | 'icon' | `text${number}` | `drawn${string}`;
type Measured = Readonly<Partial<Record<MeasuredKey, number>>>;
type OnLayout = (event: LayoutChangeEvent) => void;
export type LabelMeasure = (noted: { width?: MeasuredKey; height?: MeasuredKey }) => OnLayout;

/** The measures and the handlers that take them. A handler keeps its identity, so a render observes nothing anew. */
export function useLabelMeasure(): [Measured, LabelMeasure] {
  const [measured, setMeasured] = React.useState<Measured>({});
  const [handlers] = React.useState(() => new Map<string, OnLayout>());
  const measure = React.useCallback<LabelMeasure>(
    ({ width: widthKey, height: heightKey }) => {
      const name = `${widthKey}/${heightKey}`;
      const known = handlers.get(name);
      if (known) return known;
      const handler: OnLayout = ({ nativeEvent: { layout } }) => {
        const next: Measured = {
          ...(widthKey && { [widthKey]: layout.width }),
          ...(heightKey && { [heightKey]: layout.height }),
        };
        const changed = (last: Measured): boolean => Object.entries(next).some(([key, value]) => last[key as MeasuredKey] !== value);
        setMeasured((last) => (changed(last) ? { ...last, ...next } : last));
      };
      handlers.set(name, handler);
      return handler;
    },
    [handlers],
  );
  return [measured, measure];
}

/**
 * Whether the label's least width is measured. Always where its words may take
 * more lines, for it may shrink. A label of one piece never shrinks, but its
 * parent can be narrower than the piece, as each of three fields in a row is,
 * and stretches the label to its own width: the piece is then cut on two lines.
 * Once that is seen it is measured for good, for a floor taken away would cut it
 * again. How high one line of a `Text` is, is not known here: measured from the
 * start. Beside an element as wide as it is drawn nothing is: a floor would
 * widen the box that element is drawn in.
 */
export function useNeedsFloor(items: LabelItem[], measured: Measured, { lineHeight }: LabelTextStyle): boolean {
  const [wasCut, setWasCut] = React.useState(false);
  if (!wasCut && (measured.words ?? 0) > lineHeight * 1.5) setWasCut(true);
  return itemsGiveWay(items) || (itemsAreWords(items) && (wasCut || items.some(({ kind }) => kind === 'words')));
}

const INSET_KEYS = /^(padding|border\w*Width$|gap$|columnGap$|rowGap$)/;

/** What the label's own style and its caller's put round and between its parts. A share of the row cannot be known here. */
function insetsOf(style: StyleProp<ViewStyle>): ViewStyle {
  const given = Object.entries(StyleSheet.flatten(style) ?? {});
  return Object.fromEntries(given.filter(([key, value]) => INSET_KEYS.test(key) && typeof value === 'number'));
}

interface LabelParts extends Pick<LabelBaseProps, 'required' | 'loading'> {
  items: LabelItem[];
  hasIcon: boolean;
}

interface HeldLabelProps extends LabelParts {
  theme: UiTheme;
  text: LabelTextStyle;
  /** The label's box and the style its caller gave it. */
  box: StyleProp<ViewStyle>;
  measure: LabelMeasure;
}

/**
 * THE LABEL ONCE MORE, UNSEEN AND AS NARROW AS IT MAY BE: the same insets and
 * gaps, the caller's included, round each item's pieces one a line. So its width
 * is one measured number, with nothing added up from styles. It is heard from a
 * plain box round the padded one: a browser tells of a new content size, not of new padding. Its parts have no
 * height, so its height is that of the insets alone. The icon and a `fixed` item
 * are not drawn twice, nor is the mark, which a reader or a test looks for by its
 * one sign: they hold their gap here and are measured where they are drawn. It is out of the flow, clipped to nothing, takes no touch, is not read,
 * and its size never depends on the label's.
 */
export function HeldLabel({ items, required, loading, hasIcon, theme, text, box, measure }: HeldLabelProps): React.JSX.Element {
  const margin = theme.spacing(LABEL_GAP_UNITS);
  return (
    // iOS reads a hidden view's words into the name of a pressable around it, unless the view has a name: a blank one.
    <View aria-hidden accessibilityLabel={Platform.OS === 'ios' ? ' ' : undefined} style={styles.unseen}>
      <View style={styles.unwrapped}>
        <View onLayout={measure({ width: 'width', height: 'insets' })}>
          <View style={[styles.row, insetsOf(box)]}>
            <View style={[styles.row, styles.flat, { gap: margin }]}>
              {items.map((item, at) =>
                item.kind === 'unseen' ? null : (
                  <View key={`${at}`} style={styles.flat} onLayout={measure({ width: `text${at}` })}>
                    {ownWords(heldWords(item, text, muiTypeStyle(theme, 'body1')))}
                  </View>
                ),
              )}
            </View>
            {required ? <View style={{ marginLeft: margin }} /> : null}
            {hasIcon ? <View /> : null}
            {loading ? <View style={{ width: spinnerWidth(text.fontSize), marginLeft: margin }} /> : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' },
  unwrapped: { width: UNWRAPPED_WIDTH, alignItems: 'flex-start' },
  row: { flexDirection: 'row' },
  flat: { height: 0, alignItems: 'flex-start' },
});

/** A floor wins over a size in Yoga, as in CSS, so it stops at the caller's, and is left out for one it cannot compare with. */
function floorUnder(floor: number, sizes: unknown[]): number | undefined {
  const given = sizes.filter((size) => size !== undefined && size !== null && size !== 'auto');
  if (given.some((size) => typeof size !== 'number')) return undefined;
  return Math.min(floor, ...(given as number[]));
}

/** The widths measured where they are drawn, or `null` while one is missing. */
function drawnWidths(measured: Measured, { items, required, hasIcon }: LabelParts): number[] | null {
  const own = items.map((item) => (item.kind === 'fixed' ? measured[`drawn${item.element.key}`] : 0));
  const widths = [...own, ...(required ? [measured.mark] : []), ...(hasIcon ? [measured.icon] : [])];
  return widths.every((width) => width !== undefined) ? (widths as number[]).filter((width) => width > 0) : null;
}

/**
 * HOW A LABEL GIVES WAY IN A ROW: down to its widest unbroken piece, as
 * `FormLabel` and `Text` do in a browser through CSS's `min-width: auto`. Yoga
 * has no such minimum, so there a view that may shrink ends at one letter a
 * line: the minimum is measured (`HeldLabel`) and given. `minHeight` is the same
 * for a column too short for the label. A label of one piece does not shrink:
 * it has the minimum width alone.
 *
 * UNTIL THE MEASURE LANDS the label does not shrink: in a row its first frame has
 * whole words; one piece in a column narrower than it is cut until then. In a row with room, that frame is the final one; in a tight one, the
 * control beside it moves in on the next. Shrinking from the start would draw
 * one letter a line for a frame, and would measure the height of that.
 */
export function labelFloor(measured: Measured, parts: LabelParts, style: StyleProp<ViewStyle>): ViewStyle | null {
  const drawn = drawnWidths(measured, parts);
  if (!measured.width || !measured.words || drawn === null) return null;
  // react-native-web reports the nearest whole pixel, which can be under the width: one more for each measure.
  const spare = Math.max(1, parts.items.filter((item) => 'words' in item).length) + drawn.length;
  const width = Math.ceil(measured.width) + drawn.reduce((sum, one) => sum + one, 0) + spare;
  const own = StyleSheet.flatten(style) ?? {};
  const minWidth = floorUnder(width, [own.width, own.maxWidth]);
  if (!itemsGiveWay(parts.items)) return { minWidth };
  // The nearest whole pixel again, this time never over the words: a taller box would move what is under it.
  const height = Math.floor(measured.words - 0.5) + (measured.insets ?? 0);
  return {
    flexShrink: 1,
    minWidth,
    minHeight: floorUnder(height, [own.height, own.maxHeight]),
  };
}

/** What one item is never narrower than beside another. Alone, the label's own minimum holds it, or the caller's width does. */
export function itemFloor(measured: Measured, items: LabelItem[], at: number): ViewStyle {
  const width = measured[`text${at}`];
  return items.length < 2 || !width ? {} : { minWidth: width + 0.5 };
}
