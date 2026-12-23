import * as React from 'react';
import { View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { gripStyle, panelStyle, sheetLook } from './CategorySelect.look.native';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { useAnchoredPanel } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { dialogBackdrop, dialogKeyboardLift } from '../../feedback/Dialog/Dialog.look.native';

/** The web popover's own two distances: from the trigger, and from the window's edges. */
const ANCHOR_GAP = 6;
const EDGE_GAP = 8;

interface PaperProps {
  sheet: boolean;
  anchor: React.RefObject<View | null>;
  onClose: () => void;
  /** How much of the window the soft keyboard covers. */
  overlap: number;
  testID: string;
  children: React.ReactNode;
}

interface PanelPlace {
  style: StyleProp<ViewStyle>;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The panel's place beside its trigger, moved up when the keyboard would cover its foot. */
function usePanelPlace({ sheet, anchor, overlap }: PaperProps): PanelPlace {
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const panel = useAnchoredPanel({
    open: !sheet,
    anchor,
    anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
    transformOrigin: { vertical: 'top', horizontal: 'left' },
    edgeGap: EDGE_GAP,
    offsetY: ANCHOR_GAP,
  });
  const [height, setHeight] = React.useState(0);
  const bottom = window.height - overlap - EDGE_GAP;
  const [, { translateY }] = panel.style.transform as [unknown, { translateY: number }];
  const lift = overlap > 0 ? Math.max(0, translateY + height - bottom) : 0;
  return {
    style: [
      panelStyle(theme, { width: window.width - 2 * EDGE_GAP, height: bottom - EDGE_GAP }),
      panel.style,
      { top: -lift },
    ],
    onLayout: (event) => {
      setHeight(event.nativeEvent.layout.height);
      panel.onLayout(event);
    },
  };
}

/** One paper for both shapes, so a window that is turned keeps the search and its focus. */
function Paper(props: PaperProps): React.JSX.Element {
  const { sheet, onClose, testID, children } = props;
  const theme = useUiTheme();
  const place = usePanelPlace(props);
  return (
    // iOS reads its "scrub" as leaving; a View of its own is what it is told to.
    <View
      testID={testID}
      collapsable={false}
      onAccessibilityEscape={onClose}
      onLayout={place.onLayout}
      style={sheet ? sheetLook(theme).paper : place.style}
    >
      {sheet ? <View style={gripStyle(theme)} /> : null}
      {children}
    </View>
  );
}

interface CategoryPanelSurfaceProps extends Pick<PaperProps, 'sheet' | 'anchor' | 'onClose'> {
  open: boolean;
  label: string;
  onShow: () => void;
  dataTestId: string;
  children: (overlap: number) => React.ReactNode;
}

/**
 * Where the panel lives: over the trigger's corner, or as a sheet at the foot of
 * a narrow window. Its own layer over everything, so it is in front of the
 * dialog the field may stand in, and a press outside reaches only the panel.
 */
export function CategoryPanelSurface(props: CategoryPanelSurfaceProps): React.JSX.Element {
  const { open, sheet, anchor, label, onClose, onShow, dataTestId, children } = props;
  const theme = useUiTheme();
  return (
    <ModalLayer
      open={open}
      onRequestDismiss={onClose}
      onShow={onShow}
      aria-label={label}
      backdrop={{ testID: `${dataTestId}-backdrop`, style: sheet ? dialogBackdrop(false) : undefined }}
      layerStyle={sheet ? sheetLook(theme).overlay : { flex: 1 }}
      liftStyle={(overlap) => (sheet ? dialogKeyboardLift(theme, 'sheet', overlap) : null)}
    >
      {(overlap) => (
        <Paper sheet={sheet} anchor={anchor} onClose={onClose} overlap={overlap} testID={`${dataTestId}-panel`}>
          {children(overlap)}
        </Paper>
      )}
    </ModalLayer>
  );
}
