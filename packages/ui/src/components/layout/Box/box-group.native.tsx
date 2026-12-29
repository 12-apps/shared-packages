import * as React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { BoxBaseProps } from './Box.base';
import { applyBelow, type ContainerWidths } from './box-below';
import { opensInGrid } from './box-flow.native';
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

const isBox = (child: React.ReactNode): child is React.ReactElement<BoxBaseProps> =>
  React.isValidElement(child) && (child.type as RowReadable).rowReadable === true;

/** A child that is a box the screen can already be told is not drawn: hidden by its own `below`, or empty under `hideWhenEmpty`. */
const undrawn = (child: React.ReactNode, widths: ContainerWidths): boolean =>
  isBox(child) && (applyBelow(child.props, widths).hidden || (child.props.hideWhenEmpty === true && flatChildren(child.props.children).length === 0));

/** The room `share` gives, over what the child asks for itself, as on the web. A function style (a `Pressable`'s) keeps its state. */
function sharing(child: React.ReactNode, share: BoxBaseProps['share']): React.ReactNode {
  if (share === undefined || !React.isValidElement<{ style?: unknown }>(child)) return child;
  const own = child.props.style;
  const style = typeof own === 'function' ? (state: unknown) => [(own as (state: unknown) => StyleProp<ViewStyle>)(state), SHARES[share]] : [own, SHARES[share]];
  return React.cloneElement(child, { style });
}

/**
 * The keys of the rules that stand between nothing: a rule goes with the child
 * after it, so where that one's component rendered nothing the next thing
 * drawn is another rule, or none; and a rule with no child before it goes too.
 */
function idleRules(rules: ReadonlyMap<string, View>): string[] {
  const views = new Set(Array.from(rules.values(), asDrawn));
  const follows = (rule: Drawn): boolean => {
    let before = rule.previousElementSibling;
    while (before && views.has(before)) before = before.previousElementSibling;
    return before !== null;
  };
  const separates = (rule: Drawn): boolean => {
    const after = rule.nextElementSibling;
    return after === undefined || (after !== null && !views.has(after) && follows(rule));
  };
  return Array.from(rules).filter(([, view]) => !separates(asDrawn(view))).map(([key]) => key);
}

interface DividedProps {
  items: readonly FlatChild[];
  direction: Direction;
  gap: number;
  widths: ContainerWidths;
}

/**
 * The children with a rule before each but the first, touching the child it
 * goes with as a border on that child does: the gap on that side is taken
 * back. Which children are drawn is read before the screen is painted, so a
 * rule never comes or goes in sight.
 */
function Divided({ items, direction, gap, widths }: DividedProps): React.JSX.Element {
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
    if (view === null) rules.delete(key);
    else rules.set(key, view);
  };
  const first = items.findIndex(({ child }) => !undrawn(child, widths));
  return (
    <>
      {items.map(({ key, child }, index) => (
        <React.Fragment key={key}>
          {index > first && !undrawn(child, widths) ? <View ref={keep(key)} style={[line, idle.includes(key) ? HIDDEN : null]} /> : null}
          {child}
        </React.Fragment>
      ))}
    </>
  );
}

/** The children of a flex box as `divided` and `share` ask. */
export function groupChildren(children: React.ReactNode, { divided, share }: BoxBaseProps, resolved: NativeBoxLayout, direction: Direction = 'column', widths: ContainerWidths): React.ReactNode {
  if (!divided && share === undefined) return children;
  const items = flatChildren(children, '', opensInGrid).map(({ key, child }) => ({ key, child: sharing(child, share) }));
  if (!divided) return items.map(({ key, child }) => <React.Fragment key={key}>{child}</React.Fragment>);
  const { gap = 0, rowGap = gap, columnGap = gap } = resolved as { gap?: number; rowGap?: number; columnGap?: number };
  return <Divided items={items} direction={direction} gap={direction.startsWith('row') ? columnGap : rowGap} widths={widths} />;
}

/** Says, before the screen is painted, whether anything is drawn beside it. */
function EmptyProbe({ onEmpty }: { onEmpty: (empty: boolean) => void }): React.JSX.Element {
  const ref = React.useRef<View>(null);
  React.useLayoutEffect(() => {
    onEmpty(asDrawn(ref.current).parentElement?.childElementCount === 1);
  });
  return <View ref={ref} style={HIDDEN} />;
}

/** `hideWhenEmpty`: whether the box is out of the layout (`hidden` by `below`, or with nothing drawn in it), and the probe that asks. */
export function useEmpty(hides: boolean | undefined, hidden: boolean, children: React.ReactNode): [boolean, React.ReactNode] {
  const [empty, setEmpty] = React.useState(false);
  if (!hides) return [hidden, null];
  return [hidden || empty || flatChildren(children).length === 0, <EmptyProbe key="empty" onEmpty={setEmpty} />];
}
