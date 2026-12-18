/**
 * The native `InlineConfirm`: the web's in-place confirmation of an
 * irreversible act, on React Native primitives. The same contract: nothing
 * runs until the verb is pressed, one write per confirmation, a failure stays
 * visible and is announced, focus starts on the safe button and is handed
 * back through `returnFocusTo` on cancel. Drawn in the tree, never a portal.
 */
import * as React from 'react';
import { AccessibilityInfo, Platform, View, type ViewStyle } from 'react-native';

import { failureText, INLINE_CONFIRM_NARROW_BELOW } from './InlineConfirm.base';
import type { InlineConfirmFocusTarget, InlineConfirmProps } from './InlineConfirm.types.native';
import type { WebKeyEvent } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import { Text } from '../../typography/Text/Text.native';

/** A target that can also take the keyboard's focus (react-native-web, a hardware keyboard). */
function hasFocus(target: object): target is { focus: () => void } {
  return 'focus' in target && typeof target.focus === 'function';
}

/**
 * Moves the keyboard's focus where the host has one, and the screen reader's.
 * react-native-web has no `sendAccessibilityEvent` (its DOM focus is the
 * screen reader's), so the event is sent only where it exists.
 */
function focusOn(target: InlineConfirmFocusTarget | null | undefined): void {
  if (!target) return;
  if (hasFocus(target)) target.focus();
  const send: unknown = AccessibilityInfo.sendAccessibilityEvent;
  if (typeof send === 'function') AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
}

/**
 * Run the act once: pending while its promise is out, the failure kept and
 * announced, with focus on the verb so the reader retries from there. A
 * confirmation the host closed forgets its failure.
 */
function useConfirmRun(open: boolean, onConfirm: InlineConfirmProps['onConfirm'], errorText?: string) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  const run = React.useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setPending(true);
    // Called in the press itself, so the act starts in the reader's gesture.
    new Promise<unknown>((resolve) => resolve(onConfirm()))
      .catch((reason: unknown) => setError(failureText(reason, errorText)))
      .finally(() => {
        inFlight.current = false;
        setPending(false);
      });
  }, [errorText, onConfirm]);
  const reset = React.useCallback(() => setError(null), []);
  const confirmRef = React.useRef<View | null>(null);
  // Only once the verb is live again: while loading the native Button is
  // disabled, and a disabled control cannot take the focus.
  React.useEffect(() => {
    if (error !== null && !pending) focusOn(confirmRef.current);
  }, [error, pending]);
  React.useEffect(() => {
    if (!open) setError(null);
  }, [open]);
  return { pending, error, confirmRef, run, reset };
}

/**
 * Focus moves to the cancel when the confirmation opens — the safe tap.
 * Backing out hands focus back AFTER the host has re-rendered, on the commit
 * that closes the confirmation (or unmounts it), to `returnFocusTo()`.
 */
function useReturnFocus(open: boolean, cancelRef: React.RefObject<View | null>, returnFocusTo: InlineConfirmProps['returnFocusTo']): () => void {
  const wanted = React.useRef(false);
  const target = React.useRef(returnFocusTo);
  React.useEffect(() => {
    target.current = returnFocusTo;
  });
  const giveBack = React.useCallback(() => {
    if (!wanted.current) return;
    wanted.current = false;
    focusOn(target.current?.());
  }, []);
  React.useEffect(() => {
    if (!open) {
      giveBack();
      return;
    }
    focusOn(cancelRef.current);
  }, [cancelRef, giveBack, open]);
  // A host that unmounts the confirmation instead of closing it.
  React.useEffect(() => giveBack, [giveBack]);
  return React.useCallback(() => {
    wanted.current = true;
  }, []);
}

/**
 * The action row. The cancel stays FIRST in the tree, so it is first in the
 * focus order; the reversed direction draws the verb at the start edge (wide)
 * or on top (narrow, each button on a whole line).
 */
function actionsStyle(theme: UiTheme, narrow: boolean): ViewStyle {
  return {
    marginTop: theme.spacing(1),
    flexDirection: narrow ? 'column-reverse' : 'row-reverse',
    flexWrap: narrow ? 'nowrap' : 'wrap',
    justifyContent: 'flex-end',
    alignItems: narrow ? 'stretch' : 'center',
    gap: theme.spacing(1),
  };
}

/** The question, what happens, what cannot be undone, and a failure: every word the host's. */
function Wording({
  titleId,
  title,
  description,
  irreversibleNote,
  error,
  dataTestId,
}: Pick<InlineConfirmProps, 'title' | 'description' | 'irreversibleNote'> & {
  titleId: string;
  error: string | null;
  dataTestId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const gap = { marginTop: theme.spacing(0.5) };
  return (
    <>
      <View nativeID={titleId} style={{ marginTop: theme.spacing(1.5) }}>
        <Text weight="semibold">{title}</Text>
      </View>
      {description ? (
        <Text fade style={gap}>
          {description}
        </Text>
      ) : null}
      {irreversibleNote ? (
        <Text weight="semibold" dataTestId={`${dataTestId}-irreversible`} style={gap}>
          {irreversibleNote}
        </Text>
      ) : null}
      {error ? (
        <View role="alert" accessibilityLiveRegion="assertive" style={gap}>
          <Text color="danger" dataTestId={`${dataTestId}-error`}>
            {error}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/**
 * Under react-native-web, while the write is out the verb is `loading`, which the native `Button` makes natively
 * disabled (it has no busy mode that stays focusable), so the pressed verb would drop the focus to the page and an
 * Escape there would reach an enclosing Dialog. The row itself takes the focus the moment the write starts
 * (FUT-7400 R2-F1) and holds Tab and Shift+Tab meanwhile, which would otherwise land on a Dialog's backdrop
 * (R3-F4b); a failure gives the focus to the verb again once that is live. Only on the web: on a device a focus
 * move is a screen-reader jump, and there is no Tab (R3-F1).
 */
function useHoldFocusWhilePending(pending: boolean): { ref: React.RefObject<View | null>; onKeyDown?: (event: WebKeyEvent & { preventDefault: () => void }) => void } {
  const rowRef = React.useRef<View | null>(null);
  React.useEffect(() => {
    if (pending && Platform.OS === 'web') focusOn(rowRef.current);
  }, [pending]);
  if (!pending || Platform.OS !== 'web') return { ref: rowRef };
  return {
    ref: rowRef,
    onKeyDown: (event) => {
      if (event.key === 'Tab') event.preventDefault();
    },
  };
}

/**
 * Escape backs out where there is a keyboard to press it (react-native-web); a device has none. It is answered on
 * `keyup` and stopped there: react-native-web's Modal closes on a document `keyup` Escape, and a keydown answer would
 * unmount this row before its keyup, which then reached an enclosing Dialog and closed it too (FUT-7400 R1-F1).
 */
function escapeUp(cancel: () => void): object {
  return {
    onKeyUp: (event: WebKeyEvent & { stopPropagation: () => void }) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      cancel();
    },
  };
}

export function InlineConfirm({
  open,
  title,
  description,
  irreversibleNote,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  errorText,
  returnFocusTo,
  dataTestId = 'inline-confirm',
}: InlineConfirmProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const titleId = React.useId();
  const cancelRef = React.useRef<View | null>(null);
  const { width, onLayout } = useMeasure();
  const { pending, error, confirmRef, run, reset } = useConfirmRun(open, onConfirm, errorText);
  const askForFocusBack = useReturnFocus(open, cancelRef, returnFocusTo);
  const hold = useHoldFocusWhilePending(pending);

  const cancel = React.useCallback(() => {
    if (pending) return;
    reset();
    askForFocusBack();
    onCancel();
  }, [askForFocusBack, onCancel, pending, reset]);

  if (!open) return null;
  // Unmeasured (before the first layout) it is drawn wide; the layout settles it.
  const narrow = width !== null && width < INLINE_CONFIRM_NARROW_BELOW;
  return (
    <View
      {...hold}
      testID={dataTestId}
      role="group"
      aria-labelledby={titleId}
      aria-busy={pending}
      tabIndex={-1}
      onLayout={onLayout}
      {...escapeUp(cancel)}
      style={{ width: '100%', borderTopWidth: 1, borderTopColor: theme.palette.divider }}
    >
      <Wording titleId={titleId} title={title} description={description} irreversibleNote={irreversibleNote} error={error} dataTestId={dataTestId} />
      {/* While the write is out both buttons are natively disabled (the verb
          `loading`), so under react-native-web the row holds the focus meanwhile. Not aria-disabled
          only: react-native-web's Pressable writes aria-disabled from its own
          `disabled`, so the native Button cannot carry it alone. */}
      <View style={actionsStyle(theme, narrow)} testID={`${dataTestId}-actions`}>
        <Button
          ref={cancelRef}
          variant="outline"
          color="primary"
          fullWidth={narrow}
          disabled={pending}
          onClick={cancel}
          dataTestId={`${dataTestId}-cancel`}
        >
          {cancelText}
        </Button>
        <Button ref={confirmRef} variant="solid" color="danger" fullWidth={narrow} loading={pending} onClick={run} dataTestId={`${dataTestId}-confirm`}>
          {confirmText}
        </Button>
      </View>
    </View>
  );
}

InlineConfirm.displayName = 'InlineConfirm';
