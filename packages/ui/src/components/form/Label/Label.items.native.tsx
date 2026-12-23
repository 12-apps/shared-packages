import * as React from 'react';
import { StyleSheet, Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { canGiveWay, heldPieces } from './Label.pieces';
import { flatten, textContent } from '../../../platform/text-children';
import { Text } from '../../typography/Text/Text.native';
import type { TextProps } from '../../typography/Text/Text.types.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

type TextElement = React.ReactElement<TextProps>;

/**
 * What the label draws side by side in its row, as a browser does with the
 * children of the web's `inline-flex`: each run of plain words and each element.
 */
export type LabelItem =
  | { kind: 'run'; words: string }
  | { kind: 'text'; words: string; element: TextElement }
  /** Words in an element of another kind, a `Link` for one: read, but not in a type known here. */
  | { kind: 'other'; words: string; element: React.ReactElement }
  /** A `Chip`, or a component whose words cannot be read: as wide as it is drawn. */
  | { kind: 'fixed'; element: React.ReactElement }
  /** Out of the flow. */
  | { kind: 'unseen'; element: React.ReactElement };

const isTextElement = (child: React.ReactElement): child is TextElement => child.type === Text || child.type === RNText;

function itemOf(element: React.ReactElement<{ children?: React.ReactNode }>): LabelItem {
  if (element.type === VisuallyHidden) return { kind: 'unseen', element };
  const words = textContent(element.props.children);
  if (isTextElement(element)) return { kind: 'text', words, element };
  return canGiveWay(words) ? { kind: 'other', words, element } : { kind: 'fixed', element };
}

export function labelItems(children: React.ReactNode): LabelItem[] {
  const items: LabelItem[] = [];
  for (const child of flatten(children)) {
    if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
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

const TYPE_KEYS = /^(font|letterSpacing$|textTransform$|padding|border\w*Width$)/;

/** What of a text's style its width depends on. */
const typeOf = (style: StyleProp<TextStyle>): TextStyle =>
  Object.fromEntries(Object.entries(StyleSheet.flatten(style) ?? {}).filter(([key]) => TYPE_KEYS.test(key)));

/** The element's type round `piece`, and nothing else of it: no id, no handler, no line limit. */
function inTypeOf({ type, props }: TextElement, piece: React.ReactNode, at: number): React.JSX.Element {
  const { variant, size, weight, family, italic, tabularNums, tracking, style } = props;
  const look = { key: `piece-${at}`, variant, size, weight, family, italic, tabularNums, tracking, style: typeOf(style) };
  return React.createElement(type as React.ComponentType<object>, look, piece);
}

/** The words of an element, each unbroken piece on its own and in the type it is drawn in, a text in a text included. */
export function piecesOf(element: TextElement): React.JSX.Element[] {
  return flatten(element.props.children)
    .flatMap((child): React.ReactNode[] => {
      if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return heldPieces(String(child));
      return isTextElement(child) ? piecesOf(child) : heldPieces(textContent(child.props.children));
    })
    .map((piece, at) => inTypeOf(element, piece, at));
}
