import * as React from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';

import type { PopoverCorner, PopoverPlaceProps } from './Popover.base';
import { borderOf, popoverPaper, spillsOver } from './Popover.look.native';
import { POPOVER_EDGE_GAP, POPOVER_TEST_ID, tallestGap } from './Popover.metrics';
import type { PopoverProps } from './Popover.types.native';
import { Backdrop, KEEPS_ITS_CLICK } from '../../../platform/backdrop.native';
import { isInView, partInView } from '../../../platform/box-in-view.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OnPage } from '../../../platform/on-page.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { nodeOf, useAnchorRect, useAnchoredPanel, type AnchoredPanel } from '../../../platform/use-anchored-panel.native';
import { useFollowedBoxes } from '../../../platform/use-followed-boxes.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { CutByModalContext, HOSTED_LEVEL } from '../../utility/Portal/portal-store.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';

const TOP_LEFT: PopoverCorner = { vertical: 'top', horizontal: 'left' };
const noop = (): void => undefined;

type PartProps = PopoverProps & { paperRef: React.ForwardedRef<View> };

/** A notice is held to its anchor as it is: none of the four moves it. */
function placeOf(props: PopoverProps): PopoverPlaceProps {
  return props.nonModal === true ? {} : props;
}

function usePlace(props: PopoverProps): AnchoredPanel {
  const { edgeGap = POPOVER_EDGE_GAP, flip, fit, anchorX } = placeOf(props);
  return useAnchoredPanel({
    open: props.open,
    anchor: props.anchorEl,
    anchorOrigin: props.anchorOrigin ?? TOP_LEFT,
    transformOrigin: props.transformOrigin ?? TOP_LEFT,
    edgeGap,
    capGap: tallestGap(edgeGap),
    bySide: { flip, fit, border: borderOf(props.variant ?? 'default') },
    anchorX,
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
  const { edgeGap } = placeOf(props);
  const look = { theme, window, variant, maxWidth, paperStyle, edgeGap, room: panel.maxHeight };
  const content = <OnPage>{renderTextChildren(props.children, { color: theme.palette.text.primary })}</OnPage>;
  return (
    <View
      ref={paperRef}
      testID={childTestId(props, 'paper', POPOVER_TEST_ID)}
      aria-label={props['aria-label']}
      onLayout={panel.onLayout}
      {...(nonModal ? null : KEEPS_ITS_CLICK)}
      style={[...popoverPaper(look), panel.style]}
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
  return (
    <TopLayer
      open={open}
      onClose={onClose ?? noop}
      label={props['aria-label'] ?? ''}
      initialFocusRef={props.initialFocusRef}
      dataTestId={resolveTestId(props, POPOVER_TEST_ID)}
    >
      <Backdrop testID={childTestId(props, 'backdrop', POPOVER_TEST_ID)} onPress={onClose} />
      <Paper {...props} panel={panel} />
    </TopLayer>
  );
}

interface AnchorWatchProps extends Pick<PopoverProps, 'anchorEl'> {
  /** Where the notice is drawn. */
  layer: React.RefObject<View | null>;
  onMove: () => void;
  onSeen: (seen: boolean) => void;
}

/**
 * For a notice that is not drawn beside its anchor, where no scroll carries the
 * two together and none cuts it: tells when the anchor moved, and whether what
 * scrolls the anchor leaves any of it in view.
 */
function AnchorWatch({ anchorEl, layer, onMove, onSeen }: AnchorWatchProps): null {
  const window = useWindowDimensions();
  const boxes = useFollowedBoxes({
    anchor: {
      get current() {
        return nodeOf(anchorEl);
      },
    },
    part: {
      get current() {
        return layer.current && partInView(anchorEl, layer.current, window);
      },
    },
  });
  const seen = boxes === null || isInView(boxes.anchor, boxes.part);
  React.useEffect(() => {
    if (boxes !== null) onMove();
  }, [boxes, onMove]);
  // Before the notice is drawn at its first place, which is measured after this.
  React.useLayoutEffect(() => {
    onSeen(seen);
  }, [seen, onSeen]);
  return null;
}

/** The box of the window, for a view whose own corner is at `origin`. */
function windowBox(window: { width: number; height: number }, origin: { x: number; y: number } | null): ViewStyle {
  const { x, y } = origin ?? { x: 0, y: 0 };
  return { width: window.width, height: window.height, left: -x, top: -y };
}

/**
 * The notice's `zIndex`. A `hosted` one is in the order of its host, under all
 * the host draws: it is a part of the content.
 */
const levelOf = (hosted: boolean, tooltip: number): number => (hosted ? HOSTED_LEVEL.notice : tooltip);

/**
 * The notice: a layer the size of the window inside the view it is written in,
 * moved back to the window's corner by what the probe measures. It takes no
 * room, no touch and no focus. A `hosted` one is out of sight while its anchor is.
 */
function Notice({ hosted = false, ...props }: PartProps & { hosted?: boolean }): React.JSX.Element | null {
  const { open, keepMounted = false } = props;
  const [, placeAgain] = React.useReducer((count: number) => count + 1, 0);
  const [anchorSeen, setAnchorSeen] = React.useState(true);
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
      aria-hidden
      testID={resolveTestId(props, POPOVER_TEST_ID)}
      style={[styles.probe, { zIndex: levelOf(hosted, theme.zIndex.tooltip), opacity: open && origin !== null && anchorSeen ? 1 : 0 }]}
    >
      <View style={[styles.window, windowBox(window, origin)]}>
        <OverlayScope>
          <Paper {...props} panel={panel} />
        </OverlayScope>
      </View>
      {hosted && open ? <AnchorWatch anchorEl={props.anchorEl} layer={probe} onMove={placeAgain} onSeen={setAnchorSeen} /> : null}
    </View>
  );
}

/**
 * A modal cuts what is drawn past its content, so in one the notice is drawn by
 * the modal's own portal host, over all of it. Anywhere else, inside a `Portal`
 * or a host an app mounted included, it is drawn where it is written.
 */
function NonModalPopover(props: PartProps): React.JSX.Element | null {
  const cut = React.useContext(CutByModalContext);
  if (!cut) return <Notice {...props} />;
  if (!props.open && props.keepMounted !== true) return null;
  return (
    <Portal>
      <Notice {...props} hosted />
    </Portal>
  );
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible', pointerEvents: 'none' },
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
