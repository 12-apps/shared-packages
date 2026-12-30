import * as React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { BoxBaseProps } from './Box.base';
import { applyBelow, type ContainerWidths } from './box-below';
import { isUnboxed } from './box-flow.native';
import type { NativeBoxLayout } from './box-layout';
import { HIDDEN } from './box-states.native';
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
  equal: { flexGrow: 1, flexShrink: 1, flexBasis: '0%', minWidth: 0 },
  natural: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
});

/** The part of the element tree both platforms can be asked for. A React Native without it answers nothing. */
interface Drawn {
  childElementCount?: number;
  parentElement?: Drawn | null;
  previousElementSibling?: Drawn | null;
  nextElementSibling?: Drawn | null;
}

const asDrawn = (view: View | null | undefined): Drawn => (view ?? {}) as unknown as Drawn;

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
  const [idle, setIdle] = React.useState<readonly string[]>([]);
  // After every render: a child may have started or stopped drawing.
  React.useLayoutEffect(() => {
    const next = idleRules(rules);
    setIdle((last) => (last.join() === next.join() ? last : next));
  });
  const line = [
    { flexShrink: 0, alignSelf: 'stretch', backgroundColor: useUiTheme().palette.divider, [TOWARDS[direction]]: -gap } as const,
    THICKNESS[direction.startsWith('row') ? 'row' : 'column'],
  ];
  const keep = (key: string) => (view: View | null) => {
    markOwn(view);
    if (view === null) rules.delete(key);
    else rules.set(key, view);
  };
  const first = items.findIndex(({ child }) => !undrawn(child, widths));
  const ruled = (child: React.ReactNode, index: number): boolean => divided && index > first && !drawsNoBox(child) && !undrawn(child, widths);
  return (
    <>
      {items.map(({ key, child }, index) => (
        <React.Fragment key={key}>
          {ruled(child, index) ? <View ref={keep(key)} style={[line, idle.includes(key) ? HIDDEN : null]} /> : null}
          {child}
        </React.Fragment>
      ))}
      {divided ? <View ref={markOwn} style={HIDDEN} /> : null}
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

/** Says, before the screen is painted, whether a child stands before it, and tells a divided parent of the box. */
function EmptyProbe({ onEmpty, counts, mark }: EmptyProbeProps): React.JSX.Element {
  const ref = React.useRef<View>(null);
  React.useLayoutEffect(() => {
    const probe = asDrawn(ref.current);
    const empty = !follows(probe, counts);
    const box = (mark.current === null ? probe : asDrawn(mark.current)).parentElement;
    onEmpty(empty);
    if (!empty || !box) return undefined;
    EMPTIED.add(box);
    return () => void EMPTIED.delete(box);
  });
  return <View ref={ref} style={HIDDEN} />;
}

/**
 * `hideWhenEmpty`: whether the box is out of the layout (`hidden` by `below`,
 * or with nothing drawn in it), the probe that asks, which stands after the
 * children, and the mark a scroller puts straight inside the box, before it.
 */
export function useEmpty(hides: boolean | undefined, hidden: boolean, children: React.ReactNode, inCells: boolean): [boolean, React.ReactNode, React.ReactNode] {
  const [empty, setEmpty] = React.useState(false);
  const mark = React.useRef<View>(null);
  if (!hides) return [hidden, null, null];
  const probe = <EmptyProbe key="empty" onEmpty={setEmpty} counts={inCells ? isFilledCell : isChild} mark={mark} />;
  return [hidden || empty || flatChildren(children).length === 0, probe, <View ref={mark} style={HIDDEN} />];
}
