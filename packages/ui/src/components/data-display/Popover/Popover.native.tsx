import * as React from 'react';
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';

import type { PopoverCorner } from './Popover.base';
import { popoverPaper, spillsOver } from './Popover.look.native';
import { POPOVER_EDGE_GAP, POPOVER_TEST_ID } from './Popover.metrics';
import type { PopoverProps } from './Popover.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useAnchorRect, useAnchoredPanel, type AnchoredPanel } from '../../../platform/use-anchored-panel.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';

const TOP_LEFT: PopoverCorner = { vertical: 'top', horizontal: 'left' };
const noop = (): void => undefined;

type PartProps = PopoverProps & { paperRef: React.ForwardedRef<View> };

function usePlace(props: PopoverProps): AnchoredPanel {
  return useAnchoredPanel({
    open: props.open,
    anchor: props.anchorEl,
    anchorOrigin: props.anchorOrigin ?? TOP_LEFT,
    transformOrigin: props.transformOrigin ?? TOP_LEFT,
    edgeGap: POPOVER_EDGE_GAP,
    offsetY: props.paperStyle?.marginTop,
    aboveKeyboard: true,
    keepMounted: props.nonModal === true && props.keepMounted === true,
  });
}

/** The paper with its content: scrolled when it is taller than the window lets it be. */
function Paper({ panel, ...props }: PartProps & { panel: AnchoredPanel }): React.JSX.Element {
  const { variant = 'default', maxWidth, paperStyle = {}, paperRef, nonModal = false } = props;
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const content = renderTextChildren(props.children, { color: theme.palette.text.primary });
  return (
    <View
      ref={paperRef}
      testID={childTestId(props, 'paper', POPOVER_TEST_ID)}
      aria-label={props['aria-label']}
      onLayout={panel.onLayout}
      style={[...popoverPaper({ theme, window, variant, maxWidth, paperStyle, covered: panel.covered }), panel.style]}
    >
      {nonModal || spillsOver(variant, paperStyle) ? (
        content
      ) : (
        <FieldScrollView>{content}</FieldScrollView>
      )}
    </View>
  );
}

/** The default: over everything, closed by a tap outside or by Back. */
function ModalPopover(props: PartProps): React.JSX.Element {
  const { open, onClose } = props;
  const panel = usePlace(props);
  const tapOutside = (event: GestureResponderEvent): void => {
    // In a browser a touch is followed by a click, which would land on what the closed popover covered.
    event.preventDefault();
    onClose?.();
  };
  return (
    <TopLayer
      open={open}
      onClose={onClose ?? noop}
      label={props['aria-label'] ?? ''}
      initialFocusRef={props.initialFocusRef}
      dataTestId={resolveTestId(props, POPOVER_TEST_ID)}
    >
      {/* Not a `Pressable`: that always has a `tabindex`, and react-native-web's focus trap focuses even a -1. */}
      <View
        aria-hidden
        testID={childTestId(props, 'backdrop', POPOVER_TEST_ID)}
        onStartShouldSetResponder={() => true}
        onResponderRelease={tapOutside}
        style={StyleSheet.absoluteFill}
      />
      <Paper {...props} panel={panel} />
    </TopLayer>
  );
}

/**
 * The notice: a layer the size of the window inside the view it is written in,
 * moved back to the window's corner by what the probe measures. It takes no
 * room, no touch and no focus.
 */
function NonModalPopover(props: PartProps): React.JSX.Element | null {
  const { open, keepMounted = false } = props;
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const probe = React.useRef<View>(null);
  const origin = useAnchorRect(open, probe);
  const panel = usePlace(props);
  if (!open && !keepMounted) return null;
  return (
    <View
      ref={probe}
      collapsable={false}
      pointerEvents="none"
      aria-hidden
      testID={resolveTestId(props, POPOVER_TEST_ID)}
      style={[styles.probe, { zIndex: theme.zIndex.tooltip, opacity: open && origin !== null ? 1 : 0 }]}
    >
      <View
        style={[
          styles.window,
          { width: window.width, height: window.height, left: -(origin?.x ?? 0), top: -(origin?.y ?? 0) },
        ]}
      >
        <OverlayScope>
          <Paper {...props} panel={panel} />
        </OverlayScope>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' },
  window: { position: 'absolute', overflow: 'visible' },
});

/**
 * The native `Popover`: a paper beside a measured anchor, kept inside the
 * window. `ref` is the paper, for a caller that reads its size.
 */
export const Popover = React.forwardRef<View, PopoverProps>((props, ref) =>
  props.nonModal === true ? (
    <NonModalPopover {...props} paperRef={ref} />
  ) : (
    <ModalPopover {...props} paperRef={ref} />
  ),
);

Popover.displayName = 'Popover';
(Popover as InlineLevel).inlineLevel = true;
