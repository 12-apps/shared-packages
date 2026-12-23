import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type TextStyle } from 'react-native';

import { DRAWER_CONTENT_MIN_HEIGHT, DRAWER_CONTENT_PADDING_UNITS } from './Drawer.metrics';
import type { DrawerContentProps } from './Drawer.types.native';
import { fieldOf, revealFocusedField, type FieldScroller, type ScrollerNode } from '../../../platform/focused-field.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

export const bodyText = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: theme.palette.text.primary,
});

type ScrollerProps = Pick<
  React.ComponentProps<typeof ScrollView>,
  'onFocus' | 'onLayout' | 'onContentSizeChange'
> & { ref?: React.Ref<ScrollView> };

/** What `DrawerContent` draws. `scroller` is the drawer's own, so it stays off the public props. */
function ContentScroller({
  children,
  padding = true,
  scroller,
  ...others
}: DrawerContentProps & { scroller?: ScrollerProps }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <ScrollView
      {...scroller}
      testID={resolveTestId(others, 'drawer-content')}
      style={styles.scroller}
      contentContainerStyle={{ padding: padding ? theme.spacing(DRAWER_CONTENT_PADDING_UNITS) : 0 }}
      // With nothing left of its own to scroll, a drag here belongs to the drawer's scroller.
      alwaysBounceVertical={false}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
    >
      {renderTextChildren(children, bodyText(theme))}
    </ScrollView>
  );
}

export function DrawerContent(props: DrawerContentProps): React.JSX.Element {
  return <ContentScroller {...props} />;
}

DrawerContent.displayName = 'DrawerContent';
(DrawerContent as InlineLevel).inlineLevel = false;

const isContent = (child: React.ReactNode): child is React.ReactElement<DrawerContentProps> =>
  React.isValidElement(child) && child.type === DrawerContent;

/** What `revealFocusedField` needs of a scroller, and the props that keep it. */
function useScroller(): { at: React.RefObject<FieldScroller>; props: ScrollerProps } {
  const at = React.useRef<FieldScroller>({ node: null, field: null });
  const props = React.useMemo<ScrollerProps>(
    () => ({
      ref: (node) => {
        at.current.node = node as unknown as ScrollerNode | null;
      },
      onFocus: (event) => {
        at.current.field = fieldOf(event);
      },
    }),
    [],
  );
  return { at, props };
}

/** What stands above and below the content, and the height the content needs. */
interface Column {
  above: number;
  /** `null` when the device could not measure it. */
  below: number | null;
  needed: number;
}

/**
 * The least the column may be: what stands around the content, and enough of
 * the content to scroll in. A sibling with `flex: 1` takes a share of what this
 * adds, so `above` or `below` can grow with the answer; the content is at its
 * least by then, so the next answer is the last.
 *
 * With `below` unknown there is none, and the drawer scrolls everything: the
 * foot is out of view then, never out of reach.
 */
const leastHeight = ({ above, below, needed }: Column): number | null =>
  below === null ? null : above + Math.min(needed, DRAWER_CONTENT_MIN_HEIGHT) + below;

/** How far down `ancestor` a view starts, scrolling left out; `null` when that cannot be told. */
const topWithin = (view: View, ancestor: ScrollerNode): Promise<number | null> =>
  new Promise((resolve) => {
    view.measureLayout(
      ancestor as unknown as Parameters<View['measureLayout']>[0],
      (_x, y) => resolve(y),
      () => resolve(null),
    );
  });

function useColumn(scroller: React.RefObject<FieldScroller>): {
  minHeight: number | null;
  measure: (part: Partial<Column>) => void;
  /** At the content's foot and at the column's; `below` is what lies between them. */
  foot: React.RefObject<View | null>;
  end: React.RefObject<View | null>;
  measureBelow: () => Promise<void>;
} {
  const [column, setColumn] = React.useState<Column>({ above: 0, below: 0, needed: 0 });
  const foot = React.useRef<View>(null);
  const end = React.useRef<View>(null);
  const measure = React.useCallback((part: Partial<Column>) => {
    setColumn((was) => {
      const next = { ...was, ...part };
      const [from, to] = [leastHeight(was), leastHeight(next)];
      // Under a pixel is rounding, not a change.
      return from !== null && to !== null && Math.abs(to - from) < 1 ? was : next;
    });
  }, []);
  // React Native measures a view against an ancestor only, never against a sibling, so
  // both marks are placed in the drawer's scroller. Asked for together: one layout answers.
  const measureBelow = React.useCallback(async () => {
    const { node } = scroller.current;
    if (!node || !foot.current || !end.current) return;
    const [from, to] = await Promise.all([topWithin(foot.current, node), topWithin(end.current, node)]);
    measure({ below: from === null || to === null ? null : to - from });
  }, [measure, scroller]);
  return { minHeight: leastHeight(column), measure, foot, end, measureBelow };
}

/**
 * The paper's children, in the native stand-in for MUI's `overflow-y: auto`
 * paper: a `ScrollView`, since the native paper clips. It scrolls everything
 * inside it, so nothing a caller puts there is ever out of reach.
 *
 * With a single `DrawerContent` standing directly in the drawer, the column
 * shrinks to the scroller's height, so the content scrolls and the header and
 * foot stay in view. It shrinks no further than `leastHeight`: in a shorter
 * room the drawer scrolls the little that is left over, and the content goes
 * on scrolling by itself. The content never changes scrollers, so no scroll
 * position is ever handed over, or lost.
 *
 * Behind a wrapper the drawer cannot know that the wrapper would shrink, and
 * one that does not would lose the foot, so there it scrolls everything.
 */
export function DrawerBody({ children }: { children: React.ReactNode }): React.JSX.Element {
  const outer = useScroller();
  const inner = useScroller();
  const { minHeight, measure, foot, end, measureBelow } = useColumn(outer.at);
  const room = React.useRef(0);

  const slots = React.Children.toArray(children);
  const pinned = slots.filter(isContent).length === 1;

  // Less room means the keyboard opened, or grew. More room hides nothing.
  const onRoom = (event: LayoutChangeEvent): void => {
    const next = event.nativeEvent.layout.height;
    const shrank = next < room.current;
    room.current = next;
    if (shrank) void revealFocusedField([inner.at.current, outer.at.current]);
  };
  const scroller: ScrollerProps = {
    ...inner.props,
    onLayout: ({ nativeEvent: { layout } }) => measure({ above: layout.y }),
    onContentSizeChange: (_width, needed) => measure({ needed }),
  };

  return (
    <ScrollView
      {...outer.props}
      style={styles.scroller}
      contentContainerStyle={pinned && minHeight !== null ? [styles.pinnedColumn, { minHeight }] : styles.column}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={onRoom}
    >
      {slots.map((slot) =>
        isContent(slot) ? (
          // The same elements pinned or not, so a second content remounts nothing.
          <React.Fragment key={slot.key}>
            <ContentScroller {...slot.props} scroller={pinned ? scroller : undefined} />
            {pinned ? <View ref={foot} collapsable={false} onLayout={measureBelow} /> : null}
          </React.Fragment>
        ) : (
          slot
        ),
      )}
      {pinned ? <View ref={end} collapsable={false} onLayout={measureBelow} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  /** Fills a paper of a fixed height, and shrinks to scroll inside one that hugs its content. */
  scroller: { flexGrow: 1, flexShrink: 1 },
  /** At least the scroller's height, so a wrapper that grows still fills the panel. */
  column: { flexGrow: 1 },
  pinnedColumn: { flexGrow: 1, flexShrink: 1 },
});
