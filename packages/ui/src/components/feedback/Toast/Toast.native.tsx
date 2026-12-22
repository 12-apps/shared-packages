import * as React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ToastBaseProps, ToastVariant } from './Toast.base';
import { TOAST_MAX, toastLifetime } from './Toast.core';
import {
  actionButtonStyle,
  actionLabelStyle,
  closeButtonStyle,
  messageTextStyle,
  toastGlyph,
  toastLook,
} from './Toast.look.native';
import { TOAST, TOAST_ALERT, TOAST_BUTTON, TOAST_CLOSE } from './Toast.metrics';
import { ToastContext } from './Toast.provider.native';
import type { ToastContainerProps, ToastProps } from './Toast.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { nodeText, useAnnouncement } from '../../../platform/announce.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ToastHost, ToastHostItem } from '../toast-host/ToastHost.native';
import type { InlineLevel } from '../../../platform/inline-level';

export { ToastProvider, useToast } from './Toast.provider.native';

function ToastIcon({ variant, color }: { variant: ToastVariant; color: string }): React.JSX.Element {
  const glyph = toastGlyph(variant);
  if (glyph) return <Icon name={glyph.name} size={glyph.size} color={color} />;
  // Unnamed on purpose: the message beside it says what is loading.
  return <ActivityIndicator aria-hidden size={Platform.OS === 'ios' ? 'small' : TOAST.spinner} color={color} />;
}

function ActionButton({ action, ink, testID }: {
  action: NonNullable<ToastBaseProps['action']>;
  ink: string;
  testID: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      testID={testID}
      hitSlop={TOAST_BUTTON.hitSlop}
      onPress={() => action.onClick()}
      style={({ pressed }) => actionButtonStyle(ink, pressed)}
    >
      <Text style={actionLabelStyle(theme, ink)}>{action.label}</Text>
    </Pressable>
  );
}

function CloseButton({ label, ink, testID, onPress }: {
  label: string;
  ink: string;
  testID: string;
  onPress: () => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      hitSlop={TOAST_CLOSE.hitSlop}
      onPress={onPress}
      style={({ pressed }) => closeButtonStyle(theme, ink, pressed)}
    >
      <Icon name="Close" size={TOAST_CLOSE.icon} color={ink} />
    </Pressable>
  );
}

/** Both buttons, at the end of the toast. No `closeLabel`, no close button. */
function ToastActions({ action, closeLabel, ink, testID, onClose }: {
  action: ToastBaseProps['action'];
  closeLabel: string | null;
  ink: string;
  testID: string;
  onClose: () => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.actions, { gap: theme.spacing(TOAST.actionGapUnits) }]}>
      {action && <ActionButton action={action} ink={ink} testID={`${testID}-action`} />}
      {closeLabel !== null && (
        <CloseButton label={closeLabel} ink={ink} testID={`${testID}-close`} onPress={onClose} />
      )}
    </View>
  );
}

/**
 * The native `Toast`. On its own it is drawn in place, with exactly the props
 * it is given; `ToastContainer` draws the raised ones at the screen's edge.
 *
 * An error interrupts the screen reader and everything else waits its turn. The
 * role is `alert` for all of them, as on the web, and `aria-live` says which.
 */
export function Toast({
  id = '',
  message,
  variant = 'default',
  closable = true,
  closeLabel = EN_US_UI_LABELS.common.close,
  action,
  glass = false,
  onClose,
  dataTestId = 'toast',
  testID = dataTestId,
  style,
}: ToastProps): React.JSX.Element {
  const theme = useUiTheme();
  const look = toastLook(theme, variant, glass);
  const live = variant === 'error' ? 'assertive' : 'polite';
  useAnnouncement(nodeText(message), live);

  const handleClose = (): void => {
    if (onClose && id) onClose(id);
  };

  return (
    <View testID={testID} role="alert" aria-live={live} style={[look.root, style]}>
      <View style={styles.icon}>
        <ToastIcon variant={variant} color={look.iconColor} />
      </View>
      <View testID={`${testID}-message`} style={styles.message}>
        {renderTextChildren(message, messageTextStyle(theme, look.ink))}
      </View>
      <ToastActions
        action={action}
        closeLabel={closable ? closeLabel : null}
        ink={look.ink}
        testID={testID}
        onClose={handleClose}
      />
    </View>
  );
}

Toast.displayName = 'Toast';
(Toast as InlineLevel).inlineLevel = false;

/**
 * The raised toasts, oldest first, at an edge of the screen. Write it once in
 * the screen's root view, beside the `ScrollView`. A toast with no time limit
 * always has its close button, whatever `closable` says: a toast may cover the
 * screen only because it leaves or can be sent away (ADR 0128).
 */
export function ToastContainer({
  closeLabel,
  position = 'top-right',
  maxToasts = TOAST_MAX,
  gap,
  dataTestId = 'toast-container',
}: ToastContainerProps): React.JSX.Element {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('ToastContainer must be used within a ToastProvider');
  }
  const { toasts, removeToast } = context;

  return (
    <ToastHost position={position} gap={gap} testID={dataTestId}>
      {toasts.slice(0, maxToasts).map((toast, index) => (
        <ToastHostItem key={toast.id} testID={`${dataTestId}-item-${index}`}>
          <Toast
            closeLabel={closeLabel}
            {...toast}
            closable={toastLifetime(toast) === null ? true : toast.closable}
            onClose={removeToast}
            dataTestId={toast.dataTestId || `toast-${index}`}
          />
        </ToastHostItem>
      ))}
    </ToastHost>
  );
}

(ToastContainer as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  icon: {
    flexShrink: 0,
    marginRight: TOAST_ALERT.icon.marginRight,
    paddingVertical: TOAST_ALERT.icon.paddingVertical,
    opacity: TOAST_ALERT.icon.opacity,
  },
  message: { flexShrink: 1, minWidth: 0, paddingVertical: TOAST_ALERT.message.paddingVertical },
  // Never squeezed by a long message. The cap leaves the message its column: past it, a long label wraps.
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 0,
    maxWidth: '57%',
    marginLeft: 'auto',
    marginRight: TOAST_ALERT.action.marginRight,
    paddingTop: TOAST_ALERT.action.paddingTop,
    paddingLeft: TOAST_ALERT.action.paddingLeft,
  },
});
