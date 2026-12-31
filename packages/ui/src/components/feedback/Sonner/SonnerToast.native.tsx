import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import type { SonnerButton } from './Sonner.base';
import { sonnerAnnouncement } from './Sonner.core';
import {
  actionButtonStyle,
  actionLabelStyle,
  actionsStyle,
  descriptionStyle,
  iconTextStyle,
  SONNER_GLYPH,
  sonnerPaint,
  sonnerRootStyle,
  titleStyle,
} from './Sonner.look.native';
import { SONNER, SONNER_TEXT } from './Sonner.metrics';
import type { SonnerItem } from './Sonner.types.native';
import { Icon } from '../../../icons/Icon.native';
import { nodeText, useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { asPage } from '../../../platform/as-page.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { Notice } from '../../../tokens/notice';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { useCompact } from '../../layout/useCompact/useCompact.native';
import { ToastActionLabel } from '../toast-host/ToastActionLabel.native';
import { ToastCloseButton } from '../toast-host/ToastCloseButton.native';

/** Up and down only: the two buttons stand side by side. */
const ACTION_HIT_SLOP = { top: 8, bottom: 8 };

/** A caller's own icon always wins; otherwise the type picks one. */
function toastIcon({ icon, type }: SonnerItem, theme: UiTheme, notice: Notice): React.ReactNode {
  if (icon) return renderTextChildren(icon, iconTextStyle(theme, notice));
  if (type === 'loading') {
    // Unnamed on purpose: the title beside it says what is loading.
    const size = Platform.OS === 'ios' ? 'small' : SONNER.spinner;
    return <ActivityIndicator aria-hidden size={size} color={notice.inks.rest.mark} />;
  }
  const glyph = SONNER_GLYPH[type ?? 'default'];
  return glyph && <Icon name={glyph} size={SONNER.icon} color={notice.inks.rest.mark} />;
}

function ActionButton({ button, variant, notice, testID }: {
  button: SonnerButton;
  notice: Notice;
  variant: 'solid' | 'outline';
  testID: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Button
      variant={variant}
      color="primary"
      size="xs"
      hitSlop={ACTION_HIT_SLOP}
      onClick={() => button.onClick()}
      testID={testID}
      style={actionButtonStyle(theme, variant, notice)}
    >
      <ToastActionLabel style={actionLabelStyle(theme, variant, notice)}>{button.label}</ToastActionLabel>
    </Button>
  );
}

function ToastContent({ title, description, important, action, cancel, notice, testID }: Pick<
  SonnerItem,
  'title' | 'description' | 'important' | 'action' | 'cancel'
> & { notice: Notice; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={styles.content}>
      {title ? (
        <View style={description ? { marginBottom: theme.spacing(SONNER_TEXT.titleGapUnits) } : null}>
          {renderTextChildren(title, titleStyle(theme, notice, Boolean(important)))}
        </View>
      ) : null}
      {description ? <View>{renderTextChildren(description, descriptionStyle(theme, notice))}</View> : null}
      {action || cancel ? (
        <View style={actionsStyle(theme)}>
          {action ? <ActionButton button={action} variant="solid" notice={notice} testID={`${testID}-action`} /> : null}
          {cancel ? <ActionButton button={cancel} variant="outline" notice={notice} testID={`${testID}-cancel`} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** One raised toast. `closable` is the provider's answer, not the caller's: see `Sonner.native.tsx`. */
export const SonnerToast = asPage(function SonnerToast({ toast, closable, onDismiss }: {
  toast: SonnerItem;
  closable: boolean;
  onDismiss: (toast: SonnerItem) => void;
}): React.JSX.Element {
  const { id, title, description, type, variant = 'default', important = false, dismissLabel } = toast;
  const theme = useUiTheme();
  const compact = useCompact(theme.breakpoints.sm);
  const notice = sonnerPaint(theme, variant, type);
  const icon = toastIcon(toast, theme, notice);
  const { role, live } = sonnerAnnouncement(important, type);
  useAnnouncement([title, description].map(nodeText).filter(Boolean).join(' '), live);

  return (
    <View
      testID={id}
      role={role}
      aria-live={live}
      {...webAria({ 'aria-atomic': 'true' })}
      style={sonnerRootStyle(theme, variant, notice, compact)}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <ToastContent
        title={title}
        description={description}
        important={important}
        action={toast.action}
        cancel={toast.cancel}
        notice={notice}
        testID={id}
      />
      {closable ? (
        <ToastCloseButton
          label={dismissLabel}
          notice={notice}
          testID={`${id}-close`}
          onPress={() => onDismiss(toast)}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  // A long message takes the room it needs from its own lines, never from the icon.
  icon: { flexShrink: 0 },
  // `minWidth: 0` lets a long word wrap instead of pushing the close button out.
  content: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0 },
});
