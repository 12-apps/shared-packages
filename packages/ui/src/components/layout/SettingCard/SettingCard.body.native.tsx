import * as React from 'react';
import { ActivityIndicator, Platform, Text as RNText, View } from 'react-native';

import { ACTION_LOOK, actionsLook, bodyLook, bodyTextLook, descriptionLook, errorLook } from './SettingCard.look.native';
import { SETTING_CARD, SETTING_SPACE } from './SettingCard.metrics';
import { partTestId } from './SettingCard.part-id';
import type { useSettingCardState } from './SettingCard.state';
import type { SettingCardProps } from './SettingCard.types.native';
import { InsideCard } from './SettingGrid.cell.native';
import { Icon } from '../../../icons/Icon.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import { renderTextChildren } from '../../../platform/text-children';
import { webKeyDownCapture, webKeyUp, type WebKeyEvent } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { heldColors } from '../../form/Button/Button.held.colors';
import { BUTTON_SIZES, buttonPalette } from '../../form/Button/Button.metrics';
import { Button, buttonLabelType, paintFor } from '../../form/Button/Button.native';
import { BUTTON_LABEL_WRAP } from '../../form/Button/Button.native.loading';
import { FormHoldScope, useFormHoldRoot } from '../../form/FormHold/FormHold';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { Collapsible } from '../Collapsible/Collapsible.native';

type CardState = ReturnType<typeof useSettingCardState>;

const buttonInk = (theme: UiTheme, variant: 'solid' | 'text') =>
  paintFor(theme, variant, 'primary', buttonPalette(theme, 'primary'), false).label.color;

/** Closed by default: the longer explanation, which stays mounted so `aria-controls` always names something. */
function LearnMore({ label, children, testId }: { label: string; children: React.ReactNode; testId: string | undefined }): React.JSX.Element {
  const theme = useUiTheme();
  const [expanded, setExpanded] = React.useState(false);
  const regionId = React.useId();
  // The button's own padding, given back, so its words line up with the form above.
  const inset = BUTTON_SIZES.sm.paddingHorizontal;
  return (
    <View style={{ marginLeft: -inset }}>
      <Button
        variant="text"
        size="sm"
        aria-expanded={expanded}
        {...webAria({ 'aria-controls': regionId })}
        onPress={() => setExpanded((was) => !was)}
        icon={
          <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
            <Icon name="ExpandMore" size="xs" color={buttonInk(theme, 'text') as string} />
          </View>
        }
        iconPosition="right"
        testID={partTestId(testId, 'learn-more')}
      >
        {label}
      </Button>
      <Collapsible open={expanded} keepMounted style={{ marginLeft: inset }} dataTestId={partTestId(testId, 'learn-more-content')}>
        <View id={regionId} style={{ paddingTop: theme.spacing(SETTING_SPACE.learnMoreGap) }}>
          {renderTextChildren(children, descriptionLook(theme))}
        </View>
      </Collapsible>
    </View>
  );
}

/** The failure line, said the moment it appears: by its role in a browser, by its live region on Android, outright on iOS. */
function SaveError({ id, message, testId }: { id: string; message: string | null; testId: string | undefined }): React.JSX.Element | null {
  const theme = useUiTheme();
  useAnnouncement(message ?? '', 'assertive');
  if (!message) return null;
  return (
    <RNText id={id} role="alert" accessibilityLiveRegion="assertive" testID={partTestId(testId, 'error')} style={errorLook(theme)}>
      {message}
    </RNText>
  );
}

/** What this writes on a browser's element, typed by hand: this code is checked with no DOM. */
interface MarkedElement {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

/**
 * Save takes no press while it saves or the form holds it, and is not
 * `disabled`, which would drop the focus it has. react-native-web has no way to
 * say one without the other, so the attribute is written on the element. A
 * device is told "busy": there `Pressable` lets its own `disabled` answer over
 * `aria-disabled`.
 *
 * react-native-web writes the same attribute as `disabled` changes, so it is
 * settled again after each such change.
 */
function useWaitingMark(waits: boolean, disabled: boolean) {
  const ref = React.useRef<View>(null);
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const button = ref.current as unknown as MarkedElement;
    if (waits || disabled) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  }, [waits, disabled]);
  return { ref, ...(waits && Platform.OS !== 'web' ? { 'aria-busy': true } : {}) };
}

function SaveButton({ card, held, copy, errorId, testId }: {
  card: CardState;
  held: boolean;
  copy: SettingCardProps['copy'];
  errorId: string;
  testId: string | undefined;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { saving, error, saveDisabled, save } = card;
  const label = saving ? copy.saving : copy.save;
  const look = held ? heldColors(theme) : null;
  const waiting = useWaitingMark(saving || held, saveDisabled);
  return (
    <Button
      {...waiting}
      variant="solid"
      wrapLabel
      onPress={() => (held ? undefined : save())}
      disabled={saveDisabled}
      {...webAria({ 'aria-describedby': error ? errorId : undefined })}
      style={look ? [ACTION_LOOK, { backgroundColor: look.backgroundColor }] : ACTION_LOOK}
      icon={
        saving ? (
          <View aria-hidden testID={partTestId(testId, 'saving')}>
            <ActivityIndicator size={SETTING_CARD.spinnerSize} color={look?.color ?? buttonInk(theme, 'solid')} />
          </View>
        ) : undefined
      }
      iconPosition="left"
      testID={partTestId(testId, 'save')}
    >
      {look ? <RNText style={[buttonLabelType(theme, 'md'), BUTTON_LABEL_WRAP, { color: look.color }]}>{label}</RNText> : label}
    </Button>
  );
}

/**
 * Ways out of an open card, none of which a card that is saving takes.
 *
 * Escape counts when it goes down in the card itself, not in a layer the form
 * opened, and answers as it comes up: react-native-web's text field keeps the
 * press to itself, and a list that used the key keeps the release. The release
 * goes no further, or a dialog round the card would close on it too.
 */
function useWaysOut(cancel: () => void) {
  // A browser has no Back, and react-native-web logs an error when it is listened for.
  useEscapeKey(cancel, { active: Platform.OS !== 'web' });
  const pressed = React.useRef(false);
  return {
    onAccessibilityEscape: cancel,
    ...webKeyDownCapture((event: WebKeyEvent) => {
      const card = event.currentTarget as { contains: (node: unknown) => boolean };
      if (event.key === 'Escape') pressed.current = card.contains(event.target);
    }),
    ...webKeyUp((event) => {
      if (event.key !== 'Escape' || !pressed.current) return;
      pressed.current = false;
      event.stopPropagation();
      cancel();
    }),
  };
}

interface OpenBodyProps extends Pick<SettingCardProps, 'copy' | 'learnMore' | 'children'> {
  bodyRef: React.Ref<View>;
  titleId: string;
  errorId: string;
  card: CardState;
  testId: string | undefined;
}

/**
 * The open card: the host's form, the disclosure, the failure line and the two
 * actions. It is its own form for `useFormHold`: an upload in it holds this Save
 * and no other card's, and Cancel stays live so the host can stop the upload.
 */
export function OpenBody({ bodyRef, titleId, errorId, copy, learnMore, children, card, testId }: OpenBodyProps): React.JSX.Element {
  const theme = useUiTheme();
  const hold = useFormHoldRoot({ isolate: true });
  const waysOut = useWaysOut(card.cancel);
  return (
    <View
      ref={bodyRef}
      role="group"
      aria-labelledby={titleId}
      {...waysOut}
      // A device draws no view of its own for one that only lays out, and the scrub would have nothing to reach.
      collapsable={false}
      testID={partTestId(testId, 'body')}
      style={bodyLook(theme)}
    >
      <FormHoldScope value={hold}>
        <InsideCard>
          <View>{renderTextChildren(children, bodyTextLook(theme))}</View>
        </InsideCard>
      </FormHoldScope>
      {learnMore ? (
        <LearnMore label={copy.learnMore} testId={testId}>
          {learnMore}
        </LearnMore>
      ) : null}
      <SaveError id={errorId} message={card.error} testId={testId} />
      <View style={actionsLook(theme)}>
        <Button
          variant="ghost"
          color="neutral"
          wrapLabel
          onPress={card.cancel}
          disabled={card.saving}
          style={ACTION_LOOK}
          testID={partTestId(testId, 'cancel')}
        >
          {copy.cancel}
        </Button>
        <SaveButton card={card} held={hold.busy} copy={copy} errorId={errorId} testId={testId} />
      </View>
    </View>
  );
}
