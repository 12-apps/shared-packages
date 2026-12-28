import * as React from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { flatChildren } from '../../../platform/flat-children';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';

/**
 * Whether a field is drawn by a child of an inline form that shares its line
 * (`<Campo>Nome</Campo>`, which holds words): the field asks for a whole one
 * itself. A field deeper down is laid out by the box that holds it.
 */
export const InlineFormContext = React.createContext(false);

/** What a child may say about its share of a line (as `style`, or as a `Box`'s own props), and what says how it is laid out. */
interface InlineChild {
  style?: StyleProp<ViewStyle>;
  flex?: number;
  grow?: number;
  basis?: number | string;
  position?: string;
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}

type InlineElement = React.ReactElement<InlineChild>;

/** Shares its line, takes one, or takes one once it is seen to draw something. */
export type Line = 'shares' | 'line' | 'measured';

const NO_SHARE = { flex: undefined, grow: undefined, basis: undefined } as const;

const isAsked = (share: unknown): boolean => share !== undefined;

/** A child's own `style`, or nothing where only a `Pressable` can read it: there it may be a function. */
const styleOf = ({ style }: InlineChild): ViewStyle =>
  typeof style === 'function' ? {} : (StyleSheet.flatten(style) ?? {});

/** A child's `style` without its share of a line, or nothing when it names none. */
function styleWithoutShare(props: InlineChild): ViewStyle | undefined {
  const { flex, flexGrow, flexShrink: _shrink, flexBasis, ...rest } = styleOf(props);
  return [flex, flexGrow, flexBasis].some(isAsked) ? rest : undefined;
}

/** Whether a child holds words, as a button, a chip or a link does; the space JSX keeps between two elements is none. */
const holdsWords = ({ children }: InlineChild): boolean =>
  [children].flat(Infinity).some((node) => typeof node === 'number' || (typeof node === 'string' && node.trim() !== ''));

/** A provider, a Suspense or a Fragment, which draws nothing of its own. Its `$$typeof` is how React tells a provider. */
const isSeenThrough = (type: unknown): boolean =>
  typeof type === 'symbol' ||
  (type as { $$typeof?: symbol }).$$typeof === (InlineFormContext.Provider as unknown as { $$typeof: symbol }).$$typeof ||
  (type as InlineLevel).inlineLevel === seenThrough;

/** Whether a child is placed out of the flow, where there is no line to take. */
const isOutOfFlow = (props: InlineChild): boolean =>
  props.position === 'absolute' || props.position === 'fixed' || styleOf(props).position === 'absolute';

/** The line of a component of the caller's, which says nothing of itself. */
const lineOfCallers = (props: InlineChild): Line =>
  ![props.flex, props.grow, props.basis].some(isAsked) && holdsWords(props) ? 'shares' : 'measured';

/** How what a child holds is laid out: one that takes a line takes it for all of them. */
function lineOfAll(held: React.ReactNode): Line {
  const lines = flatChildren(held).map(({ child }) => (React.isValidElement<InlineChild>(child) ? lineOf(child) : 'shares'));
  return lines.find((line) => line === 'line') ?? lines.find((line) => line === 'measured') ?? 'shares';
}

/**
 * How the web lays a child out. The library's own components say so themselves
 * (`inlineLevel`). What a component of the caller's draws cannot be seen from
 * here: it shares its line only when it holds words, as a button does, because
 * one that draws a box of fields is only as wide as their labels when it
 * shares; and it may draw nothing at all, so its line is measured.
 */
export function lineOf({ type, props }: InlineElement): Line {
  if (isOutOfFlow(props)) return 'shares';
  if (isSeenThrough(type)) return lineOfAll(props.children);
  const { inlineLevel } = type as InlineLevel;
  if (inlineLevel === undefined) return lineOfCallers(props);
  const answer = typeof inlineLevel === 'function' ? inlineLevel({ ...props }) : inlineLevel;
  if (typeof answer === 'object') return lineOfAll(answer.holds);
  return answer ? 'shares' : 'line';
}

/**
 * The line a child is given. It is the same two elements for the three kinds,
 * and only their style and value change: a child whose kind changes while it is
 * mounted (a field whose error appears, a button that turns full width) keeps
 * its state, its text and its focus. `contents` is a box that lays nothing out.
 *
 * What may draw nothing is given no room while it does: on the web an empty
 * child breaks no line. The margin takes back the line's width rather than the
 * width itself going, so what is measured is laid out the same either way and
 * the measure never undoes itself. Its height is its content's own, never that
 * of a taller child beside it. A whole line is measured too, because one that
 * comes to be `measured` with the size it already had is not measured again.
 */
function InlineLine({ line, children }: { line: Line; children: React.ReactNode }): React.JSX.Element {
  const [empty, setEmpty] = React.useState(false);
  // `contents` is always 0 high, which says nothing of the line that comes after it.
  if (line === 'shares' && empty) setEmpty(false);
  const measure = (event: LayoutChangeEvent): void => setEmpty(event.nativeEvent.layout.height === 0);
  return (
    <InlineFormContext.Provider value={line === 'shares'}>
      <View onLayout={measure} style={[styles[line], line === 'measured' && empty ? styles.empty : null]}>
        {children}
      </View>
    </InlineFormContext.Provider>
  );
}

/**
 * One child of an inline form. The web's inline form is a block, where a share
 * of a line (`flex: 1`) means nothing; here the children are flex items, and
 * one that starts from a basis of 0 is left no width beside a full-width one.
 * So the share is taken off, and what the web gives a line takes a whole one.
 * The line is a column: a share left on the child would be one of its height.
 */
function inlineItem(child: React.ReactNode, key: string): React.ReactNode {
  if (!React.isValidElement<InlineChild>(child)) return child;
  if (isSeenThrough(child.type)) {
    const { children, fallback } = child.props;
    return React.cloneElement(child, { key, ...(fallback ? { fallback: inlineItems(fallback) } : {}) }, inlineItems(children));
  }
  const own = styleWithoutShare(child.props);
  const item = React.cloneElement(child, { key, ...NO_SHARE, ...(own ? { style: own } : {}) });
  return (
    <InlineLine key={key} line={lineOf(child)}>
      {item}
    </InlineLine>
  );
}

/** The children a Fragment with no key holds, where it is all there is: React reads it as if it were not there. */
const unwrapped = (children: React.ReactNode): React.ReactNode =>
  React.isValidElement<InlineChild>(children) && children.type === React.Fragment && children.key === null
    ? children.props.children
    : children;

/**
 * The children of an inline form, each given the line the web gives it. The
 * key a Fragment's child gets is the one it has in a list in the same place
 * (`.1:0`, for `.1/.0`): React keeps a child when one is swapped for the other.
 */
export function inlineItems(children: React.ReactNode): React.ReactNode[] {
  return flatChildren(unwrapped(children)).map(({ key, child }) => inlineItem(child, key.replaceAll('/.', ':')));
}

const WHOLE_LINE = { width: '100%', position: 'static' } as const;

// Static, all of them, so what a container places over the form is still placed against the form.
const styles = StyleSheet.create({
  shares: {
    display: 'contents',
    position: 'static',
  },
  line: WHOLE_LINE,
  measured: {
    ...WHOLE_LINE,
    alignSelf: 'flex-start',
  },
  empty: {
    marginEnd: '-100%',
  },
});
