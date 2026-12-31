import { Input } from '@12-apps/ui/form/Input';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';

import type { TenderSplitCopy } from './copy';
import type { TenderOption } from './tender-split.base';

/** The card's corner, in px, and the least it is tall: the web card's. */
const CARD_RADIUS = 6;
const CARD_MIN_HEIGHT = 74;
/** The card's inset, in theme spacing. */
const CARD_PADDING = 1.5;
/** Under this inner width the currency sign goes over the amount: two cards across a 320px phone. */
const NARROW_CARD = 120;
/** What the remove control is short of a fingertip on each side, in dp. */
const REMOVE_REACH = 8;

/** A tender nobody picked yet: one tap picks it. */
export function TenderChoice<T extends string>({
  tender,
  headingStacksBelow,
  price,
  testId,
  autoFocus,
  onPick,
}: {
  tender: TenderOption<T>;
  headingStacksBelow: number;
  /** The bill in this tender, formatted, or `null` for none. */
  price: string | null;
  testId: string;
  /** The card just removed comes back as a choice and keeps the focus. */
  autoFocus: boolean;
  onPick: () => void;
}) {
  const button = useRef<ComponentRef<typeof BoxButton>>(null);
  const focusOnMount = useRef(autoFocus);
  useEffect(() => {
    if (focusOnMount.current) button.current?.focus();
  }, []);
  return (
    <BoxButton
      ref={button}
      type="button"
      onClick={onPick}
      testID={testId}
      direction="column"
      align="stretch"
      justify="start"
      gap={0.75}
      p={CARD_PADDING}
      grow={1}
      minHeight={CARD_MIN_HEIGHT}
      minWidth={0}
      radius={CARD_RADIUS}
      bordered
      borderColor="divider"
    >
      <TenderHeading tender={tender} stacksBelow={headingStacksBelow} />
      {price === null ? null : (
        <Text variant="caption" fade={false} color="secondary" tabularNums testID={`${testId}-price`}>
          {price}
        </Text>
      )}
    </BoxButton>
  );
}

/**
 * A picked tender: its amount, typed or shared, and the one control that lets a
 * typed amount go. Its captions take the body ink, as on the web: `Text` holds
 * the muted one on the plain surfaces, and the card lays a wash over them.
 */
export function PickedTender<T extends string>({
  tender,
  headingStacksBelow,
  value,
  shared,
  currencySign,
  copy,
  testId,
  autoFocus,
  onType,
  onRemove,
}: {
  tender: TenderOption<T>;
  headingStacksBelow: number;
  value: string;
  shared: boolean;
  currencySign: string;
  copy: TenderSplitCopy;
  testId: string;
  /** The card just picked takes the focus, so its amount can be typed at once. */
  autoFocus: boolean;
  onType: (typed: string) => void;
  onRemove: () => void;
}) {
  return (
    <Box
      testID={testId}
      position="relative"
      direction="column"
      gap={1}
      p={CARD_PADDING}
      grow={1}
      minWidth={0}
      radius={CARD_RADIUS}
      bordered
      borderColor="primary"
      tint={{ color: 'primary', alpha: 0.08 }}
    >
      <TenderHeading tender={tender} stacksBelow={headingStacksBelow} besideRemove />
      <BoxButton
        type="button"
        position="absolute"
        top={4}
        right={4}
        p={0.625}
        radius="full"
        hitSlop={REMOVE_REACH}
        aria-label={copy.remove(tender.label)}
        onClick={onRemove}
        testID={`${testId}-remove`}
      >
        <Icon name="Close" size="sm" color="neutral" />
      </BoxButton>
      <Amount
        label={copy.amountLabel(tender.label)}
        value={value}
        hint={shared ? copy.sharedHint : null}
        currencySign={currencySign}
        testId={`${testId}-amount`}
        autoFocus={autoFocus}
        onType={onType}
      />
    </Box>
  );
}

/** A picked card's amount and the hint under it: a tap anywhere on them puts the cursor in the field. */
function Amount({
  label,
  value,
  hint,
  currencySign,
  testId,
  autoFocus,
  onType,
}: {
  label: string;
  value: string;
  /** What the card says of a shared amount, or `null` for a typed one. */
  hint: string | null;
  currencySign: string;
  testId: string;
  autoFocus: boolean;
  onType: (typed: string) => void;
}) {
  // The panel forgets the tap right after it. iOS reads `autoFocus` only when
  // the field reaches the window, so the card keeps what it was mounted with.
  const [focusOnMount] = useState(autoFocus);
  const field = useRef<ComponentRef<typeof Input>>(null);
  return (
    <AmountTarget field={field}>
      <AmountRow sign={currencySign}>
        <Input
          ref={field}
          value={value}
          onChangeText={onType}
          autoFocus={focusOnMount}
          selectTextOnFocus
          inputMode="decimal"
          variant="underline"
          align="end"
          weight="medium"
          tabularNums
          fullWidth
          aria-label={label}
          testID={testId}
        />
      </AmountRow>
      {hint === null ? null : (
        <Text variant="caption" fade={false} color="neutral">
          {hint}
        </Text>
      )}
    </AmountTarget>
  );
}

/**
 * The fingertip's worth around a 28px field: from the amount's top, which
 * clears the remove control's reach, down to the card's bottom edge. It takes
 * over the card's own bottom padding, so the card is no taller. To assistive
 * technology and the Tab key it is not there: the field is the control.
 *
 * In a browser a press beside the field would take the focus from it, and
 * getting it back selects all that is typed; `onMouseDown` keeps it there. A
 * device moves no focus on a press and has no such event.
 */
function AmountTarget({ field, children }: { field: RefObject<ComponentRef<typeof Input> | null>; children: ReactNode }) {
  const keepsFocus: object = {
    onMouseDown: (event: { target: unknown; preventDefault: () => void }) => {
      if (event.target !== field.current) event.preventDefault();
    },
  };
  return (
    <BoxButton
      type="button"
      role="presentation"
      accessible={false}
      focusable
      onClick={() => field.current?.focus()}
      {...keepsFocus}
      direction="column"
      align="stretch"
      gap={1}
      pb={CARD_PADDING}
      mb={-CARD_PADDING}
      grow={1}
      minWidth={0}
    >
      {children}
    </BoxButton>
  );
}

/** The sign beside the field rather than in it: on a narrow card it goes over, and the amount gets the whole width. */
function AmountRow({ sign, children }: { sign: string; children: ReactNode }) {
  return (
    <Box container="tender-amount" minWidth={0}>
      <Box direction="row" gap={0.5} minWidth={0} below={{ width: NARROW_CARD, container: 'tender-amount', direction: 'column' }}>
        <Box direction="column" justify="center" shrink={0}>
          <Text variant="caption" fade={false} color="neutral">
            {sign}
          </Text>
        </Box>
        <Box grow={1} shrink={1} minWidth={0}>
          {children}
        </Box>
      </Box>
    </Box>
  );
}

/**
 * The glyph and the name. Side by side on a card with room; on a narrow one
 * (a 320px phone halves to about 88px) the glyph goes on top, beside the
 * remove control, so the name gets the whole width.
 */
function TenderHeading<T extends string>({
  tender,
  stacksBelow,
  besideRemove = false,
}: {
  tender: TenderOption<T>;
  /** The card's inner width, in px, under which the glyph goes over the name. */
  stacksBelow: number;
  /** Leaves the room of the remove control at the end of the line. */
  besideRemove?: boolean;
}) {
  return (
    <Box container="tender-card" minWidth={0}>
      <Box direction="row" align="start" gap={1} minWidth={0} below={{ width: stacksBelow, container: 'tender-card', direction: 'column' }}>
        {tender.icon === null ? null : <Box aria-hidden>{tender.icon}</Box>}
        <Box shrink={1} minWidth={0}>
          <Text weight="medium">{tender.label}</Text>
        </Box>
        {besideRemove ? <Box width={16} shrink={0} below={{ width: stacksBelow, container: 'tender-card', hidden: true }} /> : null}
      </Box>
    </Box>
  );
}
