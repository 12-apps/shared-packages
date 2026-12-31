import * as React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { endRoomPx, spacingAt } from './AppFrame.base';
import { APP_FRAME_GUTTER } from './AppFrame.metrics';
import { AppFrameEndGutter } from './app-frame-end-gutter.native';
import type {
  AppFrameColumnProps,
  AppFrameMainProps,
  AppFrameProps,
  AppFrameRowProps,
} from './AppFrame.types.native';
import { RefreshScopeProvider, useScrollerRefresh } from '../../../platform/refresh-scope.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** The frame's direction, for a row that lays nothing out: its children then sit as the frame's own. */
const FrameDirection = React.createContext<'row' | 'column'>('column');

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  wideRow: { flex: 1, flexDirection: 'row', minHeight: 0, position: 'relative' },
  column: { flex: 1, flexDirection: 'column', minWidth: 0, minHeight: 0, overflow: 'hidden' },
  main: { position: 'relative', zIndex: 0, flex: 1, minHeight: 0 },
  scroller: { flex: 1 },
  content: { flexGrow: 1 },
});

/** The fixed viewport: it fills the window, and nothing outside it scrolls. */
function AppFrameRoot({ children, direction = 'column', ...ids }: AppFrameProps): React.JSX.Element {
  return (
    <FrameDirection.Provider value={direction}>
      <View testID={resolveTestId(ids)} style={[styles.root, { flexDirection: direction }]}>
        {children}
      </View>
    </FrameDirection.Provider>
  );
}

(AppFrameRoot as InlineLevel).inlineLevel = false;

/**
 * The rail and the page side by side; with `contents`, the same `View` filling
 * the frame in the frame's own direction, which is how its children would sit
 * without it. Yoga has no `display: contents`.
 */
function AppFrameRow({ children, contents = false, ...ids }: AppFrameRowProps): React.JSX.Element {
  const direction = React.useContext(FrameDirection);
  return (
    <View testID={resolveTestId(ids)} style={contents ? [styles.root, { flexDirection: direction }] : styles.wideRow}>
      {children}
    </View>
  );
}

(AppFrameRow as InlineLevel).inlineLevel = false;

/**
 * The page's column. The web's `--app-bottom-inset`, the bar's layer rule and
 * the narrowest width's sizes are CSS a `View` cannot carry (see
 * NATIVE-NOTES.md): native draws the column alone.
 */
function AppFrameColumn({
  children,
  bottomInset: _bottomInset,
  bottomBar: _bottomBar,
  barSlots: _barSlots,
  raisedActionSuffix: _raisedActionSuffix,
  headerTestId: _headerTestId,
  ...ids
}: AppFrameColumnProps): React.JSX.Element {
  return (
    <View testID={resolveTestId(ids)} style={styles.column}>
      {children}
    </View>
  );
}

(AppFrameColumn as InlineLevel).inlineLevel = false;

/**
 * The one scroll region: a `View` at layer 0 holding a vertical `ScrollView`,
 * padded by the gutter in force at the window's width.
 */
function AppFrameMain({ children, as: _as, p = APP_FRAME_GUTTER, endRoom, ...ids }: AppFrameMainProps): React.JSX.Element {
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const { refreshControl, inside } = useScrollerRefresh();
  const testID = resolveTestId(ids);
  const gutter = theme.spacing(spacingAt(p, width));
  const endGutter = Math.max(gutter, endRoomPx(endRoom));
  return (
    <View testID={testID} style={styles.main}>
      <FieldScrollView
        refreshControl={refreshControl}
        style={styles.scroller}
        contentContainerStyle={[styles.content, { padding: gutter, paddingEnd: endGutter }]}
        testID={testID ? `${testID}-viewport` : undefined}
      >
        <AppFrameEndGutter.Provider value={endGutter}>
          <RefreshScopeProvider value={inside}>{children}</RefreshScopeProvider>
        </AppFrameEndGutter.Provider>
      </FieldScrollView>
    </View>
  );
}

(AppFrameMain as InlineLevel).inlineLevel = false;

export const AppFrame = Object.assign(AppFrameRoot, { Row: AppFrameRow, Column: AppFrameColumn, Main: AppFrameMain });
