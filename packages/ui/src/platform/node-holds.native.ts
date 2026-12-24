/**
 * What an element handed to a control holds, told by its props and nothing else.
 *
 * A wrapper such as `Tooltip` reads a control from outside, so it cannot know
 * what a component of the caller's draws: one counts as holding words and a
 * control that still works. Only strings, numbers, fragments, lists, React
 * Native's `Text` and `View`, and the library's `Icon` are looked into.
 */
import * as React from 'react';
import { Text, View } from 'react-native';

import { Icon } from '../icons/Icon.native';

export interface NodeHolds {
  /** Whether something in it may take a press. */
  control: boolean;
  /** The words it shows; `null` where the props do not tell them all. */
  words: string | null;
}

const NOTHING: NodeHolds = { control: false, words: '' };
const UNKNOWN: NodeHolds = { control: true, words: null };

const PRESSES = ['onPress', 'onClick', 'onLongPress', 'onPressIn', 'onPressOut', 'onTouchEnd', 'onResponderRelease'];
const NAMES = ['label', 'aria-label', 'accessibilityLabel'];

type Held = Record<string, unknown> & { children?: React.ReactNode };

const has = (props: Held, keys: string[]): boolean => keys.some((key) => Boolean(props[key]));

function together(nodes: React.ReactNode[]): NodeHolds {
  const each = nodes.map(nodeHolds);
  return {
    control: each.some((one) => one.control),
    words: each.some((one) => one.words === null) ? null : each.map((one) => one.words).join(''),
  };
}

function elementHolds({ type, props }: React.ReactElement<Held>): NodeHolds {
  if (has(props, PRESSES)) return UNKNOWN;
  if (type === React.Fragment) return nodeHolds(props.children);
  if (type === Icon) return { control: false, words: has(props, NAMES) ? null : '' };
  if (type !== Text && type !== View) return UNKNOWN;
  const { control, words } = nodeHolds(props.children);
  // Words drawn in a box of their own are not read for it: only an empty one is known.
  return { control, words: words === '' && !has(props, NAMES) ? '' : null };
}

export function nodeHolds(node: React.ReactNode): NodeHolds {
  if (node === null || node === undefined || typeof node === 'boolean') return NOTHING;
  if (typeof node === 'string' || typeof node === 'number') return { control: false, words: String(node) };
  if (Array.isArray(node)) return together(node);
  return React.isValidElement<Held>(node) ? elementHolds(node) : UNKNOWN;
}
