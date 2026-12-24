import * as React from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { EscapeKeyOptions, TopLayerBaseProps } from './TopLayer.base';
import { claimFocus } from '../../../platform/focused-field.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PageModal } from '../../../provider/PageTheme.native';
import { NoRefreshScope } from '../../../platform/refresh-scope.native';
import { PortalRoot, useModalPortals } from '../Portal/PortalHost.native';

export type { EscapeKeyOptions, Focusable, TopLayerBaseProps } from './TopLayer.base';

/** The native `TopLayer`: the shared contract, nothing more. */
export type TopLayerProps = TopLayerBaseProps;

/**
 * The native way out: Android's Back, consumed so the navigator under it does
 * not also go back. There is no Escape key on a device; react-native-web routes
 * the browser's Escape through `Modal`'s `onRequestClose` instead.
 * `ignoreInsideDialog` has nothing to ask here: a native dialog is its own
 * `Modal` and takes Back first.
 */
export function useEscapeKey(onEscape: () => void, { active }: EscapeKeyOptions): void {
  const handler = React.useRef(onEscape);
  handler.current = onEscape;
  React.useEffect(() => {
    if (!active) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handler.current();
      return true;
    });
    return () => subscription.remove();
  }, [active]);
}

/**
 * A full-screen layer above everything: a React Native `Modal` opened after
 * the panels under it, which the platform draws above them. Escape (react-native-web)
 * and Android's Back close it through `onRequestClose`, and VoiceOver's
 * two-finger scrub, the only such way out on iOS, through `onAccessibilityEscape`;
 * the focus lands on `initialFocusRef` once it is shown. No paper, no veil, no chrome: the caller's
 * children fill it, as a column.
 */
export function TopLayer({
  open,
  onClose,
  label,
  children,
  initialFocusRef,
  closeOnEscape = true,
  dataTestId,
}: TopLayerProps): React.JSX.Element {
  const portals = useModalPortals(closeOnEscape ? onClose : undefined);
  // Once the `Modal` is shown, not when it mounts. In react-native-web the focus
  // trap of the `Modal` under this one still stands then, and pulls the focus
  // back. `onShow` hands the trap over in the same render as this count, and a
  // child's effects run before its parent's, so the last word is this one's.
  const [timesShown, countShown] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    if (timesShown > 0) initialFocusRef?.current?.focus();
  }, [timesShown, initialFocusRef]);

  return (
    // The `Modal` is the dialog (react-native-web draws it as `role="dialog"`),
    // so it carries the name.
    <PageModal
      visible={open}
      transparent
      onShow={countShown}
      onRequestClose={portals.onRequestClose}
      aria-label={label}
    >
      <NoRefreshScope>
        <PortalRoot store={portals.store} onFocus={claimFocus}>
          <View
            testID={dataTestId}
            style={styles.layer}
            // A device draws no view of its own for one that only lays out, and the scrub would have nothing to reach.
            collapsable={false}
            onAccessibilityEscape={closeOnEscape ? portals.onRequestClose : undefined}
          >
            {children}
          </View>
        </PortalRoot>
      </NoRefreshScope>
    </PageModal>
  );
}

(TopLayer as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  layer: { flex: 1, flexDirection: 'column' },
});
