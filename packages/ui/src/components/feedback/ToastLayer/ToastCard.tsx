/**
 * One toast as drawn: an icon for its severity, a bold lead, the sentence, its
 * buttons and a close — on the inverse surface, at the top of the screen.
 *
 * Wraps rather than squeezes: the sentence takes the row and the buttons drop
 * under it when the card is too narrow for both, so a long server message never
 * pushes a button out of reach and no word is stood up one per line. On a
 * screen too short for the card the sentence scrolls and the buttons stay.
 */
import Box from '@mui/material/Box/index.js';
import { keyframes, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { ToastGlyph, type ToastGlyphName } from './toast-glyphs';
import { InverseTheme, toastSurfaceSx } from './toast-inverse';
import { signalMark } from './toast-inverse.core';
import { cardRoom, useCardFloor, type CardRoom } from './toast-room.core';
import { TOAST_BUTTON_MIN, TOAST_SENTENCE_BASIS, TOAST_SPINNER, TOAST_SURFACE } from './ToastLayer.metrics';
import type {
  ToastCardAction,
  ToastCardProps,
  ToastCardSeverity,
  ToastCardSignal,
  ToastNoteProps,
  ToastSurfaceProps,
} from './ToastLayer.types';
import { rem, remPx, sxRem } from '../../../tokens/relative';
import { Button } from '../../form/Button/Button';
import { useMeasure } from '../../layout/WidthQuery/useMeasure';
import { Text } from '../../typography/Text/Text';

const ICONS: Partial<Record<ToastCardSeverity, ToastGlyphName>> = {
  success: 'CheckCircle',
  info: 'Info',
  warning: 'WarningAmber',
  error: 'ErrorOutline',
};

/**
 * A signal's colour that reads on the card. `theme` is the card's own (inverse)
 * theme, so its mode and its paper ARE the card's ground.
 */
export function signalOnInverse(theme: Theme, severity: ToastCardSignal): string {
  return signalMark(theme.palette[severity], theme.palette);
}

const spin = keyframes({ to: { transform: 'rotate(360deg)' } });

function SeverityMark({ severity }: { severity: ToastCardSeverity }): React.JSX.Element | null {
  const theme = useTheme();
  if (severity === 'loading') {
    return (
      <Box
        aria-hidden="true"
        data-testid="toast-spinner"
        sx={{
          width: sxRem(TOAST_SPINNER.size),
          height: sxRem(TOAST_SPINNER.size),
          flexShrink: 0,
          borderRadius: '50%',
          border: (t) => `${rem(t, TOAST_SPINNER.stroke)} solid`,
          borderColor: 'currentColor',
          borderTopColor: 'transparent',
          animation: `${spin} 0.8s linear infinite`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }}
      />
    );
  }
  const name = ICONS[severity];
  if (name === undefined || severity === 'neutral') return null;
  return (
    <Box aria-hidden="true" sx={{ display: 'flex', flexShrink: 0 }}>
      <ToastGlyph name={name} color={signalOnInverse(theme, severity)} />
    </Box>
  );
}

const enter = (theme: Theme) =>
  keyframes({
    from: { opacity: 0, transform: `translateY(${rem(theme, TOAST_SURFACE.enterFromY)})` },
    to: { opacity: 1, transform: 'none' },
  });

/**
 * The inverse frame alone, for a host that draws its own body inside it (a
 * receipt with its own buttons, a notice with a scroller). Same ground, ink,
 * corner and shadow as the packaged card; the subtree reads the inverse palette.
 */
export function ToastSurface({
  children,
  testId,
  sx,
}: ToastSurfaceProps): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box
      data-testid={testId}
      // An overlay: it covers the page by design and takes no room in it.
      data-ui-overlay=""
      sx={{
        ...toastSurfaceSx(theme),
        animation: `${enter(theme)} ${TOAST_SURFACE.enterMs}ms ease-out`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        ...sx,
      }}
    >
      <InverseTheme>{children}</InverseTheme>
    </Box>
  );
}

/** The quiet line under a queue, on the same surface. */
export function ToastNote({ children, testId }: ToastNoteProps): React.JSX.Element {
  return (
    <ToastSurface testId={testId} sx={{ alignSelf: 'center', px: 1.5, py: 0.25 }}>
      <Text variant="caption" as="p">
        {children}
      </Text>
    </ToastSurface>
  );
}

/** The buttons under the sentence, beside it, or, unmeasured, wherever the row wraps them. */
const rowSx = (stacked: CardRoom['stacked']) =>
  ({
    flexDirection: stacked === true ? 'column' : 'row',
    flexWrap: stacked === null ? 'wrap' : 'nowrap',
    alignItems: stacked === true ? 'stretch' : 'center',
  }) as const;

/** The words, once they are taller than their room: a scroller a keyboard and a screen reader can reach. */
const scroller = (labelledBy: string) =>
  ({
    role: 'group',
    'aria-labelledby': labelledBy,
    tabIndex: 0,
    sx: {
      minWidth: 0,
      overflowWrap: 'anywhere',
      alignSelf: 'stretch',
      overflowY: 'auto',
      '&:focus-visible': { outline: (t: Theme) => `${rem(t, TOAST_SURFACE.focusRing.width)} solid` },
    },
  }) as const;

export function ToastCard<A extends ToastCardAction>({
  message,
  severity,
  title,
  actions,
  dismissible,
  dismissLabel,
  testId = 'toast',
  onAction,
  onClose,
}: ToastCardProps<A>): React.JSX.Element {
  const theme = useTheme();
  const textId = React.useId();
  const row = useMeasure();
  const sentence = useMeasure();
  const text = useMeasure<HTMLElement>();
  const buttons = useMeasure();
  const hasButtons = actions.length > 0 || dismissible;
  const { stacked, scrolls, floor } = cardRoom(
    { row, sentence, text, buttons: hasButtons ? buttons : null },
    { spacing: (units) => parseFloat(theme.spacing(units)), design: (px) => remPx(theme, px) },
  );
  useCardFloor(floor);
  return (
    <ToastSurface testId={testId} sx={{ px: 1.5, py: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Box
        ref={row.ref}
        data-severity={severity}
        sx={{ display: 'flex', columnGap: 1.5, rowGap: 0.5, minHeight: 0, ...rowSx(stacked) }}
      >
        <Box
          ref={sentence.ref}
          sx={{
            display: 'flex',
            alignItems: 'center',
            alignSelf: 'stretch',
            gap: 1.25,
            flex: stacked === true ? '0 1 auto' : (t) => `1 1 ${rem(t, TOAST_SENTENCE_BASIS)}`,
            minWidth: 0,
            minHeight: 0,
            py: 0.5,
          }}
        >
          <SeverityMark severity={severity} />
          <Box {...(scrolls ? scroller(textId) : { sx: { minWidth: 0, overflowWrap: 'anywhere' } })}>
            <Text ref={text.ref} id={textId} variant="body" size="sm" as="p" data-testid={`${testId}-message`}>
              {title !== undefined && (
                <Text variant="body" size="sm" as="span" weight="bold">{`${title} · `}</Text>
              )}
              {message}
            </Text>
          </Box>
        </Box>
        {hasButtons && (
          // Wraps, a label too, when alone on its line: at a large text size the buttons are wider than the card. Never shrinks: the sentence does.
          <Box ref={buttons.ref} sx={{ display: 'flex', flexShrink: 0, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5, ml: 'auto', maxWidth: '100%' }}>
            {actions.map((action) => (
              <Button
                key={action.label}
                variant="ghost"
                color="neutral"
                size="sm"
                disabled={action.disabled}
                onClick={() => onAction(action)}
                dataTestId={action.testId ?? `${testId}-action`}
                sx={{ fontWeight: 'bold', minHeight: TOAST_BUTTON_MIN }}
              >
                {action.label}
              </Button>
            ))}
            {dismissible && (
              <Button
                variant="ghost"
                color="neutral"
                size="sm"
                aria-label={dismissLabel}
                onClick={onClose}
                dataTestId={`${testId}-close`}
                sx={{ minWidth: TOAST_BUTTON_MIN, minHeight: TOAST_BUTTON_MIN, px: 1 }}
              >
                <ToastGlyph name="Close" />
              </Button>
            )}
          </Box>
        )}
      </Box>
    </ToastSurface>
  );
}
