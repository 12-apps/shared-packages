import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text as RNText, View, type StyleProp, type TextStyle } from 'react-native';

import { Alert } from '../../data-display/Alert/Alert.native';
import { Button } from '../../form/Button/Button.native';
import CheckCircleOutline from '../../../icons/glyphs/CheckCircleOutline';
import { Icon } from '../../../icons/Icon.native';
import { Heading } from '../../typography/Heading/Heading.native';
import { focusOn, moveKeyboardFocus } from '../../../platform/focus.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { markHere } from '../../../tokens/words-on-fill';
import { SEQUENCE_METRICS as M } from './SequenceResolver.metrics';
import {
  actionStyle,
  categoryDescriptionStyle,
  categoryLabelStyle,
  categoryRowStyle,
  categoryTextStyle,
  countBadgeStyle,
  doneStyle,
  footerStyle,
  introListStyle,
  secondaryTextStyle,
  titleStyle,
} from './SequenceResolver.look.native';
import type { SequenceAction, SequenceDone, SequenceIntro, SequenceStep } from './SequenceResolver.types.native';
import { ownWords } from '../../../platform/words-around';
import { useFocusOnRise } from './useFocusOnRise';

/** A node a screen moves focus to: its title (a `Text`) or its body (a `View`). */
export type Focusable = RNText | View;

interface TitleProps {
  id: string;
  style: StyleProp<TextStyle>;
  children: React.ReactNode;
}

/**
 * The resolver's own title (intro, end screen, overview): the library's
 * `Heading` (the theme's font, an `h2` for the reader), as the web's
 * `<h2 id tabIndex={-1}>`. Its focus is moved there for the reader, so it is a
 * focus stop only until focus leaves it: react-native-web's trap, when Tab
 * goes round the dialog, lands on the first node that takes `.focus()`,
 * `tabIndex -1` included, and the overview's title comes before close.
 */
export const ResolverTitle = React.forwardRef<RNText, TitleProps>(({ id, style, children }, ref) => {
  const [stop, setStop] = useState(true);
  // `onBlur` reaches the host node; react-native-web's `Text` passes it on, the props type leaves it out.
  const own = { nativeID: id, id, accessible: true, onBlur: () => setStop(false), ...(stop ? { tabIndex: -1 } : {}) } as object;
  return ownWords(
    <Heading ref={ref} level="h2" {...own} style={style}>
      {children}
    </Heading>
  );
});
ResolverTitle.displayName = 'ResolverTitle';

/**
 * Moves focus, and the screen reader's, to `target` (else `fallback`)
 * whenever `screenKey` changes and on mount. An empty key: the screen is kept
 * but not showing, so it takes no focus.
 */
export function useFocusOnScreen(
  screenKey: string,
  target: React.RefObject<Focusable | null>,
  fallback: React.RefObject<Focusable | null>,
): void {
  useEffect(() => {
    if (!screenKey) return;
    focusOn(target.current ?? fallback.current);
  }, [screenKey, target, fallback]);
}

/** The DOM a react-native-web view sits in; a device has none. */
interface OwnerDocument {
  activeElement: unknown;
  body: unknown;
}

/**
 * In a browser, a button that disables itself under the pointer drops focus to
 * the page behind the dialog. While busy, focus that fell out lands on the
 * step body (`aria-busy`) instead. A device never drops focus to a page, so
 * nothing runs there.
 */
function useKeepFocusWhileBusy(busy: boolean, body: React.RefObject<View | null>): void {
  useEffect(() => {
    if (!busy) return undefined;
    const rescue = (): void => {
      const node = body.current;
      const doc = (node as { ownerDocument?: OwnerDocument } | null)?.ownerDocument;
      if (!node || !doc) return;
      if (!doc.activeElement || doc.activeElement === doc.body) moveKeyboardFocus(node);
    };
    rescue();
    const frame = requestAnimationFrame(rescue);
    return () => cancelAnimationFrame(frame);
  }, [busy, body]);
}

interface IntroProps {
  intro: SequenceIntro;
  titleId: string;
  testId: string;
  screenKey: string;
}

interface CategoryRowProps {
  category: SequenceIntro['categories'][number];
  index: number;
  last: boolean;
  testId: string;
}

function CategoryRow({ category, index, last, testId }: CategoryRowProps): React.JSX.Element {
  const theme = useUiTheme();
  const badge = countBadgeStyle(theme);
  return (
    <Pressable
      role="button"
      onPress={category.onPick}
      testID={`${testId}-category-${index}`}
      style={({ pressed }) => categoryRowStyle(theme, last, pressed)}
    >
      <View style={badge.box}>
        <RNText style={badge.text}>{category.count}</RNText>
      </View>
      <View style={categoryTextStyle}>
        <RNText style={categoryLabelStyle(theme)}>{category.label}</RNText>
        {category.description ? <RNText style={categoryDescriptionStyle(theme)}>{category.description}</RNText> : null}
      </View>
      <Icon name="ChevronRight" color={theme.palette.text.secondary} aria-hidden />
    </Pressable>
  );
}

/** The kinds with their counts, and "resolve them all". */
export function SequenceIntroBody({ intro, titleId, testId, screenKey }: IntroProps): React.JSX.Element {
  const theme = useUiTheme();
  const titleRef = useRef<RNText | null>(null);
  useFocusOnScreen(screenKey, titleRef, titleRef);
  return (
    <>
      <View style={{ gap: theme.spacing(0.5) }}>
        <ResolverTitle ref={titleRef} id={titleId} style={titleStyle(theme, M.title, 1.25)}>
          {intro.title}
        </ResolverTitle>
        {intro.description ? <RNText style={secondaryTextStyle(theme)}>{intro.description}</RNText> : null}
      </View>
      <View role="list" style={introListStyle(theme)}>
        {intro.categories.map((category, index) => (
          <View role="listitem" key={`${index}-${category.label}`}>
            <CategoryRow category={category} index={index} last={index === intro.categories.length - 1} testId={testId} />
          </View>
        ))}
      </View>
      <Button
        variant="solid"
        color="primary"
        size="lg"
        fullWidth
        wrapLabel
        minTapHeight={M.startAllHeight}
        onClick={intro.onStartAll}
        dataTestId={`${testId}-start-all`}
      >
        {intro.startAllLabel}
      </Button>
    </>
  );
}

interface ActionProps {
  action: SequenceAction;
  busy: boolean;
  touch: boolean;
  variant: 'solid' | 'outline' | 'text';
  testId: string;
  split?: boolean;
}

function ActionButton({ action, busy, touch, variant, testId, split = false }: ActionProps): React.JSX.Element {
  const text = variant === 'text';
  const ref = useRef<View | null>(null);
  const disabled = busy || action.disabled === true;
  useFocusOnRise(action.autoFocus, disabled, () => focusOn(ref.current));
  return (
    <Button
      ref={ref}
      variant={variant}
      color={variant === 'outline' ? 'neutral' : 'primary'}
      size="md"
      wrapLabel
      onClick={action.onClick}
      disabled={disabled}
      minTapHeight={touch ? M.touchTarget : undefined}
      dataTestId={testId}
      style={text ? { alignSelf: 'flex-start' } : actionStyle(touch, split)}
    >
      {action.label}
    </Button>
  );
}

interface StepProps {
  step: SequenceStep;
  /** Kept mounted under the overview, out of sight and out of the accessibility tree. */
  hidden?: boolean;
  /** The default secondary: skip. */
  skip: SequenceAction;
  busy: boolean;
  error: string | null;
  touch: boolean;
  testId: string;
  screenKey: string;
  titleRef: React.RefObject<Focusable | null>;
}

/** The step's footer: its secondary (skip by default; `false` for none) and its primary. */
function StepFooter({ step, skip, busy, touch, testId }: Pick<StepProps, 'step' | 'skip' | 'busy' | 'touch' | 'testId'>) {
  const theme = useUiTheme();
  const secondary = step.secondary === false ? undefined : (step.secondary ?? skip);
  if (!secondary && !step.primary) return null;
  const layout = step.footer ?? 'end';
  const split = layout === 'split';
  return (
    <View style={footerStyle(theme, touch, layout)} testID={`${testId}-footer`}>
      {secondary ? (
        <ActionButton action={secondary} busy={busy} touch={touch} split={split} variant="outline" testId={`${testId}-secondary`} />
      ) : null}
      {step.primary ? (
        <ActionButton action={step.primary} busy={busy} touch={touch} split={split} variant="solid" testId={`${testId}-primary`} />
      ) : null}
    </View>
  );
}

function ErrorAlert({ error, testId }: { error: string | null; testId: string }): React.JSX.Element | null {
  return error ? <Alert variant="danger" announce="assertive" description={error} dataTestId={`${testId}-error`} /> : null;
}

/** The host's body, its error, the tertiary text button and the footer. */
export function SequenceStepBody(props: StepProps): React.JSX.Element {
  const { step, skip, busy, error, touch, testId, screenKey, titleRef, hidden = false } = props;
  const theme = useUiTheme();
  const bodyRef = useRef<View | null>(null);
  useFocusOnScreen(hidden ? '' : screenKey, titleRef, bodyRef);
  useKeepFocusWhileBusy(busy && !hidden, bodyRef);
  return (
    <View
      testID={`${testId}-step`}
      aria-hidden={hidden || undefined}
      importantForAccessibility={hidden ? 'no-hide-descendants' : undefined}
      style={hidden ? { display: 'none' } : { gap: theme.spacing(2.25) }}
    >
      <View ref={bodyRef} aria-busy={busy} {...({ tabIndex: -1 } as object)} style={{ minWidth: 0 }}>
        {step.content}
      </View>
      <ErrorAlert error={error} testId={testId} />
      {step.tertiary ? (
        <ActionButton action={step.tertiary} busy={busy} touch={touch} variant="text" testId={`${testId}-tertiary`} />
      ) : null}
      <StepFooter step={step} skip={skip} busy={busy} touch={touch} testId={testId} />
    </View>
  );
}

interface DoneProps {
  done: SequenceDone;
  titleId: string;
  error: string | null;
  touch: boolean;
  onConfirm: () => void;
  testId: string;
  screenKey: string;
}

/** The end screen: a check, the host's title and sentence, one button that closes. */
export function SequenceDoneBody({ done, titleId, error, touch, onConfirm, testId, screenKey }: DoneProps): React.JSX.Element {
  const theme = useUiTheme();
  const titleRef = useRef<RNText | null>(null);
  useFocusOnScreen(screenKey, titleRef, titleRef);
  return (
    <View style={doneStyle(theme)} testID={`${testId}-done`}>
      <Icon glyph={CheckCircleOutline} size={M.doneIcon} color={markHere(theme, theme.palette.success)} aria-hidden />
      <ResolverTitle ref={titleRef} id={titleId} style={[titleStyle(theme, M.doneTitle, 1.3), { textAlign: 'center' }]}>
        {done.title}
      </ResolverTitle>
      {done.description ? (
        <RNText style={[secondaryTextStyle(theme), { textAlign: 'center' }]}>{done.description}</RNText>
      ) : null}
      <ErrorAlert error={error} testId={testId} />
      <Button
        variant="solid"
        color="primary"
        size="md"
        fullWidth={touch}
        wrapLabel
        minTapHeight={M.touchTarget}
        onClick={onConfirm}
        dataTestId={`${testId}-done-confirm`}
        style={{ marginTop: theme.spacing(1) }}
      >
        {done.confirmLabel}
      </Button>
    </View>
  );
}
