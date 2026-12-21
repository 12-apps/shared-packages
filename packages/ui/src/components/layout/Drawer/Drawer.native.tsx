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
import { hasSpacingSlot } from '../../feedback/Dialog/Dialog.helpers';

const bodyText = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: theme.palette.text.primary,
});

function glassSurface(theme: UiTheme): ViewStyle {
  const { shadow } = DRAWER_GLASS;
  return {
    backgroundColor: alpha(theme.palette.background.paper, DRAWER_GLASS.backgroundAlpha),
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

/**
 * The paper's children. MUI's paper is `overflow-y: auto`, so overlong raw
 * children scroll there; the native paper clips, so they get a `ScrollView`.
 * `DrawerContent` is one already, and a second around it would take its scroll.
 */
function bodyOf(theme: UiTheme, children: React.ReactNode, scroll: boolean): React.ReactNode {
  if (hasSpacingSlot(children, [DrawerHeader, DrawerContent])) return children;
  const body = renderTextChildren(children, bodyText(theme));
  return scroll ? <ScrollView style={styles.scroller}>{body}</ScrollView> : body;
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
      {bodyOf(theme, children, scroll)}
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
  return (
    <ScrollView
      testID={resolveTestId(others, 'drawer-content')}
      style={styles.scroller}
      contentContainerStyle={{ padding: padding ? theme.spacing(DRAWER_CONTENT_PADDING_UNITS) : 0 }}
    >
      {renderTextChildren(children, bodyText(theme))}
    </ScrollView>
  );
}

DrawerContent.displayName = 'DrawerContent';

const styles = StyleSheet.create({
  /** Fills a paper of a fixed height, and shrinks to scroll inside one that hugs its content. */
  scroller: { flexGrow: 1, flexShrink: 1 },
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
