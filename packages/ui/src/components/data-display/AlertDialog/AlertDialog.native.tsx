import * as React from 'react';
import { Platform, StyleSheet, Text as RNText, useWindowDimensions, View, type BlurEvent, type TextStyle } from 'react-native';

import {
  ALERT_DIALOG_CLOSE,
  ALERT_DIALOG_CONTENT,
  ALERT_DIALOG_NARROW_BELOW,
  ALERT_DIALOG_NATIVE,
  ALERT_DIALOG_PULSE,
  ALERT_DIALOG_TITLE,
} from './AlertDialog.metrics';
import { alertDialogLook, layerStyle, liftStyle, paperMaxWidth, type AlertDialogLook } from './AlertDialog.look.native';
import type { AlertDialogProps } from './AlertDialog.types.native';
import { AlertDialogBody } from './AlertDialogBody.native';
import { AlertDialogFooter } from './AlertDialogFooter.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { nodeText, useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { CloseButton } from '../../../platform/close-button.native';
import { useFieldScroller } from '../../../platform/field-scroller.native';
import { focusOn } from '../../../platform/focus.native';
import { focusedField } from '../../../platform/focused-field.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { dialogBackdrop } from '../../feedback/Dialog/Dialog.look.native';

/** MUI's `DialogTitle` padding, above, below and at the start. */
const TITLE_PADDING = { verticalUnits: 2, startUnits: 3 } as const;
/** MUI's `DialogContent` side padding. */
const CONTENT_SIDE_UNITS = 3;

/**
 * Android reads a question that appears from its own live regions. iOS has
 * none, and hears it from `useAnnouncement`; a browser from the dialog's role.
 */
const live = () => (Platform.OS === 'android' ? ({ 'aria-live': 'polite' } as const) : null);

interface TitleRowProps extends Pick<AlertDialogProps, 'title' | 'icon' | 'variant'> {
  look: AlertDialogLook;
  narrow: boolean;
  withClose: boolean;
  nativeID: string;
  titleRef: React.Ref<RNText>;
  testID: string;
}

/** The icon (`null` draws none) and the title: beside each other, or on a phone one above the other. */
function TitleRow({ title, icon, variant, look, narrow, withClose, nativeID, titleRef, testID }: TitleRowProps): React.JSX.Element {
  const theme = useUiTheme();
  const stacked = narrow && icon !== null;
  const text: TextStyle = {
    ...muiTypeStyle(theme, 'h6'),
    fontSize: ALERT_DIALOG_TITLE.fontSizePx,
    fontWeight: `${ALERT_DIALOG_TITLE.fontWeight}`,
    color: look.title,
    flexShrink: 1,
  };
  // Stacked, the X stands level with the icon and the title goes under both.
  const endUnits = withClose && !stacked ? ALERT_DIALOG_TITLE.closeClearanceUnits : ALERT_DIALOG_TITLE.endUnits;
  return (
    <View
      testID={`${testID}-title`}
      nativeID={nativeID}
      {...live()}
      style={{
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'flex-start' : 'center',
        gap: theme.spacing(ALERT_DIALOG_TITLE.gapUnits),
        paddingVertical: theme.spacing(TITLE_PADDING.verticalUnits),
        paddingLeft: theme.spacing(TITLE_PADDING.startUnits),
        paddingRight: theme.spacing(endUnits),
      }}
    >
      {icon === null ? null : (
        <View testID={`${testID}-icon`} style={[styles.icon, stacked ? { minHeight: ALERT_DIALOG_TITLE.iconRowPx } : null]}>
          {icon ? (
            renderTextChildren(icon, text)
          ) : (
            <Icon name={variant === 'destructive' ? 'Error' : 'Info'} color={look.icon} size={ALERT_DIALOG_TITLE.iconRowPx} />
          )}
        </View>
      )}
      <RNText ref={titleRef} role="heading" {...webAria({ 'aria-level': 2 })} style={text}>
        {title}
      </RNText>
    </View>
  );
}

/** What the paper tells a screen reader it is: the question, never the word "dialog". */
function paperAria(ids: { title: string; description: string }, title: string | undefined, hasDescription: boolean) {
  return {
    role: 'alertdialog' as const,
    ...(title ? { 'aria-label': title, 'aria-labelledby': ids.title } : null),
    ...(hasDescription ? webAria({ 'aria-describedby': ids.description }) : null),
  };
}

const bodyType = (theme: UiTheme, color: string): TextStyle => ({ ...muiTypeStyle(theme, 'body1'), color });

/**
 * The paper as a place for the browser's focus, only while it holds it: a paper
 * that always accepted it would be one more stop each time Tab goes round.
 */
function usePaperFocus(open: boolean) {
  const ref = React.useRef<View>(null);
  const [holds, setHolds] = React.useState(false);
  React.useEffect(() => {
    if (holds) focusOn(ref.current);
  }, [holds]);
  React.useEffect(() => {
    // A paper taken away with the focus on it never says that it lost it.
    if (!open) setHolds(false);
  }, [open]);
  const props = {
    ref,
    tabIndex: holds ? (-1 as const) : undefined,
    onBlur: (event: BlurEvent) => {
      // A control inside that loses the focus says so here too.
      if (event.target === event.currentTarget) setHolds(false);
    },
  };
  return { props, focus: () => setHolds(true) };
}

/**
 * Where the focus goes: the footer asks for it once the window is up, and
 * whenever its own button can no longer hold it.
 */
function useDialogFocus(open: boolean, scroller: ReturnType<typeof useFieldScroller>) {
  const [shown, setShown] = React.useState(false);
  // Runs before any layout effect, which is where a field inside focuses itself.
  React.useInsertionEffect(() => {
    scroller.at.current.behind = focusedField();
  }, [open, scroller.at]);
  React.useEffect(() => {
    if (open) return;
    setShown(false);
    // The field goes with the window: one of the last opening is not a field that focused itself.
    scroller.at.current.field = null;
  }, [open, scroller.at]);
  const paper = usePaperFocus(open);
  const titleRef = React.useRef<RNText>(null);
  const opening = React.useRef<View | null>(null);
  // A field that focused itself keeps it. A screen reader stops at words, never at the paper.
  const focusDialog = (): void => {
    if (scroller.at.current.field) return;
    if (Platform.OS === 'web') paper.focus();
    else focusOn(titleRef.current);
  };
  return { shown, onShow: () => setShown(true), paperProps: paper.props, titleRef, focusDialog, opening };
}

function Pulse({ radius, testID }: { radius: number; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <PulseRing
      color={theme.palette.primary.main}
      radius={radius}
      spread={ALERT_DIALOG_PULSE.spreadPx}
      durationMs={ALERT_DIALOG_PULSE.durationMs}
      fadeAt={ALERT_DIALOG_PULSE.fadeAt}
      opacity={ALERT_DIALOG_NATIVE.pulseOpacity}
      testID={testID}
    />
  );
}

function CornerClose({ onPress, label, color, testID }: React.ComponentProps<typeof CloseButton>): React.JSX.Element {
  const theme = useUiTheme();
  const inset = theme.spacing(ALERT_DIALOG_CLOSE.insetUnits);
  return (
    <View style={[styles.close, { top: inset, right: inset }]}>
      <CloseButton onPress={onPress} label={label} color={color} testID={testID} />
    </View>
  );
}

interface QuestionProps extends Pick<AlertDialogProps, 'description' | 'children'> {
  look: AlertDialogLook;
  nativeID: string;
  testID: string;
}

function Question({ description, children, look, nativeID, testID }: QuestionProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <>
      {description ? (
        <View testID={testID} nativeID={nativeID} {...live()}>
          {renderTextChildren(description, bodyType(theme, look.description))}
        </View>
      ) : null}
      {renderTextChildren(children, bodyType(theme, look.title))}
    </>
  );
}

/** With no title the words start level with the X, and keep clear of it. */
const contentPadding = (theme: UiTheme, title: string | undefined, withClose: boolean) => ({
  paddingTop: theme.spacing(ALERT_DIALOG_CONTENT.topUnits),
  paddingBottom: theme.spacing(ALERT_DIALOG_CONTENT.bottomUnits),
  paddingLeft: theme.spacing(CONTENT_SIDE_UNITS),
  paddingRight: theme.spacing(!title && withClose ? ALERT_DIALOG_TITLE.closeClearanceUnits : CONTENT_SIDE_UNITS),
});

const spoken = (title: string | undefined, description: React.ReactNode): string =>
  [title, nodeText(description)].filter(Boolean).join('. ');

export function AlertDialog({
  open,
  onClose,
  variant = 'default',
  glow = false,
  pulse = false,
  title,
  description,
  icon,
  closeLabel = EN_US_UI_LABELS.common.close,
  showCloseButton = true,
  onCancel,
  onConfirm,
  children,
  // The footer's own props. A caller shared with the web may still spread
  // MUI's here too: the footer picks what it knows, and nothing is forwarded.
  ...others
}: AlertDialogProps): React.JSX.Element {
  const theme = usePageTheme();
  const insets = useOptionalSafeAreaInsets();
  const { width } = useWindowDimensions();
  const narrow = width < ALERT_DIALOG_NARROW_BELOW;
  const look = alertDialogLook(theme, variant, glow, pulse);
  const testID = resolveTestId(others, 'alert-dialog') as string;
  const id = React.useId();
  const ids = { title: `${id}-title`, description: `${id}-description` };
  const scroller = useFieldScroller();
  const { shown, onShow, paperProps, titleRef, focusDialog, opening } = useDialogFocus(open, scroller);
  useAnnouncement(open ? spoken(title, description) : '', 'polite');
  const leave = (): void => {
    onCancel?.();
    onClose?.();
  };
  const row = { title, icon, variant, look, narrow, titleRef, testID };

  return (
    <ModalLayer
      open={open}
      onRequestDismiss={() => onClose?.()}
      onShow={onShow}
      backdrop={{ testID: `${testID}-backdrop`, style: dialogBackdrop(false) }}
      layerStyle={layerStyle(theme, insets)}
      liftStyle={(overlap) => liftStyle(theme, insets, overlap)}
    >
      <View
        {...paperProps}
        testID={testID}
        {...paperAria(ids, title, Boolean(description))}
        style={[look.paper, { maxWidth: paperMaxWidth(theme, insets, width) }]}
      >
        {pulse ? <Pulse radius={look.radius} testID={`${testID}-pulse`} /> : null}
        <AlertDialogBody
          outer={scroller}
          {...{ shown, opening }}
          contentTestID={`${testID}-content`}
          contentPadding={contentPadding(theme, title, showCloseButton)}
          close={
            showCloseButton ? (
              <CornerClose onPress={leave} label={closeLabel} color={look.close} testID={`${testID}-close-button`} />
            ) : null
          }
          header={title ? <TitleRow {...row} withClose={showCloseButton} nativeID={ids.title} /> : null}
          footer={
            <AlertDialogFooter
              {...others}
              {...{ variant, shown, focusDialog, opening, narrow, testID }}
              onCancel={leave}
              onConfirm={() => onConfirm?.()}
            />
          }
        >
          <Question description={description} look={look} nativeID={ids.description} testID={`${testID}-description`}>
            {children}
          </Question>
        </AlertDialogBody>
      </View>
    </ModalLayer>
  );
}

AlertDialog.displayName = 'AlertDialog';
(AlertDialog as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  icon: { flexShrink: 0, justifyContent: 'center' },
  /** Before the title in reading order, and over it for the finger. */
  close: { position: 'absolute', zIndex: 1 },
});
