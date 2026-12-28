/**
 * What an element handed to a control holds, told by its props and nothing else.
 *
 * A wrapper such as `Tooltip` reads a control from outside, so it cannot know
 * what a component of the caller's draws: one counts as holding words and a
 * control that still works. Only strings, numbers, fragments, lists, React
 * Native's `Text` and `View`, and the library's `Icon` are looked into.
 */
import * as React from 'react';
import { Platform, Text, View } from 'react-native';

import { Icon } from '../icons/Icon.native';

export interface NodeHolds {
  /** Whether a press handler is among the props seen. */
  press: boolean;
  /** Whether something in it may take a press: one seen, or a component that is not looked into. */
  control: boolean;
  /** The words it shows; `null` where the props do not tell them all. */
  words: string | null;
}

const NOTHING: NodeHolds = { press: false, control: false, words: '' };
const UNKNOWN: NodeHolds = { press: false, control: true, words: null };
const PRESSED: NodeHolds = { press: true, control: true, words: null };

/** What is taken for a press on a component of the caller's, whose other props may mean anything. */
const PRESSES = ['onPress', 'onClick', 'onLongPress', 'onPressIn', 'onPressOut', 'onTouchEnd', 'onResponderRelease'];

type Held = Record<string, unknown> & { children?: React.ReactNode };

/** On `Text`, `View` and `Icon`, any handler but the layout's may be how it is pressed. */
const isHandler = ([key, value]: [string, unknown]): boolean =>
  key !== 'onLayout' && /^on[A-Z]/.test(key) && typeof value === 'function';

/** A prop a screen reader may say something for. */
const isSpoken = ([key, value]: [string, unknown]): boolean =>
  value !== undefined && value !== null && /^(aria-|accessibility|label$)/.test(key);

const isLookedInto = (type: unknown): boolean => [Text, View, Icon].includes(type as never);

function together(nodes: React.ReactNode[]): NodeHolds {
  const each = nodes.map(nodeHolds);
  return {
    press: each.some((one) => one.press),
    control: each.some((one) => one.control),
    words: each.some((one) => one.words === null) ? null : each.map((one) => one.words).join(''),
  };
}

function elementHolds({ type, props }: React.ReactElement<Held>): NodeHolds {
  if (type === React.Fragment) return nodeHolds(props.children);
  if (!isLookedInto(type)) return PRESSES.some((key) => Boolean(props[key])) ? PRESSED : UNKNOWN;
  const set = Object.entries(props);
  if (set.some(isHandler)) return PRESSED;
  const spoken = set.some(isSpoken);
  if (type === Icon) return { press: false, control: false, words: spoken ? null : '' };
  const inside = nodeHolds(props.children);
  // Words drawn in a box of their own are not read for it: only an empty one is known.
  return { ...inside, words: inside.words === '' && !spoken ? '' : null };
}

export function nodeHolds(node: React.ReactNode): NodeHolds {
  if (node === null || node === undefined || typeof node === 'boolean') return NOTHING;
  if (typeof node === 'string' || typeof node === 'number') return { press: false, control: false, words: String(node) };
  if (Array.isArray(node)) return together(node);
  return React.isValidElement<Held>(node) ? elementHolds(node) : UNKNOWN;
}

/**
 * Whether something in it may still work. A browser's disabled box hands no
 * click on, so there only a press seen in the props leaves the cover off it.
 */
export function holdsControl(node: React.ReactNode): boolean {
  const { press, control } = nodeHolds(node);
  return Platform.OS === 'web' ? press : control;
}
