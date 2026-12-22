import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type TextStyle } from 'react-native';

import { DRAWER_CONTENT_MIN_HEIGHT, DRAWER_CONTENT_PADDING_UNITS } from './Drawer.metrics';
import type { DrawerContentProps } from './Drawer.types.native';
import { fieldOf, revealFocusedField, type FieldScroller } from '../../../platform/focused-field.native';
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
  'onFocus' | 'onLayout' | 'onContentSizeChange' | 'onScroll' | 'scrollEventThrottle'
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

const isContent = (child: React.ReactNode): child is React.ReactElement<DrawerContentProps> =>
  React.isValidElement(child) && child.type === DrawerContent;

/** What `revealFocusedField` needs of a scroller, and the props that keep it. */
function useScroller(): { at: React.RefObject<FieldScroller>; props: ScrollerProps } {
  const at = React.useRef<FieldScroller>({ node: null, field: null, offset: 0, length: 0 });
  const props = React.useMemo<ScrollerProps>(
    () => ({
      ref: (node) => {
        // React Native's types leave out that a `ScrollView`'s ref is its host view too.
        at.current.node = node as unknown as FieldScroller['node'];
      },
      onFocus: (event) => {
        at.current.field = fieldOf(event);
      },
      onScroll: (event) => {
        at.current.offset = event.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
    }),
    [],
  );
  return { at, props };
}

/** What stands above and below the content, and the height the content needs. */
interface Column {
  above: number;
  below: number;
  needed: number;
}

/**
 * The least the column may be: what stands around the content, and enough of
 * the content to scroll in. None of the three numbers depends on the answer,
 * so there is nothing to settle and nothing to switch.
 */
const leastHeight = ({ above, below, needed }: Column): number =>
  above + Math.min(needed, DRAWER_CONTENT_MIN_HEIGHT) + below;

function useColumn(): {
  minHeight: number;
  measure: (part: Partial<Column>) => void;
  /** At the content's foot and at the column's; `below` is what lies between them. */
  foot: React.RefObject<View | null>;
  end: React.RefObject<View | null>;
  measureBelow: () => void;
} {
  const [column, setColumn] = React.useState<Column>({ above: 0, below: 0, needed: 0 });
  const foot = React.useRef<View>(null);
  const end = React.useRef<View>(null);
  const measure = React.useCallback((part: Partial<Column>) => {
    setColumn((was) => {
      const next = { ...was, ...part };
      // Under a pixel is rounding, not a change.
      return Math.abs(leastHeight(next) - leastHeight(was)) < 1 ? was : next;
    });
  }, []);
  // One measurement of two points of the same layout, never the difference of two events.
  const measureBelow = React.useCallback(() => {
    if (foot.current) end.current?.measureLayout(foot.current, (_x, below) => measure({ below }));
  }, [measure]);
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
  const { minHeight, measure, foot, end, measureBelow } = useColumn();
  const room = React.useRef(0);

  const slots = React.Children.toArray(children);
  const pinned = slots.filter(isContent).length === 1;

  // Less room means the keyboard opened, or grew. More room hides nothing.
  const onRoom = (event: LayoutChangeEvent): void => {
    const next = event.nativeEvent.layout.height;
    const shrank = next < room.current;
    room.current = next;
    if (!shrank) return;
    // The column's own report of its height comes after this one's.
    if (pinned) outer.at.current.length = minHeight;
    void revealFocusedField([inner.at.current, outer.at.current]);
  };
  const scroller: ScrollerProps = {
    ...inner.props,
    onLayout: ({ nativeEvent: { layout } }) => measure({ above: layout.y }),
    onContentSizeChange: (_width, needed) => {
      inner.at.current.length = needed;
      measure({ needed });
    },
  };

  return (
    <ScrollView
      {...outer.props}
      style={styles.scroller}
      contentContainerStyle={pinned ? [styles.pinnedColumn, { minHeight }] : styles.column}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={onRoom}
      onContentSizeChange={(_width, length) => {
        outer.at.current.length = length;
      }}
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
