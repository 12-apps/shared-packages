import * as React from 'react';
import { Platform, StyleSheet, Text as RNText, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import { HolderTypeContext } from '../../../platform/holder-type.native';
import { flatten, isText } from '../../../platform/text-runs';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Heading } from '../../typography/Heading/Heading.native';
import { InlineText } from '../../typography/InlineText/InlineText.native';
import { KeepTogether } from '../../typography/KeepTogether/KeepTogether.native';
import { Paragraph } from '../../typography/Paragraph/Paragraph.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * The words a drawn cell shows, read off its elements. A name makes the cell
 * one element on a device, so a cell is read only when nothing in it can be
 * pressed: the library's texts, boxes and icons are looked into, and any
 * other component, or one with a handler, leaves the cell unread. So does a
 * prop that tells a reader what words cannot: the name would take its place.
 */

type Props = Record<string, unknown> & { children?: React.ReactNode };

const TEXTS: readonly unknown[] = [RNText, Text, Heading, Paragraph, InlineText];
/** What a line's words may stand in: a text, or a piece of one held together. */
const LINES: readonly unknown[] = [...TEXTS, KeepTogether];
const BOXES: readonly unknown[] = [View, Box, Stack];
/** Whether an element's type is one the reader looks into. */
const isKnown = (type: unknown): boolean => LINES.includes(type) || BOXES.includes(type) || type === Icon;

/** Whether a prop is a handler that may be how the element is pressed: any but the layout's. */
const isHandler = ([key, value]: [string, unknown]): boolean =>
  key !== 'onLayout' && /^on[A-Z]/.test(key) && typeof value === 'function';

/** The props that speak to a reader, or that stand for a control: one not understood below leaves the cell unread. */
const TELLS_A_READER = /^(aria-|accessib|screenReader|importantFor|role$|disabled$|dataDetectorType$|divider$)/;
/** Read by `elementWords` and `isHidden`; a device has no heading levels to say. */
const UNDERSTOOD: readonly string[] = ['aria-label', 'accessibilityLabel', 'aria-hidden', 'accessibilityElementsHidden', 'aria-level'];
const PLAIN_ROLES: readonly unknown[] = ['none', 'presentation', 'text', 'heading', 'header', 'img', 'image'];
/** The values that change nothing of the words. Any other (a control's role, `accessible={false}`) may. */
const PLAIN_VALUES: Readonly<Record<string, readonly unknown[]>> = {
  accessible: [true],
  role: PLAIN_ROLES,
  accessibilityRole: PLAIN_ROLES,
  importantForAccessibility: ['auto', 'yes', 'no-hide-descendants'],
};

/** Whether a prop says something to a reader that the cell's name could not repeat: a hint, a state, a label kept elsewhere. */
const saysMore = ([key, value]: [string, unknown]): boolean =>
  value !== undefined && TELLS_A_READER.test(key) && !UNDERSTOOD.includes(key) && !PLAIN_VALUES[key]?.includes(value);

/** Whether the element and all it holds are out of a reader's reach: each platform has a prop of its own for it. */
const isHidden = (props: Props): boolean =>
  props['aria-hidden'] === true
  || props.inert === true
  || (Platform.OS === 'ios'
    ? props.accessibilityElementsHidden === true
    : props.importantForAccessibility === 'no-hide-descendants');

/** Whether a style, or a box's `opacity` prop, draws nothing. */
const drawsNothing = (style: ViewStyle, opacity: unknown): boolean =>
  style.display === 'none' || style.opacity === 0 || opacity === 0;

/** Whether the element may not be drawn at all: by its look, or by its container's width (`below`). */
const mayBeUndrawn = ({ style, opacity, below }: Props): boolean => {
  const entries = [below].flat() as (Record<string, unknown> | undefined)[];
  return drawsNothing(StyleSheet.flatten(style as StyleProp<ViewStyle>) ?? {}, opacity)
    || entries.some(entry => Boolean(entry?.hidden || entry?.show));
};

/** What an element says: its own label, else what it holds. */
const labelled = (props: Props, inside: string): string => String(props['aria-label'] ?? props.accessibilityLabel ?? inside);

/** One element's words: its own label, else what it holds; null when they cannot be told, or it may hold a control. */
const elementWords = ({ type, props }: React.ReactElement<Props>): string | null => {
  if (!isKnown(type)) return null;
  if (Object.entries(props).some(isHandler)) return null;
  if (isHidden(props)) return '';
  if (mayBeUndrawn(props) || Object.entries(props).some(saysMore)) return null;
  if (type === Icon) return String(props.label ?? '');
  const inside = wordsIn(props.children, LINES.includes(type));
  return inside === null ? null : labelled(props, inside);
};

/** The words of `children`: inside a text they run on as written; pieces side by side are told apart by a space. */
const wordsIn = (children: React.ReactNode, inText: boolean): string | null => {
  const parts: string[] = [];
  for (const child of flatten(children)) {
    const words = isText(child) ? String(child) : elementWords(child as React.ReactElement<Props>);
    if (words === null) return null;
    parts.push(words);
  }
  if (inText || parts.length < 2) return parts.join('');
  return parts.map(part => part.trim()).filter(Boolean).join(' ');
};

/** Whether a node is one of the library's texts, or React Native's own. */
export const isTextElement = (node: React.ReactNode): node is React.ReactElement<{ style?: StyleProp<TextStyle> }> =>
  React.isValidElement(node) && TEXTS.includes(node.type);

const isTextNode = (node: React.ReactNode): boolean => isText(node) || isTextElement(node);

/** What a cell draws, out of the element that only tells it the cell's type. */
const inHolder = (content: React.ReactNode): React.ReactNode =>
  React.isValidElement<Props>(content) && content.type === HolderTypeContext.Provider ? content.props.children : content;

/**
 * The text a drawn cell shows: `''` for an empty one, null when what it draws
 * cannot be told in words (a control, a component of the caller's, a mark
 * with no label).
 */
export const cellText = (content: React.ReactNode): string | null => {
  const drawn = inHolder(content);
  const words = wordsIn(drawn, false);
  return words === '' && !flatten(drawn).every(isTextNode) ? null : words;
};
