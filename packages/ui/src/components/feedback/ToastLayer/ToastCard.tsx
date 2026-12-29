/**
 * One toast as drawn: an icon for its severity, a bold lead, the sentence, its
 * buttons and a close — on the inverse surface, at the top of the screen.
 *
 * Wraps rather than squeezes: the sentence takes the row and the buttons drop
 * under it when the card is too narrow for both, so a long server message never
 * pushes a button out of reach and no word is stood up one per line.
 */
import Box from '@mui/material/Box/index.js';
import { keyframes, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { ToastGlyph, type ToastGlyphName } from './toast-glyphs';
import { InverseTheme, toastSurfaceSx } from './toast-inverse';
import { signalMark } from './toast-inverse.core';
import {
  TOAST_BUTTON_MIN,
  TOAST_BUTTON_ROOM,
  TOAST_CARD_REST,
  TOAST_LAYER_EDGE_GAP,
  TOAST_SENTENCE_BASIS,
  TOAST_SENTENCE_FLOOR,
  TOAST_SENTENCE_SIDE,
  TOAST_SPINNER,
  TOAST_SURFACE,
} from './ToastLayer.metrics';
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
import { flexAlign } from '../../layout/Box/box-align';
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
  alignSelf,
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
        alignSelf: alignSelf && flexAlign(alignSelf),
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
 * How tall the sentence can be before it scrolls: what the screen has left once
 * the safe areas, a bar under the layer, the card's own spaces and each button
 * on a line of its own are taken out. The buttons stay on the screen without
 * anything being measured.
 */
const sentenceRoom = (theme: Theme, screen: string, buttons: number): string =>
  `max(${rem(theme, TOAST_SENTENCE_FLOOR)}, calc(${screen} - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - var(--toast-offset, 0px) - ${rem(theme, 2 * TOAST_LAYER_EDGE_GAP + TOAST_CARD_REST + buttons * TOAST_BUTTON_ROOM)}))`;

/** The sentence's own scroller, in a card with that many buttons. */
const sentenceSx = (buttons: number) => ({
  minWidth: 0,
  // Room for a letter that leans out of its line (a "j"), which a scroller would cut; the margin keeps the text in place.
  px: TOAST_SENTENCE_SIDE,
  mx: -TOAST_SENTENCE_SIDE,
  overflowWrap: 'anywhere',
  overflowY: 'auto',
  maxHeight: (t: Theme) => sentenceRoom(t, '100vh', buttons),
  '@supports (height: 1dvh)': { maxHeight: (t: Theme) => sentenceRoom(t, '100dvh', buttons) },
  '&:focus-visible': { outline: (t: Theme) => `${rem(t, TOAST_SURFACE.focusRing.width)} solid` },
});

/** Whether `ref`'s box is too short for the text in it. */
function useScrolls(ref: React.RefObject<HTMLDivElement | null>): boolean {
  const [scrolls, setScrolls] = React.useState(false);
  React.useEffect(() => {
    const box = ref.current;
    if (!box || !('ResizeObserver' in globalThis)) return undefined;
    const observer = new ResizeObserver(() => setScrolls(box.scrollHeight > box.clientHeight));
    [box, ...box.children].forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, [ref]);
  return scrolls;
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
  const words = React.useRef<HTMLDivElement>(null);
  const scrolls = useScrolls(words);
  const buttons = actions.length + Number(dismissible);
  return (
    <ToastSurface testId={testId} sx={{ px: 1.5, py: 1 }}>
      <Box
        data-severity={severity}
        sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, rowGap: 0.5 }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: (t) => `1 1 ${rem(t, TOAST_SENTENCE_BASIS)}`, minWidth: 0, py: 0.5 }}>
          <SeverityMark severity={severity} />
          {/* A scroller has to be a stop of the keyboard with a name; a sentence that fits is neither. */}
          <Box
            ref={words}
            {...(scrolls && { role: 'group', 'aria-labelledby': textId, tabIndex: 0 })}
            sx={sentenceSx(buttons)}
          >
            <Text id={textId} variant="body" size="sm" as="p" data-testid={`${testId}-message`}>
              {title !== undefined && (
                <Text variant="body" size="sm" as="span" weight="bold">{`${title} · `}</Text>
              )}
              {message}
            </Text>
          </Box>
        </Box>
        {buttons > 0 && (
          // Gives way and wraps, a label too, when alone on its line: at a large text size the buttons are wider than the card.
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
