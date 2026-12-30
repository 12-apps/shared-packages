import * as React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import type { BoxBaseProps } from './Box.base';
import { applyBelow, type ContainerWidths } from './box-below';
import { isUnboxed } from './box-flow.native';
import type { NativeBoxLayout } from './box-layout';
import { HIDDEN } from './box-states.native';
import { asDrawn, looking, lookout, tell, useWatch, watching, type Drawn } from './box-watch.native';
import type { RowReadable } from './row-fill.native';
import { flatChildren, type FlatChild } from '../../../platform/flat-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** HOW A BOX TREATS ITS CHILDREN AS A GROUP (native): the rule between them, the room they share, and a box with none. */

type Direction = NonNullable<ViewStyle['flexDirection']>;

const RULE = 1;
const THICKNESS = { row: { width: RULE }, column: { height: RULE } } as const;
/** The side of a rule that faces the child it belongs to. */
const TOWARDS = { column: 'marginBottom', 'column-reverse': 'marginTop', row: 'marginEnd', 'row-reverse': 'marginStart' } as const;

const SHARES = StyleSheet.create({
  // `flex` is taken back by name: react-native-web lets a child's own beat the three longhands.
  equal: { flex: 0, flexGrow: 1, flexShrink: 1, flexBasis: '0%', minWidth: 0 },
  natural: { flex: 0, flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
});

/** The views a box adds among its children (each rule, and the mark after the last one): never a child of it. */
const OWN = new WeakSet<Drawn>();
/** The boxes `hideWhenEmpty` took out of the layout: no child for a rule to stand by. */
const EMPTIED = new WeakSet<Drawn>();

const markOwn = (view: View | null): void => {
  if (view !== null) OWN.add(asDrawn(view));
};

/** Whether a child stands before `view`: `counts` says which of the views there is one. */
function follows(view: Drawn, counts: (other: Drawn) => boolean): boolean {
  let before = view.previousElementSibling;
  while (before && !counts(before)) before = before.previousElementSibling;
  return before !== null;
}

const isChild = (view: Drawn): boolean => !OWN.has(view);
const isDrawn = (view: Drawn): boolean => isChild(view) && !EMPTIED.has(view);
/** In a grid every view before the probe is a cell, and one whose child drew nothing holds nothing. */
const isFilledCell = (cell: Drawn): boolean => cell.childElementCount !== 0;

const isBox = (child: React.ReactNode): child is React.ReactElement<BoxBaseProps> =>
  React.isValidElement(child) && (child.type as RowReadable).rowReadable === true;

/** `flow="none"`: one child with no box, as on the web. No rule stands before it, and neither rule nor room reaches what it holds. */
const drawsNoBox = (child: React.ReactNode): boolean => React.isValidElement(child) && isUnboxed(child);

/** A child that is a box the screen can already be told is not drawn: hidden by its own `below`, or empty under `hideWhenEmpty`. */
const undrawn = (child: React.ReactNode, widths: ContainerWidths): boolean =>
  isBox(child) && (applyBelow(child.props, widths).hidden || (child.props.hideWhenEmpty === true && flatChildren(child.props.children).length === 0));

/** The room `share` gives, over what the child asks for itself, as on the web. A function style (a `Pressable`'s) keeps its state. */
function sharing(child: React.ReactNode, share: BoxBaseProps['share']): React.ReactNode {
  if (share === undefined || !React.isValidElement<{ style?: unknown }>(child) || isUnboxed(child)) return child;
  const own = child.props.style;
  const style = typeof own === 'function' ? (state: unknown) => [(own as (state: unknown) => StyleProp<ViewStyle>)(state), SHARES[share]] : [own, SHARES[share]];
  return React.cloneElement(child, { style });
}

/**
 * The keys of the rules that stand between nothing: a rule goes with the child
 * after it, so where that one drew nothing the next view is another rule, the
 * mark at the end or an emptied box; and a rule with no child before it goes too.
 */
function idleRules(rules: ReadonlyMap<string, View>): string[] {
  const separates = (rule: Drawn): boolean => {
    const after = rule.nextElementSibling;
    return after === undefined || (after !== null && isDrawn(after) && follows(rule, isDrawn));
  };
  return Array.from(rules).filter(([, view]) => !separates(asDrawn(view))).map(([key]) => key);
}

interface GroupProps {
  divided: boolean;
  items: readonly FlatChild[];
  direction: Direction;
  gap: number;
  widths: ContainerWidths;
}

/**
 * The children, and with `divided` a rule before each but the first, touching
 * the child it goes with as a border on that child does: the gap on that side
 * is taken back. Which children are drawn is read before the screen is painted, so a
 * rule never comes or goes in sight. The children stand in the same place with
 * the rules and without, so turning them on mounts none again.
 */
function Group({ divided, items, direction, gap, widths }: GroupProps): React.JSX.Element {
  const rules = React.useRef(new Map<string, View>()).current;
  const end = React.useRef<View | null>(null);
  const [idle, setIdle] = React.useState<readonly string[]>([]);
  const look = (): void => {
    const next = idleRules(rules);
    setIdle((last) => (last.join() === next.join() ? last : next));
  };
  useWatch(() => asDrawn(end.current).parentElement, look, false);
  const line = [
    { flexShrink: 0, alignSelf: 'stretch', backgroundColor: useUiTheme().palette.divider, [TOWARDS[direction]]: -gap } as const,
    THICKNESS[direction.startsWith('row') ? 'row' : 'column'],
  ];
  const keep = (key: string) => (view: View | null) => {
    markOwn(view);
    if (view === null) rules.delete(key);
    else rules.set(key, view);
  };
  const markEnd = (view: View | null) => {
    markOwn(view);
    end.current = view;
  };
  const first = items.findIndex(({ child }) => !undrawn(child, widths));
  const ruled = (child: React.ReactNode, index: number): boolean => divided && index > first && !drawsNoBox(child) && !undrawn(child, widths);
  return (
    <>
      {items.map(({ key, child }, index) => (
        <React.Fragment key={key}>
          {ruled(child, index) ? <View ref={keep(key)} {...looking(look)} style={[line, idle.includes(key) ? HIDDEN : null]} /> : null}
          {child}
        </React.Fragment>
      ))}
      {divided ? <View ref={markEnd} {...watching(look)} /> : null}
    </>
  );
}

/**
 * The children of a flex box as `divided` and `share` ask. The answer goes by
 * the props WRITTEN, not by their values: `divided={on}` keeps the children in
 * the same place while it is `false`, so turning it never mounts them again.
 */
export function groupChildren(children: React.ReactNode, props: BoxBaseProps, resolved: NativeBoxLayout, direction: Direction = 'column', widths: ContainerWidths): React.ReactNode {
  if (!('divided' in props) && !('share' in props)) return children;
  const { divided = false, share } = props;
  const items = flatChildren(children).map(({ key, child }) => ({ key, child: sharing(child, share) }));
  const { gap = 0, rowGap = gap, columnGap = gap } = resolved as { gap?: number; rowGap?: number; columnGap?: number };
  return <Group divided={divided} items={items} direction={direction} gap={direction.startsWith('row') ? columnGap : rowGap} widths={widths} />;
}

interface EmptyProbeProps {
  onEmpty: (empty: boolean) => void;
  counts: (view: Drawn) => boolean;
  /** A view straight inside the box, where the probe itself stands in the box's scroller. */
  mark: React.RefObject<View | null>;
}

/** Says whether a child stands before it, and tells a divided parent of the box. */
function EmptyProbe({ onEmpty, counts, mark }: EmptyProbeProps): React.JSX.Element {
  const ref = React.useRef<View>(null);
  const holder = (): Drawn | null | undefined => asDrawn(ref.current).parentElement;
  const boxOf = (): Drawn | null | undefined => (mark.current === null ? holder() : asDrawn(mark.current).parentElement);
  const look = (): void => {
    const empty = !follows(asDrawn(ref.current), counts);
    const box = boxOf();
    onEmpty(empty);
    if (!box || EMPTIED.has(box) === empty) return;
    if (empty) EMPTIED.add(box);
    else EMPTIED.delete(box);
    tell(box.parentElement);
  };
  useWatch(holder, look, counts === isFilledCell);
  // A box that no longer hides when empty is a child of its parent again. The box of a probe is the same as long as it is mounted.
  React.useLayoutEffect(() => {
    const box = boxOf();
    return () => void (box && EMPTIED.delete(box));
  }, []);
  return <View ref={ref} {...watching(look)} />;
}

/** What `hideWhenEmpty` gives a box. */
interface Emptiness {
  /** Whether the box is out of the layout: `hidden` by `below`, or with nothing drawn in it. */
  away: boolean;
  /** The view that asks, which stands after the children. */
  probe?: React.ReactNode;
  /** What a scroller puts straight inside the box, before itself. */
  mark?: React.ReactNode;
  /**
   * What the box's own view wears. On a device a box emptied by its children is
   * unseen instead, and its widths are kept: it is not as wide as it will be.
   */
  worn: (style: StyleProp<ViewStyle>) => Pick<ViewProps, 'style' | 'onLayout'>;
}

export function useEmpty(hides: boolean | undefined, hidden: boolean, children: React.ReactNode, inCells: boolean, measured: Pick<ViewProps, 'onLayout'>): Emptiness {
  const [empty, setEmpty] = React.useState(false);
  const mark = React.useRef<View>(null);
  const worn: Emptiness['worn'] = (style) => ({ style, ...measured });
  if (!hides) return { away: hidden, worn };
  const none = flatChildren(children).length === 0;
  const unseen = empty && !hidden && !none ? lookout() : undefined;
  return {
    away: hidden || empty || none,
    probe: <EmptyProbe key="empty" onEmpty={setEmpty} counts={inCells ? isFilledCell : isChild} mark={mark} />,
    mark: <View ref={mark} style={HIDDEN} />,
    worn: unseen ? () => ({ style: unseen }) : worn,
  };
}
