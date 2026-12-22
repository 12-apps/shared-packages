import * as React from 'react';
import { ScrollView, StyleSheet, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import { resolveDrawerAnchor } from './Drawer.base';
import {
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

/** How a `DrawerContent`, however deep, tells the drawer around it that it scrolls. */
const OwnScrollerContext = React.createContext<(() => () => void) | null>(null);

/**
 * The paper's children, in the native stand-in for MUI's `overflow-y: auto`
 * paper: a `ScrollView`, since the native paper clips.
 *
 * With a `DrawerContent` inside, the column is held to the scroller's own
 * height instead of its content's: nothing is left for it to scroll, the
 * content takes what the header and the foot leave, and both stay in view. It
 * is the same `ScrollView` either way, so no child is remounted, and a wrapper
 * that refuses to shrink still scrolls here rather than being cut.
 */
function DrawerBody({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [owners, setOwners] = React.useState(0);
  const claim = React.useCallback(() => {
    setOwners((count) => count + 1);
    return () => setOwners((count) => count - 1);
  }, []);
  return (
    <OwnScrollerContext.Provider value={claim}>
      <ScrollView
        style={styles.scroller}
        contentContainerStyle={owners > 0 ? styles.heldColumn : null}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </OwnScrollerContext.Provider>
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

export function DrawerContent({ children, padding = true, ...others }: DrawerContentProps): React.JSX.Element {
  const theme = useUiTheme();
  const claimScroll = React.useContext(OwnScrollerContext);
  React.useLayoutEffect(() => claimScroll?.(), [claimScroll]);
  return (
    <ScrollView
      testID={resolveTestId(others, 'drawer-content')}
      style={styles.scroller}
      contentContainerStyle={{ padding: padding ? theme.spacing(DRAWER_CONTENT_PADDING_UNITS) : 0 }}
      keyboardShouldPersistTaps="handled"
    >
      {renderTextChildren(children, bodyText(theme))}
    </ScrollView>
  );
}

DrawerContent.displayName = 'DrawerContent';

const styles = StyleSheet.create({
  /** Fills a paper of a fixed height, and shrinks to scroll inside one that hugs its content. */
  scroller: { flexGrow: 1, flexShrink: 1 },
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
