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
import { CardFloorContext, cardRoom, useBeforePaint, type CardBoxes, type CardRoom } from './toast-room.core';
import { TOAST_BUTTON_MIN, TOAST_SENTENCE_BASIS, TOAST_SPINNER, TOAST_SURFACE } from './ToastLayer.metrics';
import type {
  ToastCardAction,
  ToastCardProps,
  ToastCardSeverity,
  ToastCardSignal,
  ToastNoteProps,
  ToastSurfaceProps,
} from './ToastLayer.types';
import { rem, sxRem } from '../../../tokens/relative';
import { Button } from '../../form/Button/Button';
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

/**
 * How the card shares its room, read from its own boxes before each paint that
 * could change it, and told to the frame around it. One observer for the four
 * of them, not a `useMeasure` each: this is on every page that can toast.
 */
function useCardRoom(hasButtons: boolean): [React.RefObject<HTMLDivElement | null>, Omit<CardRoom, 'floor'>] {
  const theme = useTheme();
  const hold = React.useContext(CardFloorContext);
  const ref = React.useRef<HTMLDivElement>(null);
  const [room, setRoom] = React.useState<Omit<CardRoom, 'floor'>>({ stacked: null, scrolls: false });
  useBeforePaint(() => {
    const row = ref.current as HTMLDivElement;
    const parts = [row, row.firstElementChild, row.querySelector('p'), row.children[1]].filter((part) => part != null);
    const read = (): void => {
      const [box, sentence, text, buttons = null] = parts.map((part) => part.getBoundingClientRect());
      // A design px follows the theme's density and the root's text size.
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const next = cardRoom(
        { row: box, sentence, text, buttons } as CardBoxes,
        { space: parseFloat(theme.spacing(1)), px: parseFloat(rem(theme, 1)) * root },
      );
      setRoom(next);
      hold?.(next.floor);
    };
    read();
    const observer = 'ResizeObserver' in globalThis ? new ResizeObserver(read) : null;
    parts.forEach((part) => observer?.observe(part));
    return () => {
      observer?.disconnect();
      hold?.(0);
    };
  }, [hold, theme, hasButtons]);
  return [ref, room];
}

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
  const textId = React.useId();
  const hasButtons = actions.length > 0 || dismissible;
  const [row, { stacked, scrolls }] = useCardRoom(hasButtons);
  return (
    <ToastSurface testId={testId} sx={{ px: 1.5, py: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Box
        ref={row}
        data-severity={severity}
        sx={{
          display: 'flex',
          // Unmeasured, the buttons stand wherever the row wraps them.
          flexWrap: stacked === null ? 'wrap' : 'nowrap',
          flexDirection: stacked ? 'column' : 'row',
          alignItems: 'center',
          columnGap: 1.5,
          rowGap: 0.5,
          minHeight: 0,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            alignSelf: 'stretch',
            gap: 1.25,
            flex: stacked ? '0 1 auto' : (t) => `1 1 ${rem(t, TOAST_SENTENCE_BASIS)}`,
            minWidth: 0,
            minHeight: 0,
            py: 0.5,
          }}
        >
          <SeverityMark severity={severity} />
          {/* Taller than its room, it is a scroller a keyboard and a screen reader can reach. */}
          <Box
            {...(scrolls && { role: 'group', 'aria-labelledby': textId, tabIndex: 0 })}
            sx={{
              minWidth: 0,
              overflowWrap: 'anywhere',
              ...(scrolls && {
                alignSelf: 'stretch',
                overflowY: 'auto',
                '&:focus-visible': { outline: (t: Theme) => `${rem(t, TOAST_SURFACE.focusRing.width)} solid` },
              }),
            }}
          >
            <Text id={textId} variant="body" size="sm" as="p" data-testid={`${testId}-message`}>
              {title !== undefined && (
                <Text variant="body" size="sm" as="span" weight="bold">{`${title} · `}</Text>
              )}
              {message}
            </Text>
          </Box>
        </Box>
        {hasButtons && (
          // Wraps, a label too, when alone on its line: at a large text size the buttons are wider than the card.
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5, ml: 'auto', maxWidth: '100%' }}>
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
