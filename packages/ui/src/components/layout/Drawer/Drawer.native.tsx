import * as React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { resolveDrawerAnchor } from './Drawer.base';
import {
  DRAWER_CONTENT_MIN_HEIGHT,
  DRAWER_CONTENT_PADDING_UNITS,
  DRAWER_GLASS,
  DRAWER_HEADER,
  DRAWER_WIDTH,
} from './Drawer.metrics';
import type { DrawerContentProps, DrawerHeaderProps, DrawerProps } from './Drawer.types.native';
import { EdgePanel, type EdgePanelBackdrop } from './EdgePanel.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { CloseButton } from '../../../platform/close-button.native';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

const bodyText = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: theme.palette.text.primary,
});

function glassSurface(theme: UiTheme): ViewStyle {
  const { shadow } = DRAWER_GLASS;
  return {
    backgroundColor: alpha(theme.palette.background.paper, DRAWER_GLASS.nativeBackgroundAlpha),
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: alpha(theme.palette.primary.main, DRAWER_GLASS.borderAlpha),
    boxShadow: drop(shadow.offsetY, shadow.blurRadius, alpha(BLACK, shadow.alpha)),
  };
}

function backdropOf(backdrop: boolean, hideBackdrop: boolean): EdgePanelBackdrop {
  if (hideBackdrop) return 'none';
  return backdrop ? 'scrim' : 'clear';
}

interface ContentScrollerProps extends DrawerContentProps {
  /** Told the height the content is given and the height it needs, as each changes. */
  onRoom?: (room: { given?: number; needed?: number }) => void;
}

/** What `DrawerContent` draws. `onRoom` is the drawer's own, so it stays off the public props. */
function ContentScroller({ children, padding = true, onRoom, ...others }: ContentScrollerProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <ScrollView
      testID={resolveTestId(others, 'drawer-content')}
      style={styles.scroller}
      contentContainerStyle={{ padding: padding ? theme.spacing(DRAWER_CONTENT_PADDING_UNITS) : 0 }}
      // With nothing of its own to scroll, a drag here belongs to the drawer's scroller.
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={onRoom && ((event) => onRoom({ given: event.nativeEvent.layout.height }))}
      onContentSizeChange={onRoom && ((_width, needed) => onRoom({ needed }))}
    >
      {renderTextChildren(children, bodyText(theme))}
    </ScrollView>
  );
}

type ContentElement = React.ReactElement<DrawerContentProps>;

const isContent = (child: React.ReactNode): child is ContentElement =>
  React.isValidElement(child) && child.type === DrawerContent;

/**
 * Whether the column may be held to the scroller's height, given how much of it
 * the content was left. A column whose content was squeezed out is released,
 * and tried again only once the scroller is taller than it was then: the
 * scroller's height does not depend on the answer, so the two never alternate.
 */
function useRoomForContent(): {
  hasRoom: boolean;
  onScrollerLayout: (event: LayoutChangeEvent) => void;
  onRoom: NonNullable<ContentScrollerProps['onRoom']>;
} {
  const [releasedAt, setReleasedAt] = React.useState<number | null>(null);
  const height = React.useRef(Infinity);
  const room = React.useRef({ given: Infinity, needed: 0 });
  const onScrollerLayout = React.useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    height.current = next;
    setReleasedAt((at) => (at === null || next > at + 1 ? null : Math.min(at, next)));
  }, []);
  const onRoom = React.useCallback((change: { given?: number; needed?: number }) => {
    room.current = { ...room.current, ...change };
    const { given, needed } = room.current;
    if (given + 1 < Math.min(needed, DRAWER_CONTENT_MIN_HEIGHT)) setReleasedAt((at) => at ?? height.current);
  }, []);
  return { hasRoom: releasedAt === null, onScrollerLayout, onRoom };
}

/**
 * The paper's children, in the native stand-in for MUI's `overflow-y: auto`
 * paper: a `ScrollView`, since the native paper clips. It scrolls everything
 * inside it, so nothing a caller puts there is ever out of reach.
 *
 * One case scrolls less than everything: a single `DrawerContent` standing
 * directly in the drawer. The column is then held to the scroller's height, so
 * the content alone scrolls and the header and foot around it stay in view, as
 * long as they leave the content room. Behind a wrapper the drawer cannot know
 * that the wrapper would shrink, and a held one that does not shrink loses its
 * foot, so there the column is never held. It is the same `ScrollView`
 * throughout: no child is remounted.
 */
function DrawerBody({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { hasRoom, onScrollerLayout, onRoom } = useRoomForContent();
  const slots = React.Children.toArray(children);
  const held = hasRoom && slots.filter(isContent).length === 1;
  return (
    <ScrollView
      style={styles.scroller}
      contentContainerStyle={held ? styles.heldColumn : styles.column}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={onScrollerLayout}
    >
      {slots.map((slot) =>
        isContent(slot) ? <ContentScroller key={slot.key} {...slot.props} onRoom={onRoom} /> : slot,
      )}
    </ScrollView>
  );
}

export function Drawer({
  children,
  open,
  onClose,
  variant = 'left',
  anchor,
  width = DRAWER_WIDTH,
  height = '100%',
  backdrop = true,
  hideBackdrop = false,
  paperStyle,
  scroll = true,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  // A caller shared with the web may still spread MUI's focus-trap switches or
  // DOM attributes here: read for the test id, and never forwarded.
  ...others
}: DrawerProps): React.JSX.Element {
  const theme = useUiTheme();
  const body = renderTextChildren(children, bodyText(theme));
  return (
    <EdgePanel
      open={open}
      onClose={onClose}
      anchor={resolveDrawerAnchor(anchor, variant)}
      width={width}
      height={height}
      backdrop={backdropOf(backdrop, hideBackdrop)}
      paperStyle={paperStyle}
      surface={variant === 'glass' ? glassSurface(theme) : undefined}
      testID={resolveTestId(others) ?? 'drawer'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {scroll ? <DrawerBody>{body}</DrawerBody> : body}
    </EdgePanel>
  );
}

Drawer.displayName = 'Drawer';

export function DrawerHeader({
  children,
  onClose,
  showCloseButton = true,
  closeLabel = EN_US_UI_LABELS.drawer.close,
  ...others
}: DrawerHeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      testID={resolveTestId(others, 'drawer-header')}
      style={[
        styles.header,
        {
          paddingVertical: theme.spacing(DRAWER_HEADER.paddingUnits.vertical),
          paddingHorizontal: theme.spacing(DRAWER_HEADER.paddingUnits.horizontal),
          borderBottomColor: theme.palette.divider,
        },
      ]}
    >
      <View style={styles.title} testID={childTestId(others, 'title', 'drawer')}>
        {typeof children === 'string' ? (
          <RNText
            role="heading"
            aria-level={6}
            style={{ ...muiTypeStyle(theme, 'h6'), color: theme.palette.text.primary }}
          >
            {children}
          </RNText>
        ) : (
          renderTextChildren(children, bodyText(theme))
        )}
      </View>
      {showCloseButton && onClose ? (
        <CloseButton
          edgeEnd
          onPress={() => onClose()}
          label={closeLabel}
          testID={childTestId(others, 'close', 'drawer')}
        />
      ) : null}
    </View>
  );
}

DrawerHeader.displayName = 'DrawerHeader';

export function DrawerContent(props: DrawerContentProps): React.JSX.Element {
  return <ContentScroller {...props} />;
}

DrawerContent.displayName = 'DrawerContent';

const styles = StyleSheet.create({
  /** Fills a paper of a fixed height, and shrinks to scroll inside one that hugs its content. */
  scroller: { flexGrow: 1, flexShrink: 1 },
  /** At least the scroller's height, so a wrapper that grows still fills the panel. */
  column: { flexGrow: 1 },
  heldColumn: { flexGrow: 1, flexShrink: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    minHeight: DRAWER_HEADER.minHeight,
    borderBottomWidth: 1,
    borderStyle: 'solid',
  },
  /** `minWidth: 0` lets a long title wrap beside the close button. */
  title: { flex: 1, minWidth: 0 },
});
