/**
 * The button, folded: a half disc on the screen's edge — halfway down the
 * right edge until the reader drags it somewhere else.
 *
 *                      ◖3  ← the tab: the count, in the colour of the worst
 *                            of them; a quiet bare half disc when nothing waits
 *
 * It pulses as the open button would — the same halos, at the same pace, for
 * the thing it would show first — and stays still when that one is still.
 *
 * A host opts in by giving `AttentionHost` the words below (`collapsed`). Then
 * the tab is ALWAYS there, even with nothing waiting, and a tap opens the
 * ordinary button — dock, "+N", drag and all — with a small round "−" over or
 * under it (away from the nearer edge of the screen) that folds it back. With
 * nothing waiting, the tap says so instead. It folds back by itself once the
 * last item leaves, and wherever the reader dragged the OPEN button, it folds
 * back to the tab's own spot.
 *
 * The tab moves only when the tab itself is dragged: it snaps to the nearer
 * side, flush with it, at the height it was let go, and the device remembers
 * the spot (`./preferences.ts`). The button then opens there.
 *
 * Sound, vibration and push do not care whether it is folded: the host keeps
 * listening either way (`./alerts`).
 */
import type { JSX, ReactNode } from 'react';

import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';

import type { AttentionSeverity } from '../core';

export { EMPTY_NOTE_MS } from './use-collapse';

/** The words of the folded mode — the host's, like every other sentence. */
export interface AttentionCollapsedMessages {
  /** The tab read aloud: "3 waiting, the worst late — open", or that nothing waits. */
  readonly tab: (count: number, worst: AttentionSeverity | null) => string;
  /** The round "−" read aloud: "Fold the button". */
  readonly collapse: string;
  /** What an open button with nothing waiting says: "Nothing to see". */
  readonly empty: string;
}

/** The bar of the "−": nine tenths of its 12px box, its ends round. */
const MINUS = { name: 'Minus', paths: ['M4.5 12H19.5'], strokeWidth: 3 } as const;

/** The edge of what is white in every theme: the day's body ink, as their words are, at a share of its strength. */
const WHITE_EDGE = { bordered: true, borderColor: 'text', borderStep: 'onWhite' } as const;

export interface AttentionCollapseButtonProps {
  readonly label: string;
  readonly onCollapse: () => void;
}

/**
 * The small round "−" beside the open button that folds it back into the tab.
 *
 * It is one opaque disc of the 40px touch floor: the box a thumb hits and the disc the eye sees are the same, so
 * no transparent hit area lies over the page (ADR 0121: an overlay takes no room, and it covers only with its
 * opaque parts).
 */
export function AttentionCollapseButton({ label, onCollapse }: AttentionCollapseButtonProps): JSX.Element {
  return (
    <BoxButton
      type="button"
      aria-label={label}
      dataTestId="attention-collapse"
      // An opaque overlay (ADR 0121): the white disc is all it draws and all it takes a tap with.
      data-ui-overlay=""
      // A tap, never the start of a drag of the dock it sits in.
      onPointerDown={(event: { stopPropagation: () => void }) => event.stopPropagation()}
      onClick={onCollapse}
      width="px(40)"
      height="px(40)"
      shrink={0}
      p={0}
      align="center"
      justify="center"
      radius="50%"
      bg="white"
      {...WHITE_EDGE}
      borderAlpha={0.3}
      borderWidth={1.5}
      shadow="md-tight"
      cursor="pointer"
      focusRing={{ width: 2, color: 'primary', offset: 2 }}
    >
      <GlyphIcon glyph={MINUS} size="px(12)" ink="onWhite" />
    </BoxButton>
  );
}

/** What the open button says with nothing waiting. */
export function AttentionEmptyNote({ text }: { readonly text: string }): JSX.Element {
  return (
    <Box
      role="status"
      dataTestId="attention-empty"
      // An opaque overlay (ADR 0121), like the "−" beside it.
      data-ui-overlay=""
      px={2}
      py={1.25}
      radius="3x"
      bg="white"
      {...WHITE_EDGE}
      borderAlpha={0.12}
      shadow="md-tight"
      text={{ size: 'px(14)' }}
    >
      <Text ink="onWhite" weight="semibold" lineHeight={1.5} noWrap>
        {text}
      </Text>
    </Box>
  );
}

interface AttentionCollapseSpotProps {
  readonly label: string;
  /** Under the button (it rests in the screen's top half) or over it. */
  readonly below: boolean;
  /** Left out while something else hangs off the same side. */
  readonly hidden: boolean;
  readonly onCollapse: () => void;
  /** The button the "−" is set against. */
  readonly children: ReactNode;
}

/**
 * The open button with its "−" over or under it — never beside it — centred on
 * the button and away from the nearer edge of the screen, so it stays on it.
 */
export function AttentionCollapseSpot({ label, below, hidden, onCollapse, children }: AttentionCollapseSpotProps): JSX.Element {
  return (
    <Box position="relative" direction="row">
      {children}
      {!hidden && (
        // Clear of the button, never over it, so no tap meant for the button lands on the "−".
        <Box
          hang={{ side: below ? 'below' : 'above', gap: 6 }}
          dataTestId="attention-collapse-spot"
          data-place={below ? 'below' : 'above'}
        >
          <AttentionCollapseButton label={label} onCollapse={onCollapse} />
        </Box>
      )}
    </Box>
  );
}

/** The open button with nothing waiting: the "−" beside "nothing to see". */
export function AttentionFoldedEmpty({
  words,
  onCollapse,
}: {
  readonly words: AttentionCollapsedMessages;
  readonly onCollapse: () => void;
}): JSX.Element {
  return (
    <>
      <AttentionCollapseButton label={words.collapse} onCollapse={onCollapse} />
      <AttentionEmptyNote text={words.empty} />
    </>
  );
}
