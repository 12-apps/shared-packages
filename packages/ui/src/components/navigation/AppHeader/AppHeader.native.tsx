import * as React from 'react';
import { type DimensionValue, StyleSheet, Text as RNText, View, type ViewStyle } from 'react-native';

import type { AppHeaderPosition } from './AppHeader.base';
import { BAR_MIN_HEIGHT, META_PX, META_TRACKING_EM, capShare } from './AppHeader.metrics';
import { slotCells } from './AppHeader.slot.native';
import type { AppHeaderProps } from './AppHeader.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useBreakpointUp } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** Room over and under the note's one line, so a device does not clip a cedilla. */
const META_LINE_HEIGHT = 1.2;

/** The content's cap, by the web's rule. */
function contentMaxWidth(maxWidth: AppHeaderProps['maxWidth'], theme: UiTheme): DimensionValue | undefined {
  if (maxWidth === 'none') return undefined;
  if (typeof maxWidth === 'string') return maxWidth;
  const value = maxWidth ?? theme.breakpoints.lg;
  return capShare(value) ?? value;
}

/**
 * Where the bar sits. A `fixed` one is drawn over the root view it is written
 * in, and pads the part of the status bar's inset it still covers inside its own
 * surface. The other two are in the flow of a `Screen`, which pads it for them.
 */
function usePlacement(position: AppHeaderPosition, offsetTop: number): ViewStyle | null {
  const { zIndex } = useUiTheme();
  const insets = useOptionalSafeAreaInsets();
  if (position === 'static') return null;
  if (position === 'sticky') return { zIndex: zIndex.appBar };
  return {
    position: 'absolute',
    top: offsetTop,
    left: 0,
    right: 0,
    zIndex: zIndex.appBar,
    paddingTop: Math.max(0, insets.top - offsetTop),
    paddingLeft: insets.left,
    paddingRight: insets.right,
  };
}

/** The muted note over the actions. */
function HeaderMeta({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const type = {
    fontFamily: theme.typography.fontFamily,
    fontSize: META_PX,
    lineHeight: META_PX * META_LINE_HEIGHT,
    fontWeight: '700',
    letterSpacing: META_PX * META_TRACKING_EM,
    textTransform: 'uppercase',
    color: theme.palette.text.secondary,
  } as const;
  const words = plainText(children);
  return words === null ? (
    <View testID="app-header-meta" style={styles.trailing}>
      {renderTextChildren(children, type)}
    </View>
  ) : (
    <RNText testID="app-header-meta" style={type}>
      {words}
    </RNText>
  );
}

/** The trailing column: the muted note, and the actions under it. */
function HeaderTrailing({ meta, actions }: Pick<AppHeaderProps, 'meta' | 'actions'>): React.JSX.Element | null {
  const theme = useUiTheme();
  if (!meta && !actions) return null;
  return (
    <View style={[styles.trailing, { gap: theme.spacing(0.5) }]}>
      {meta ? <HeaderMeta>{meta}</HeaderMeta> : null}
      {actions ? (
        <View role="navigation" testID="app-header-actions" style={[styles.actions, { gap: theme.spacing(1) }]}>
          {slotCells(actions, { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary })}
        </View>
      ) : null}
    </View>
  );
}

/** The capped content: the row of slots, and the second row under it. */
function HeaderContent({
  leading,
  children,
  actions,
  meta,
  below,
  maxWidth,
  dense = false,
  dataTestId,
}: AppHeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  const wide = useBreakpointUp('md');
  const body = { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary };
  return (
    <View
      style={[
        styles.content,
        { maxWidth: contentMaxWidth(maxWidth, theme), paddingHorizontal: theme.spacing(wide ? 3 : 2) },
      ]}
    >
      <View
        style={[
          styles.row,
          {
            gap: theme.spacing(wide ? 2 : 1),
            minHeight: dense ? BAR_MIN_HEIGHT.dense : BAR_MIN_HEIGHT.regular,
            paddingVertical: theme.spacing(1),
          },
        ]}
      >
        {slotCells(leading, body)}
        {/* The identity takes the slack and is the only part allowed to shrink. */}
        <View style={styles.identity}>{renderTextChildren(children, body)}</View>
        <HeaderTrailing meta={meta} actions={actions} />
      </View>
      {below ? (
        <View testID={`${dataTestId}-below`} style={{ paddingBottom: theme.spacing(1.5) }}>
          {renderTextChildren(below, body)}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The native application bar: the web's row of slots on one surface, and the
 * optional second row that belongs to it.
 *
 * There is no viewport to stick to on a device. `static` and `sticky` sit where
 * they are written, inside a `Screen`; a `sticky` bar stays put while the page
 * scrolls when it is written above the scroller, or named in that scroller's
 * `stickyHeaderIndices`. `fixed` is drawn over the top of the view it is written
 * in: write it in the screen's ROOT view, beside the scroller and outside any
 * `SafeAreaView`, since it pads the inset itself.
 */
export function AppHeader({
  position = 'sticky',
  offsetTop = 0,
  divider = true,
  disableSpacer = false,
  dataTestId = 'app-header',
  ...content
}: AppHeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  const placement = usePlacement(position, offsetTop);
  const [height, setHeight] = React.useState(0);
  const fixed = position === 'fixed';
  const needsSpacer = fixed && !disableSpacer;
  const row = <HeaderContent {...content} dataTestId={dataTestId} />;

  return (
    <OnPageTheme>
      <View
        role="banner"
        testID={dataTestId}
        // Always measured, so a bar that turns `fixed` later already knows its height.
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        style={[
          { backgroundColor: theme.palette.background.paper },
          divider ? { borderBottomWidth: 1, borderBottomColor: theme.palette.divider } : null,
          placement,
        ]}
      >
        {/* Over the page rather than in its scroller: a pull that starts here refreshes nothing. */}
        <OverlayScope when={fixed} inPage>{row}</OverlayScope>
      </View>
      {needsSpacer ? <View aria-hidden testID={`${dataTestId}-spacer`} style={{ height }} /> : null}
    </OnPageTheme>
  );
}

AppHeader.displayName = 'AppHeader';
(AppHeader as InlineLevel).inlineLevel = false;

export default AppHeader;

const styles = StyleSheet.create({
  content: { width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  identity: { flex: 1, minWidth: 0 },
  trailing: { flexShrink: 0, alignItems: 'flex-end' },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
