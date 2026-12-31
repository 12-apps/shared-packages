'use client';

import { Box, ButtonBase, IconButton, InputBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { FocusEvent, MouseEvent } from 'react';

import { CloseIcon } from '../components/checkout/icons';
import type { TenderSplitCopy } from './copy';
import type { TenderOption } from './tender-split.base';

export type { TenderOption };

const CARD_RADIUS = 1.5;
/** The card's inset, in theme spacing. */
const CARD_PADDING = 1.5;

/**
 * The fingertip's worth around a 29px field: from the amount's top, clear of
 * the remove button, down to the card's bottom edge. It takes over the card's
 * own bottom padding, so the card is no taller. A `label`, so the browser
 * itself puts the cursor in the field; the field keeps its own name.
 */
const AMOUNT_TARGET_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  flexGrow: 1,
  minWidth: 0,
  pb: CARD_PADDING,
  mb: -CARD_PADDING,
  cursor: 'text',
  // A second tap would select the hint, and the browser then keeps the tap from the field.
  userSelect: 'none',
} as const;

/**
 * A press beside the field leaves the focus where it is: a field that already
 * has the cursor keeps it and what is typed, where losing the focus and
 * getting it back selects it all. A press on the field itself is the browser's.
 */
function keepFocus(event: MouseEvent<HTMLElement>): void {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
}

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
  /** The bill in this tender, formatted — "R$ 75,20" — or `null` for none. */
  price: string | null;
  testId: string;
  /** The card just removed comes back as a choice and keeps the focus. */
  autoFocus: boolean;
  onPick: () => void;
}) {
  return (
    <ButtonBase
      onClick={onPick}
      autoFocus={autoFocus}
      data-testid={testId}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        gap: 0.75,
        p: CARD_PADDING,
        minHeight: 74,
        container: 'tender-card / inline-size',
        textAlign: 'left',
        borderRadius: CARD_RADIUS,
        border: 1.5,
        borderColor: 'divider',
        color: 'text.primary',
        transition: 'border-color .12s, background-color .12s',
        '&:hover': { borderColor: 'primary.main' },
        '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
      }}
    >
      <TenderHeading tender={tender} stacksBelow={headingStacksBelow} />
      {price === null ? null : (
        <Typography variant="caption" color="text.secondary" data-testid={`${testId}-price`} sx={{ fontWeight: 400, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {price}
        </Typography>
      )}
    </ButtonBase>
  );
}

/**
 * A picked tender: its amount, typed or shared, and the one control that
 * lets a typed amount go. Its captions take the body ink: over the card's wash
 * of the primary, a quiet one that the plain page holds can read under 4.5:1.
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
      data-testid={testId}
      sx={(theme) => ({
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        p: CARD_PADDING,
        minWidth: 0,
        container: 'tender-card / inline-size',
        borderRadius: CARD_RADIUS,
        border: 1.5,
        borderColor: 'primary.main',
        bgcolor: alpha(theme.palette.primary.main, 0.08),
      })}
    >
      <TenderHeading tender={tender} stacksBelow={headingStacksBelow} />
      <IconButton
        size="small"
        aria-label={copy.remove(tender.label)}
        onClick={onRemove}
        data-testid={`${testId}-remove`}
        sx={{ position: 'absolute', top: (t) => t.spacing(0.5), right: (t) => t.spacing(0.5), color: 'text.secondary' }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>
      <Box component="label" onMouseDown={keepFocus} sx={AMOUNT_TARGET_SX}>
        <AmountField
          label={copy.amountLabel(tender.label)}
          value={value}
          currencySign={currencySign}
          autoFocus={autoFocus}
          testId={`${testId}-amount`}
          onType={onType}
        />
        {/* Under the field rather than beside it, where a narrow card had no room
            for it and the amount both. */}
        {shared ? (
          <Typography variant="caption" color="text.primary" sx={{ mt: -0.5 }}>
            {copy.sharedHint}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}

/** A picked card's amount: the currency sign in front, never squeezed. */
function AmountField({
  label,
  value,
  currencySign,
  autoFocus,
  testId,
  onType,
}: {
  label: string;
  value: string;
  currencySign: string;
  autoFocus: boolean;
  testId: string;
  onType: (typed: string) => void;
}) {
  return (
    <InputBase
      value={value}
      onChange={(event) => onType(event.target.value)}
      onFocus={(event: FocusEvent<HTMLInputElement>) => event.target.select()}
      autoFocus={autoFocus}
      inputProps={{
        inputMode: 'decimal',
        'aria-label': label,
        'data-testid': testId,
      }}
      startAdornment={
        // Never shrunk: squeezed by the amount beside it, the sign read "R."
        <Typography variant="caption" color="text.primary" sx={{ mr: 0.5, flexShrink: 0 }}>
          {currencySign}
        </Typography>
      }
      sx={{
        borderBottom: 1.5,
        borderColor: 'divider',
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        '&.Mui-focused': { borderColor: 'primary.main' },
        '& input': { textAlign: 'right', py: 0.375, minWidth: 0 },
      }}
    />
  );
}

/**
 * The glyph and the name. Side by side on a card with room; on a narrow one
 * (a 320px phone halves to ~88px) the glyph goes on top, beside the remove
 * control, so the name gets the whole width and breaks only between words.
 */
function TenderHeading<T extends string>({
  tender,
  stacksBelow,
}: {
  tender: TenderOption<T>;
  /** The card's inner width, in px, from which the glyph sits beside the name. */
  stacksBelow: number;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 0.75,
        minWidth: 0,
        [`@container tender-card (min-width: ${stacksBelow}px)`]: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 1,
          pr: 3,
        },
      }}
    >
      {tender.icon === null ? null : (
        <Box component="span" aria-hidden sx={{ display: 'flex', color: 'primary.main' }}>
          {tender.icon}
        </Box>
      )}
      <Typography component="span" sx={{ fontWeight: 500, overflowWrap: 'break-word' }}>
        {tender.label}
      </Typography>
    </Box>
  );
}
