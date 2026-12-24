import * as React from 'react';
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';

import type { BoxSize } from './anchor-placement';
import { Backdrop } from './backdrop.native';
import { ModalLayer } from './modal-layer.native';
import { isOn, type PressTrigger } from './press-trigger.native';
import type { Align, Side, SidePlace } from './side-placement';
import { useSidePanel } from './use-anchored-panel.native';

/** What the panel is told about where it stands. */
export interface LayerPanel {
  /** `null` while it is measured, out of sight. */
  place: SidePlace | null;
  /** The most the panel can take: the window less its edges and the keyboard. */
  room: BoxSize;
}

export interface AnchoredLayerProps {
  open: boolean;
  /** An outside press, Back, Escape, and a screen reader's own way out. */
  onDismiss: () => void;
  trigger: PressTrigger;
  side: Side;
  /** Along that side; `center` when left out. */
  align?: Align | undefined;
  /** Between the trigger and the panel. */
  gap: number;
  /** The least distance the panel keeps from every edge of the window. */
  edgeGap: number;
  /** What a screen reader calls the layer. */
  label: string | undefined;
  /** The layer's id; its backdrop is `${testID}-backdrop` and its panel `${testID}-panel`. */
  testID: string;
  children: (panel: LayerPanel) => React.ReactNode;
}

type PlacedProps = Omit<AnchoredLayerProps, 'open' | 'label'> & { covered: number };

/** Mounted with the layer, so everything it measured goes when the layer closes. */
function Placed({ onDismiss, trigger, side, align, gap, edgeGap, testID, covered, children }: PlacedProps): React.JSX.Element {
  const window = useWindowDimensions();
  const panel = useSidePanel({ open: true, anchor: trigger.anchor, side, align, gap, edgeGap, covered });
  // The layer lies over the trigger, so a press there is the trigger's, which closes.
  const pressAt = (event: GestureResponderEvent): void => {
    const { locationX: x, locationY: y } = event.nativeEvent;
    if (panel.anchorRect !== null && isOn(panel.anchorRect, { x, y })) trigger.press(event);
    else onDismiss();
  };
  return (
    <>
      <Backdrop testID={`${testID}-backdrop`} onPressAt={pressAt} />
      <View
        testID={`${testID}-panel`}
        onLayout={panel.onLayout}
        // VoiceOver has no Back, and the backdrop is hidden from it.
        onAccessibilityEscape={onDismiss}
        style={panel.style}
      >
        {children({
          place: panel.place,
          room: { width: window.width - 2 * edgeGap, height: window.height - 2 * edgeGap - covered },
        })}
      </View>
    </>
  );
}

/**
 * A LAYER OVER THE PAGE, WITH A PANEL ON ONE SIDE OF ITS TRIGGER
 * (`HoverCard`, `InteractiveTooltip`).
 *
 * `Popover` lines its paper up with a corner and draws it; here the panel stands
 * on a side, in its middle or in line with an end of the trigger, goes to another when it has no room, and is told
 * which, for an arrow to follow. What it looks like is the caller's.
 */
export function AnchoredLayer({ open, label, ...placed }: AnchoredLayerProps): React.JSX.Element {
  return (
    <ModalLayer
      open={open}
      onRequestDismiss={placed.onDismiss}
      backdrop={null}
      layerStyle={StyleSheet.absoluteFill}
      liftStyle={() => null}
      layerTestID={placed.testID}
      aria-label={label}
    >
      {(covered) => <Placed {...placed} covered={covered} />}
    </ModalLayer>
  );
}
