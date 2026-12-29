import * as React from 'react';
import { StyleSheet, Text as RNText, View, useWindowDimensions } from 'react-native';

import {
  SHEET_FOOTER,
  SHEET_HANDLE,
  SHEET_HEADER,
  SHEET_MAX_HEIGHT,
  SHEET_MAX_WIDTH,
  SHEET_RADIUS_UNITS,
  SHEET_SIDE_MAX_VW,
  SHEET_SIDE_WIDTH,
} from './Sheet.metrics';
import type { SheetProps, SheetStyle } from './Sheet.types.native';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { CloseButton } from '../../../platform/close-button.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { DrawerPaperLength, DrawerPaperStyle } from '../../layout/Drawer/Drawer.base';
import { DrawerBody, DrawerContent, bodyText } from '../../layout/Drawer/DrawerBody.native';
import { EdgePanel, edgePanelLength } from '../../layout/Drawer/EdgePanel.native';

/** A caller's length, or `fallback` for one only a browser can read, such as `calc()`. */
const lengthOr = <F extends DrawerPaperLength | undefined>(
  length: DrawerPaperLength | undefined,
  fallback: F,
): DrawerPaperLength | F => (edgePanelLength(length) === undefined ? fallback : length!);

/** Rounded away from the edge it stands on. A caller's `borderRadius` replaces both corners, as on the web. */
function corners(theme: UiTheme, side: boolean, style: SheetStyle): DrawerPaperStyle {
  if (style.borderRadius !== undefined) return {};
  const radius = theme.spacing(SHEET_RADIUS_UNITS);
  return { borderTopLeftRadius: radius, ...(side ? { borderBottomLeftRadius: radius } : { borderTopRightRadius: radius }) };
}

type Frame = Pick<React.ComponentProps<typeof EdgePanel>, 'anchor' | 'width' | 'height' | 'paperStyle'>;

type FrameProps = Required<Pick<SheetProps, 'size' | 'fullHeight' | 'style'>>;

const isSide = (position: SheetProps['position']): boolean => position === 'right';

function sideFrame(theme: UiTheme, window: number, { size, style }: FrameProps): Frame {
  const { width, maxWidth, maxHeight, ...own } = style;
  const { floor, vw = 0 } = SHEET_SIDE_WIDTH[size] ?? SHEET_SIDE_WIDTH.md;
  const asked = lengthOr(width, undefined);
  return {
    anchor: 'right',
    width: asked ?? Math.max(floor, (window * vw) / 100),
    paperStyle: {
      ...corners(theme, true, style),
      ...own,
      maxWidth: lengthOr(maxWidth, asked === undefined ? `${SHEET_SIDE_MAX_VW}%` : undefined),
      maxHeight,
    },
  };
}

function bottomFrame(theme: UiTheme, { size, fullHeight, style }: FrameProps): Frame {
  const { width: _width, maxWidth, maxHeight, ...own } = style;
  return {
    anchor: 'bottom',
    height: 'auto',
    paperStyle: {
      ...corners(theme, false, style),
      ...own,
      maxWidth: lengthOr(maxWidth, fullHeight ? undefined : SHEET_MAX_WIDTH),
      maxHeight: lengthOr(maxHeight, SHEET_MAX_HEIGHT[size] ?? SHEET_MAX_HEIGHT.md),
    },
  };
}

function frameOf(
  theme: UiTheme,
  window: number,
  { position, size = 'md', fullHeight = false, style = {} }: Pick<SheetProps, 'position' | keyof FrameProps>,
): Frame {
  const frame = { size, fullHeight, style };
  return isSide(position) ? sideFrame(theme, window, frame) : bottomFrame(theme, frame);
}

interface HeaderProps extends Pick<SheetProps, 'title' | 'description'> {
  handle: boolean;
  /** `null` draws no close button. */
  closeLabel: string | null;
  onClose: () => void;
  testID: string;
}

function Header({ title, description, handle, closeLabel, onClose, testID }: HeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  const { text } = theme.palette;
  const padding = theme.spacing(SHEET_HEADER.paddingUnits);
  const offset = theme.spacing(SHEET_HEADER.closeOffsetUnits);
  return (
    <View
      testID={testID}
      style={{ padding, paddingBottom: handle ? theme.spacing(SHEET_HEADER.paddingBottomWithHandleUnits) : padding }}
    >
      {handle ? (
        <View
          style={[
            styles.handle,
            {
              marginBottom: theme.spacing(SHEET_HANDLE.marginBottomUnits),
              backgroundColor: alpha(text.primary, SHEET_HANDLE.alpha),
            },
          ]}
        />
      ) : null}
      <View style={styles.row}>
        <View style={styles.words}>
          {title ? (
            <RNText
              role="heading"
              aria-level={6}
              testID={`${testID}-title`}
              style={{ ...muiTypeStyle(theme, 'h6'), fontWeight: SHEET_HEADER.titleWeight, color: text.primary }}
            >
              {title}
            </RNText>
          ) : null}
          {description ? (
            <RNText
              style={{
                ...muiTypeStyle(theme, 'body2'),
                marginTop: theme.spacing(SHEET_HEADER.descriptionMarginTopUnits),
                color: text.secondary,
              }}
            >
              {description}
            </RNText>
          ) : null}
        </View>
        {closeLabel === null ? null : (
          <View style={{ marginLeft: offset, marginTop: -offset, marginRight: -offset }}>
            <CloseButton onPress={onClose} label={closeLabel} testID={`${testID}-close-button`} />
          </View>
        )}
      </View>
    </View>
  );
}

type HeaderSlotProps = Pick<HeaderProps, 'title' | 'description' | 'onClose' | 'testID'> &
  Pick<SheetProps, 'position' | 'showHandle' | 'showCloseButton' | 'closeLabel'>;

/** The header, or nothing for a sheet that has none of its parts. */
function HeaderSlot({
  position,
  showHandle = true,
  showCloseButton = true,
  closeLabel = EN_US_COMMON_LABELS.close,
  ...header
}: HeaderSlotProps): React.JSX.Element | null {
  const handle = showHandle && !isSide(position);
  if (!(handle || header.title || header.description || showCloseButton)) return null;
  return <Header {...header} handle={handle} closeLabel={showCloseButton ? closeLabel : null} />;
}

function Footer({ children, testID }: { children: React.ReactNode; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.footer,
        { padding: theme.spacing(SHEET_FOOTER.paddingUnits), borderTopColor: theme.palette.divider },
      ]}
    >
      {renderTextChildren(children, bodyText(theme))}
    </View>
  );
}

/**
 * A panel on the right edge or the foot of the window: the `Drawer`'s own panel
 * and body, with a sheet's header, footer and sizes. A bottom sheet is as tall
 * as what it holds, up to the ceiling of its `size`.
 */
export function Sheet({
  open = false,
  onOpenChange,
  children,
  title,
  description,
  position,
  size,
  fullHeight,
  showCloseButton,
  closeLabel,
  showHandle,
  footer,
  style,
  // `asDialog`, `zIndex` and whatever a caller shared with the web still passes:
  // read for the test id, and never forwarded.
  ...others
}: SheetProps): React.JSX.Element {
  const theme = useUiTheme();
  const { width: window } = useWindowDimensions();
  const testID = resolveTestId(others) ?? 'sheet';
  const close = (): void => onOpenChange?.(false);
  return (
    <EdgePanel
      open={open}
      onClose={close}
      {...frameOf(theme, window, { position, size, fullHeight, style })}
      testID={testID}
      aria-label={title || undefined}
    >
      <DrawerBody hug={!isSide(position)}>
        <HeaderSlot
          title={title}
          description={description}
          position={position}
          showHandle={showHandle}
          showCloseButton={showCloseButton}
          closeLabel={closeLabel}
          onClose={close}
          testID={`${testID}-header`}
        />
        <DrawerContent dataTestId={`${testID}-content`}>{children}</DrawerContent>
        {footer ? <Footer testID={`${testID}-footer`}>{footer}</Footer> : null}
      </DrawerBody>
    </EdgePanel>
  );
}

Sheet.displayName = 'Sheet';
// A layer over the screen, open or closed: nothing in place, as `Drawer`.
(Sheet as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  handle: {
    alignSelf: 'center',
    width: SHEET_HANDLE.width,
    height: SHEET_HANDLE.height,
    borderRadius: SHEET_HANDLE.height / 2,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  /** `minWidth: 0` lets a long title wrap beside the close button. */
  words: { flex: 1, minWidth: 0 },
  footer: { flexShrink: 0, borderTopWidth: SHEET_FOOTER.ruleWidth, borderStyle: 'solid' },
});
