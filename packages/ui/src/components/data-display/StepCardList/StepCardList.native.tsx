import * as React from 'react';
import { Pressable, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import {
  CHANGE_WORD_PADDING,
  CHANGE_WORD_PADDING_NARROW_X,
  CHANGE_WORD_WEIGHT,
  changeWordIsNarrow,
  CLOSED_PADDING_X,
  CLOSED_PADDING_Y,
  FOCUS_RING_WIDTH,
  LIST_GAP,
  MARKER_BORDER_WIDTH,
  MARKER_GLYPH_SIZE,
  MARKER_SIZE,
  OPEN_GAP,
  OPEN_PADDING,
  ROW_GAP,
  STEP_CARD_LIST_TEST_ID,
  STEP_CARD_RADIUS,
} from './StepCardList.metrics';
import { onStepCard } from './StepCardList.ink';
import type { StepCardItem, StepCardListProps, StepCardState } from './StepCardList.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { focusOn } from '../../../platform/focus.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { controlPaint } from '../../../tokens/brand-fill';
import { MUI_TYPE, muiTypeStyle } from '../../../tokens/mui-type';
import { roleLine, roleMark, roleSelectedWord, roleWord } from '../../../tokens/role-paint';
import { withStepInk } from '../../../tokens/role-step';
import type { UiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card.native';
import { CARD_BORDER_WIDTH, CARD_PAPER_SHADOW } from '../../layout/Card/Card.metrics';
import { Text } from '../../typography/Text/Text.native';
import { ownWords } from '../../../platform/words-around';

/** What a marker draws: a check, or a numbered circle outlined in the step's colour. */
type MarkerKind = 'done' | 'current' | 'todo' | 'invalid';

/** The marker's look: filled when done, outlined otherwise (red when the answer is invalid). */
export function markerLook(theme: UiTheme, kind: MarkerKind): { circle: ViewStyle; ink: string } {
  const { palette } = theme;
  if (kind === 'done') {
    const { fill, ink } = controlPaint(theme, 'primary', palette.primary);
    return { circle: { backgroundColor: fill }, ink };
  }
  // MUI's `error` is the theme's `danger`. The todo digit takes the page's ink: `text.secondary` on the card's `action.hover` fill read too faint (FUT-6400).
  const edge = { invalid: onStepCard(theme, roleLine(theme, palette.danger), 'nonText'), current: onStepCard(theme, roleMark(theme, palette.primary), 'nonText'), todo: palette.divider }[kind];
  const ink = { invalid: onStepCard(theme, roleWord(palette.danger)), current: onStepCard(theme, roleWord(palette.primary)), todo: palette.text.primary }[kind];
  return { circle: { borderWidth: MARKER_BORDER_WIDTH, borderStyle: 'solid', borderColor: edge }, ink };
}

/** The card's own edge and surface per state, over the outlined card's 1px divider edge. */
export function cardLook(theme: UiTheme, look: StepCardState): ViewStyle {
  const base: ViewStyle = { borderRadius: STEP_CARD_RADIUS };
  // No padding of its own on a done or error card: the button inside is the whole card.
  if (look === 'done' || look === 'error') return { ...base, padding: 0, overflow: 'hidden' };
  // Visible, so the paper shadow is not clipped by the card itself.
  if (look === 'current') return { ...base, padding: OPEN_PADDING, boxShadow: [...CARD_PAPER_SHADOW], overflow: 'visible' };
  return {
    ...base,
    padding: 0,
    overflow: 'visible',
    borderStyle: 'dashed',
    borderColor: theme.palette.divider,
  };
}

/** The face of a step still to come: it pads and tints the whole card, out to the far edge of its border, over the card's own paper. */
export const todoRowLook = (theme: UiTheme): ViewStyle => ({
  ...row,
  margin: -CARD_BORDER_WIDTH,
  paddingHorizontal: CLOSED_PADDING_X + CARD_BORDER_WIDTH,
  paddingVertical: CLOSED_PADDING_Y + CARD_BORDER_WIDTH,
  borderRadius: STEP_CARD_RADIUS,
  backgroundColor: theme.palette.action.hover,
});

/** The "change" word: the primary as a word on the hovered card (FUT-6400). */
export function changeWordStyle(theme: UiTheme, narrow: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body2'),
    fontWeight: CHANGE_WORD_WEIGHT,
    color: onStepCard(theme, roleSelectedWord(withStepInk(theme, theme.palette.primary))),
    paddingVertical: CHANGE_WORD_PADDING,
    paddingHorizontal: narrow ? CHANGE_WORD_PADDING_NARROW_X : CHANGE_WORD_PADDING,
    flexShrink: 0,
    alignSelf: 'center',
  };
}

/** The open card's heading: `body1` in bold. */
export function headingStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body1'), fontWeight: '700', color: theme.palette.text.primary, flexShrink: 1 };
}

const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP };
const doneRow: ViewStyle = { ...row, alignItems: 'flex-start', paddingHorizontal: CLOSED_PADDING_X, paddingVertical: CLOSED_PADDING_Y };

function Marker({ kind, number }: { kind: MarkerKind; number: number }): React.JSX.Element {
  const theme = useUiTheme();
  const look = markerLook(theme, kind);
  return (
    <View
      aria-hidden
      {...({ dataSet: { marker: kind } } as object)}
      style={[
        { width: MARKER_SIZE, height: MARKER_SIZE, borderRadius: MARKER_SIZE / 2, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
        look.circle,
      ]}
    >
      {kind === 'done' ? (
        <Icon name="Check" size={MARKER_GLYPH_SIZE} color={look.ink} />
      ) : (
        <RNText style={{ ...muiTypeStyle(theme, 'body2'), fontWeight: '700', color: look.ink, lineHeight: MUI_TYPE.body2.fontSize * 1.2 }}>
          {number}
        </RNText>
      )}
    </View>
  );
}

interface RowProps {
  item: StepCardItem;
  number: number;
  testId: string;
  /** Unique per list, so two lists never share an `aria-describedby` target. */
  errorId: string;
  /** The list is no wider than `sm`: the "change" word gives up some padding. */
  narrow: boolean;
}

/** The done card's words: caption, bold answer, muted line and, when wrong, the error. */
function DoneText({ item, number, testId, errorId, described }: RowProps & { described: boolean }): React.JSX.Element {
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
      <Text size="xs" color="secondary">
        {item.caption ?? `${number} · ${item.title}`}
      </Text>
      {item.answer ? (
        <Text size="md" weight="semibold" dataTestId={`${testId}-answer`}>
          {item.answer}
        </Text>
      ) : null}
      {item.detail ? (
        <Text size="xs" color="secondary" dataTestId={`${testId}-detail`}>
          {item.detail}
        </Text>
      ) : null}
      {item.state === 'error' && item.error ? (
        // Out of the button's NAME only when the button is described by it; a card with no button has nothing else to read it.
        <Text id={errorId} aria-hidden={described || undefined} size="xs" color="danger" dataTestId={`${testId}-error`}>
          {item.error}
        </Text>
      ) : null}
    </View>
  );
}

/** The keyboard's ring on the done card's button: the web's 2px primary outline, drawn inside the card's clipped edge. */
export function focusRingLook(theme: UiTheme, focused: boolean): ViewStyle {
  if (!focused) return { outlineWidth: 0 };
  return { outlineStyle: 'solid', outlineWidth: FOCUS_RING_WIDTH, outlineOffset: -FOCUS_RING_WIDTH, outlineColor: onStepCard(theme, roleMark(theme, theme.palette.primary), 'nonText') };
}

/** The done card: what was answered, and the way back to it. */
function DoneRow({ item, number, testId, errorId, narrow }: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  const [hovered, setHovered] = React.useState(false);
  const ring = useFocusRing();
  const wrong = item.state === 'error';
  const body = (
    <>
      <Marker kind={wrong ? 'invalid' : 'done'} number={number} />
      <DoneText item={item} number={number} testId={testId} errorId={errorId} narrow={narrow} described={Boolean(item.onChange)} />
    </>
  );
  if (!item.onChange) return <View style={doneRow}>{body}</View>;
  return (
    <Pressable
      role="button"
      onPress={item.onChange}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...ring.handlers}
      aria-label={item.changeAriaLabel}
      // A device has no `aria-describedby`: its screen reader reads the error as the button's hint.
      accessibilityHint={wrong && item.error ? item.error : undefined}
      {...webAria({ 'aria-describedby': wrong && item.error ? errorId : undefined })}
      testID={`${testId}-change`}
      style={[
        doneRow,
        { width: '100%' },
        hovered ? { backgroundColor: theme.palette.action.hover } : null,
        focusRingLook(theme, ring.focused),
      ]}
    >
      {body}
      {item.changeLabel ? (
        <RNText testID={`${testId}-change-label`} style={changeWordStyle(theme, narrow)}>
          {item.changeLabel}
        </RNText>
      ) : null}
    </Pressable>
  );
}

interface CurrentProps extends Pick<RowProps, 'item' | 'number'> {
  /** The step took the current place after the list was drawn (or `focusOnMount` asked for it). */
  arrived: boolean;
  /** All-open mode: heading and face only, with no focus move. */
  quiet: boolean;
  headingLevel: 2 | 3 | 4 | 5 | 6;
}

/**
 * The open card. When the step ARRIVES (after "continue" or "change") its
 * heading takes focus, so a keyboard or screen-reader user is not left behind
 * by the card they pressed being redrawn. In `quiet` mode it only draws.
 */
function CurrentBody({ item, number, arrived, quiet, headingLevel }: CurrentProps): React.JSX.Element {
  const theme = useUiTheme();
  const heading = React.useRef<RNText>(null);
  // The card mounts when its step becomes current, so `arrived` is read once.
  const arrivedOnMount = React.useRef(arrived && !quiet).current;
  React.useEffect(() => {
    if (arrivedOnMount) focusOn(heading.current);
  }, [arrivedOnMount]);
  return (
    <View style={{ gap: OPEN_GAP }}>
      <View style={row}>
        <Marker kind={item.invalid ?? item.state === 'error' ? 'invalid' : 'current'} number={number} />
        <RNText
          ref={heading}
          role="heading"
          {...webAria({ 'aria-level': headingLevel })}
          // A device has no `aria-current`, and the list item is no accessibility element: the heading, where `focusOn` lands, carries the step's "selected", as the lib's tabs and pages do.
          accessibilityState={quiet ? undefined : { selected: true }}
          // Android makes a Text an accessibility element only with a press handler (iOS always): without this, no screen reader there reaches the heading or its "selected".
          accessible
          {...({ tabIndex: -1 } as object)}
          style={headingStyle(theme)}
        >
          {item.title}
        </RNText>
      </View>
      {item.children}
    </View>
  );
}

/** A closed card's face: the answer of a done step, or the name of one still to come. */
function ClosedFace(props: RowProps): React.JSX.Element {
  const { item, number } = props;
  const theme = useUiTheme();
  if (item.state !== 'todo') return <DoneRow {...props} />;
  return (
    <View style={todoRowLook(theme)}>
      <Marker kind="todo" number={number} />
      {/* The page's own ink: `text.secondary` on the card's `action.hover` fill read 4.35:1 (FUT-6383). */}
      <Text size="md">{item.title}</Text>
    </View>
  );
}

interface StepItemProps extends RowProps, Pick<CurrentProps, 'arrived' | 'headingLevel'> {
  allOpen: boolean;
}

/** One list item: the card in the look of its state. */
function StepItem({ item, number, testId, errorId, narrow, allOpen, ...open }: StepItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const isCurrent = item.state === 'current' && !allOpen;
  const isOpen = isCurrent || allOpen;
  return (
    <View
      role="listitem"
      testID={testId}
      aria-current={isCurrent ? 'step' : undefined}
      {...({ dataSet: { state: allOpen ? 'open' : item.state } } as object)}
    >
      <Card variant="outlined" style={cardLook(theme, isOpen ? 'current' : item.state)}>
        {isOpen ? (
          <CurrentBody item={item} number={number} quiet={allOpen} {...open} />
        ) : (
          <ClosedFace item={item} number={number} testId={testId} errorId={errorId} narrow={narrow} />
        )}
      </Card>
    </View>
  );
}

/**
 * The native `StepCardList`: the steps shown at once, each a card. An answered
 * one collapses into a button that reopens it, the current one draws its face,
 * the rest wait dashed. Every word a visitor reads is the caller's.
 */
export function StepCardList(props: StepCardListProps): React.JSX.Element {
  const { items, focusOnMount = false, allOpen = false, headingLevel = 2, 'aria-label': ariaLabel } = props;
  const theme = useUiTheme();
  const listTestId = resolveTestId(props) || STEP_CARD_LIST_TEST_ID;
  // Drawn before the first commit, a current step is the landing step; drawn after it, the step ARRIVED.
  const drawn = React.useRef(false);
  const landed = drawn.current;
  const uid = React.useId();
  const [width, setWidth] = React.useState<number | null>(null);
  React.useEffect(() => {
    drawn.current = true;
  }, []);
  const narrow = changeWordIsNarrow(width, theme.breakpoints.sm);
  return ownWords(
    <View
      role="list"
      aria-label={ariaLabel}
      testID={listTestId}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ gap: LIST_GAP }}
    >
      {items.map((item, index) => (
        <StepItem
          key={item.id}
          item={item}
          number={index + 1}
          testId={`${listTestId}-${item.id}`}
          errorId={`${uid}-${item.id}-error`}
          narrow={narrow}
          allOpen={allOpen}
          arrived={landed || focusOnMount}
          headingLevel={headingLevel}
        />
      ))}
    </View>
  );
}

(StepCardList as InlineLevel).inlineLevel = false;
