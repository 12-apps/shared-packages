import * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import { flatten, isText } from '../../../platform/text-runs';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Heading } from '../../typography/Heading/Heading.native';
import { Paragraph } from '../../typography/Paragraph/Paragraph.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * The words a drawn cell shows, read off its elements. A name makes the cell
 * one element on a device, so a cell is read only when nothing in it can be
 * pressed: the library's texts, boxes and icons are looked into, and any
 * other component, or one with a handler, leaves the cell unread.
 */

type Props = Record<string, unknown> & { children?: React.ReactNode };

const TEXTS: readonly unknown[] = [RNText, Text, Heading, Paragraph];
const BOXES: readonly unknown[] = [View, Box, Stack];

/** Whether a prop is a handler that may be how the element is pressed: any but the layout's. */
const isHandler = ([key, value]: [string, unknown]): boolean =>
  key !== 'onLayout' && /^on[A-Z]/.test(key) && typeof value === 'function';

/** One element's words: its own label, else what it holds; null when it may hold a control. */
const elementWords = ({ type, props }: React.ReactElement<Props>): string | null => {
  const text = TEXTS.includes(type);
  if (!text && !BOXES.includes(type) && type !== Icon) return null;
  if (Object.entries(props).some(isHandler)) return null;
  if (props['aria-hidden'] === true) return '';
  if (type === Icon) return String(props.label ?? '');
  const inside = wordsIn(props.children, text);
  return inside === null ? null : String(props['aria-label'] ?? inside);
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

const isTextNode = (node: React.ReactNode): boolean =>
  isText(node) || (React.isValidElement(node) && TEXTS.includes(node.type));

/**
 * The text a drawn cell shows: `''` for an empty one, null when what it draws
 * cannot be told in words (a control, a component of the caller's, a mark
 * with no label).
 */
export const cellText = (content: React.ReactNode): string | null => {
  const words = wordsIn(content, false);
  return words === '' && !flatten(content).every(isTextNode) ? null : words;
};
