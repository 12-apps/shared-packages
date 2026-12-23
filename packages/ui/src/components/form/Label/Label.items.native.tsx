import * as React from 'react';
import { StyleSheet, Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { canGiveWay, heldPieces, heldRanges } from './Label.pieces';
import type { LabelTextStyle } from './Label.styles.native';
import { flatten, textContent } from '../../../platform/text-children';
import { Text } from '../../typography/Text/Text.native';
import type { TextProps } from '../../typography/Text/Text.types.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

type WithChildren = React.ReactElement<{ children?: React.ReactNode; style?: StyleProp<TextStyle> }>;
type TextElement = React.ReactElement<TextProps>;

/**
 * What the label draws side by side in its row, as a browser does with the
 * children of the web's `inline-flex`: each run of plain words and each element.
 */
export type LabelItem =
  | { kind: 'run'; words: string }
  /** An element whose words can all be read and take more than one line: a `Text`, a `Link`. */
  | { kind: 'words'; words: string; element: WithChildren }
  /** Any other, a `Chip` or a text round a component: as wide as it is drawn. */
  | { kind: 'fixed'; element: WithChildren }
  /** Out of the flow. */
  | { kind: 'unseen'; element: WithChildren };

const isTextElement = (child: React.ReactElement): child is TextElement => child.type === Text || child.type === RNText;

/**
 * Whether every part of an element is words, one after the other. A component
 * with no children, `<Money />` for one, draws what cannot be read; and several
 * elements with no words between them are a row's or a column's, a `Stack` for one.
 */
function isReadable(element: WithChildren): boolean {
  const parts = flatten(element.props.children);
  const elements = parts.filter((part): part is WithChildren => React.isValidElement(part));
  if (!isTextElement(element) && (parts.length === 0 || (elements.length > 1 && elements.length === parts.length))) return false;
  return elements.every(isReadable);
}

function itemOf(element: WithChildren): LabelItem {
  if (element.type === VisuallyHidden) return { kind: 'unseen', element };
  const words = textContent(element.props.children);
  // A `Text` that fits on one line may still have margins or a width of its own: measured as any other.
  return isReadable(element) && (isTextElement(element) || canGiveWay(words))
    ? { kind: 'words', words, element }
    : { kind: 'fixed', element };
}

export function labelItems(children: React.ReactNode): LabelItem[] {
  const items: LabelItem[] = [];
  for (const child of flatten(children)) {
    if (React.isValidElement<WithChildren['props']>(child)) {
      items.push(itemOf(child));
      continue;
    }
    const last = items[items.length - 1];
    if (last?.kind === 'run') last.words += String(child);
    else if (child !== '') items.push({ kind: 'run', words: String(child) });
  }
  return items;
}

/** Whether any of them can be drawn narrower than on one line. */
export const itemsGiveWay = (items: LabelItem[]): boolean => items.some((item) => 'words' in item && canGiveWay(item.words));

/** Whether all that is drawn is words that can be measured, with no element that is as wide as it is drawn. */
export const itemsAreWords = (items: LabelItem[]): boolean =>
  items.some((item) => 'words' in item) && items.every(({ kind }) => kind !== 'fixed');

const TYPE_KEYS = /^(font|letterSpacing$|textTransform$)/;
const BOX_KEYS = /^(padding|margin|border\w*Width$|width$|minWidth$|maxWidth$)/;

/** What of a text's style its width depends on. A share of the row cannot be known here. */
const typeOf = (style: StyleProp<TextStyle>): TextStyle =>
  Object.fromEntries(
    Object.entries(StyleSheet.flatten(style) ?? {}).filter(
      ([key, value]) => TYPE_KEYS.test(key) || (BOX_KEYS.test(key) && typeof value === 'number'),
    ),
  );

/** The element's type round `piece`, and nothing else of it: no id, no handler, no line limit. */
function inTypeOf({ type, props }: TextElement, piece: React.ReactNode, key: string): React.JSX.Element {
  const { variant, size, weight, family, italic, tabularNums, tracking, style } = props;
  const look = { key, variant, size, weight, family, italic, tabularNums, tracking, style: typeOf(style) };
  return React.createElement(type as React.ComponentType<object>, look, piece);
}

/** An element of another kind draws its words in a type not known here: mostly the body's, or that of the text round it. */
type Guess = TextStyle | null;

/** What `children` draw from the sign `start` to the sign `end`, each sign in its own type. */
function cut(children: React.ReactNode, start: number, end: number, guess: Guess): React.ReactNode[] {
  let next = 0;
  return flatten(children).map((child, at) => {
    const words = textContent(child);
    const own = next;
    next += words.length;
    const [from, to] = [Math.max(start - own, 0), Math.min(end - own, words.length)];
    if (from >= to) return null;
    if (!React.isValidElement<WithChildren['props']>(child)) return words.slice(from, to);
    const inner = cut(child.props.children, from, to, guess);
    return isTextElement(child) ? inTypeOf(child, inner, `${at}`) : <RNText key={at} style={guess}>{inner}</RNText>;
  });
}

const holdsAnother = (children: React.ReactNode): boolean =>
  flatten(children).some(
    (child) => React.isValidElement<WithChildren['props']>(child) && (!isTextElement(child) || holdsAnother(child.props.children)),
  );

/**
 * The unbroken pieces of an item, each in the type it is drawn in. A piece can
 * cross from one text into another inside it (`R$<Text>9,90</Text>`), so they
 * are cut from the words of the whole item. Where the type is a guess, a piece
 * is there once in each: the wider one counts.
 */
export function heldWords(item: LabelItem, text: LabelTextStyle, body: TextStyle): React.ReactNode[] {
  if (item.kind === 'run') return heldPieces(item.words).map((piece) => <RNText key={piece} style={[text, styles.whole]}>{piece}</RNText>);
  if (item.kind !== 'words') return [];
  const { element, words } = item;
  const guesses: Guess[] = holdsAnother(element) ? [null, body] : [null];
  return guesses.flatMap((guess, turn) =>
    heldRanges(words).map(([start, end]) => {
      const key = `${turn}-${start}`;
      if (isTextElement(element)) return inTypeOf(element, cut(element.props.children, start, end, guess), key);
      return <RNText key={key} style={[text, styles.whole]}>{cut(element, start, end, guess)}</RNText>;
    }),
  );
}

const styles = StyleSheet.create({
  whole: { flexShrink: 0 },
});
