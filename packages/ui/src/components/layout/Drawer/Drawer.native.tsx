import * as React from 'react';
import {
  StyleSheet,
  Text as RNText,
  View,
  type ViewStyle,
} from 'react-native';

import { resolveDrawerAnchor, type DrawerAnchor } from './Drawer.base';
import {
  DRAWER_GLASS,
  DRAWER_HEADER,
  DRAWER_WIDTH,
} from './Drawer.metrics';
import type { DrawerHeaderProps, DrawerProps } from './Drawer.types.native';
import { DrawerBody, bodyText } from './DrawerBody.native';
import { EdgePanel, edgePanelLength, type EdgePanelBackdrop } from './EdgePanel.native';
import { EN_US_DRAWER_LABELS } from '../../../copy/en-US.drawer';
import { CloseButton } from '../../../platform/close-button.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PaperHugsContext, hasOwnHeight } from '../../../platform/paper-hug.native';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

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

/** A `top`/`bottom` drawer with no height to draw (`auto`) is as tall as what it holds. */
function hugsContent(anchor: DrawerAnchor, { height, paperStyle }: Pick<DrawerProps, 'height' | 'paperStyle'>): boolean {
  return (
    (anchor === 'top' || anchor === 'bottom') && edgePanelLength(height) === undefined && !hasOwnHeight(paperStyle)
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
  const edge = resolveDrawerAnchor(anchor, variant);
  const hug = hugsContent(edge, { height, paperStyle });
  const body = renderTextChildren(children, bodyText(theme));
  return (
    <EdgePanel
      open={open}
      onClose={onClose}
      anchor={edge}
      width={width}
      height={height}
      backdrop={backdropOf(backdrop, hideBackdrop)}
      paperStyle={paperStyle}
      surface={variant === 'glass' ? glassSurface(theme) : undefined}
      testID={resolveTestId(others) ?? 'drawer'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {scroll ? (
        <DrawerBody hug={hug}>{body}</DrawerBody>
      ) : (
        <PaperHugsContext.Provider value={hug}>{body}</PaperHugsContext.Provider>
      )}
    </EdgePanel>
  );
}

Drawer.displayName = 'Drawer';
// A layer over the screen, open or closed: nothing in place, as `Dialog`.
(Drawer as InlineLevel).inlineLevel = true;

export function DrawerHeader({
  children,
  onClose,
  showCloseButton = true,
  closeLabel = EN_US_DRAWER_LABELS.close,
  ...others
}: DrawerHeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  // A title of text only (a string, a number, `<>{n} itens</>`) is the heading; anything with an element flows as body.
  // A title that renders nothing (`{show && 'Filtros'}` while false, `null`, `[]`) reads as '' and draws no heading.
  const title = plainText(children);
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
        {title ? (
          <RNText
            role="heading"
            aria-level={6}
            style={{ ...muiTypeStyle(theme, 'h6'), color: theme.palette.text.primary }}
          >
            {title}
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
(DrawerHeader as InlineLevel).inlineLevel = false;

export { DrawerContent } from './DrawerBody.native';

const styles = StyleSheet.create({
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
