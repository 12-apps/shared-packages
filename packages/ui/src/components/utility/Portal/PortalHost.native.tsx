import * as React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { createPortalStore, CutByModalContext, PortalContext, type PortalStore } from './portal-store.native';
import type { PortalHostProps } from './Portal.types.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { NoRefreshScope } from '../../../platform/refresh-scope.native';

/** The portals' content, over the app, each under the theme it was written in. */
function PortalLayer({ store }: { store: PortalStore }): React.JSX.Element | null {
  const theme = useUiTheme();
  const entries = React.useSyncExternalStore(store.subscribe, store.entries, store.entries);
  if (entries.length === 0) return null;
  return (
    <View testID="portal-host-layer" style={[styles.layer, { zIndex: theme.zIndex.modal }]}>
      {entries.map(([key, entry]) => (
        <UiThemeContext.Provider key={key} value={entry.theme}>
          <CutByModalContext.Provider value={false}>
            <NoRefreshScope>{entry.node}</NoRefreshScope>
          </CutByModalContext.Provider>
        </UiThemeContext.Provider>
      ))}
    </View>
  );
}

interface PortalRootProps extends PortalHostProps, Pick<ViewProps, 'onFocus'> {
  store: PortalStore;
}

/** What a host mounts over a store: the app, then the layer its portals are drawn in. */
export function PortalRoot({ store, onFocus, children }: PortalRootProps): React.JSX.Element {
  return (
    <PortalContext.Provider value={store}>
      <View style={styles.root} onTouchStart={store.touched} onFocus={onFocus}>
        <CutByModalContext.Provider value={store.ofModal}>{children}</CutByModalContext.Provider>
        <PortalLayer store={store} />
      </View>
    </PortalContext.Provider>
  );
}

/**
 * Mount it once at the app root, inside `UiProvider`: every `Portal` under it
 * renders over the whole of it. The layer takes no touch of its own, so the app
 * under it stays usable wherever a portal draws nothing.
 */
export function PortalHost({ children }: PortalHostProps): React.JSX.Element {
  const [store] = React.useState(() => createPortalStore());
  return <PortalRoot store={store}>{children}</PortalRoot>;
}

(PortalHost as InlineLevel).inlineLevel = byWhatItHolds;

/**
 * The host inside a library modal (not public): a `Modal` is a window of its
 * own, over the app's host. Its Back and Escape arrive at `onRequestClose` and
 * nowhere else, so what a portal has open there is closed first, by itself.
 */
export function useModalPortals(dismiss: (() => void) | undefined): {
  store: PortalStore;
  onRequestClose: () => void;
} {
  const [store] = React.useState(() => createPortalStore({ ofModal: true }));
  const onRequestClose = (): void => {
    if (!store.dismissTop()) dismiss?.();
  };
  return { store, onRequestClose };
}

const styles = StyleSheet.create({
  // Not `flex: 1`: its zero basis gives the host no height in a parent with none of its own.
  root: { flexGrow: 1, flexShrink: 1 },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' },
});
