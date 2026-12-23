/**
 * ONE pinned live entry: a mark, what is happening, its lane, and when it last
 * moved.
 *
 * Visually a WASH rather than a fill — a tinted card with a brand-tinted border
 * — for the reason the inbox's unread row uses the same treatment: this sits at
 * the top of a list of other people's news, and a saturated block there
 * out-shouts everything it is supposed to be introducing.
 *
 * ## The card is a DIV, and the button is inside it
 *
 * The obvious shape — one `<button>` wrapping the whole card — is not
 * available, because `Stepper` draws every stop as a real `<button>`
 * (`@12-apps/ui`'s `StepButton` is `styled(Button)`), and `clickable={false}`
 * only sets `pointer-events: none`. A button inside a button is invalid HTML:
 * the parser auto-closes the outer one at the first nested one, so any host
 * that server-renders the panel open hydrates against a tree the browser
 * rewrote, and every adopter's dev console carries a React error besides.
 *
 * `aria-hidden` and `inert` on the lane fix the tab stops and the accessible
 * name — they do NOT fix the nesting, and an earlier draft of this file claimed
 * they did. So the tap target is the TEXT block, and the lane and the timestamp
 * are its siblings: valid markup, and a target that still covers everything a
 * reader would aim at.
 */
import { useId, type JSX, type ReactNode } from 'react';

import { Stepper } from '@12-apps/ui/data-display/Stepper';
import { Box } from '@12-apps/ui/mui/Box';
import { alpha, type Theme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import { liveActivityLane, type LiveActivity } from '../live';
import type { NotificationMessages } from '../messages';

import type { LiveActivitiesConfig, LiveActivityMessages } from './live-config';
import { relativeTime } from './relative-time';

const cardSx = {
  // `relative`, so the button below can stretch a hit area over the whole card
  // — see `targetSx`.
  position: 'relative',
  border: '1px solid',
  borderColor: (t: Theme) => alpha(t.palette.primary.main, 0.35),
  bgcolor: ({ palette: { primary } }: Theme) => alpha(primary.declared?.main ?? primary.main, 0.06),
  borderRadius: 1.5,
  p: 1.25,
  mb: 1,
} as const;

/** The text block: the mark, the heading and the sentence under it. */
const targetSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  width: '100%',
  textAlign: 'left',
  font: 'inherit',
  color: 'inherit',
  border: 'none',
  background: 'none',
  p: 0,
} as const;

/**
 * The button, stretched over the WHOLE card.
 *
 * Taking the lane out of the link fixed the markup and left the card looking
 * like one target while only its top half was one — the lane is the most
 * visually distinctive part of it, and aiming at the obvious thing did nothing.
 *
 * A stretched pseudo-element is the remedy that keeps the structure: the
 * `<button>` stays a sibling of the lane in the tree, so nothing nests, and its
 * `::after` covers the card. All three declarations are load-bearing — a
 * pseudo-element with no `content` generates no box at all, and an absolutely
 * positioned box with auto offsets is 0×0.
 *
 * ## What actually lets a click on the LANE reach it
 *
 * Not paint order. `@12-apps/ui` gives each `StepItem` `position: relative`, and
 * this overlay is positioned too — so the two sit in the SAME painting layer
 * (positioned, `z-index: auto`), where tree order decides, and the lane comes
 * after the button. Every stop, and its label, therefore sits over this
 * overlay. `clickable={false}` does not save it either: the package puts
 * `pointer-events: none` on the step CIRCLE and not on the label beside it.
 *
 * It is `inert` on {@link ActivityLane} that does it: an inert subtree is
 * skipped by hit-testing, so a click on a stop falls through to the overlay
 * underneath. That makes the attribute load-bearing for the TARGET as well as
 * for the tab order it was added for — remove it and the lane silently swallows
 * clicks again, which is why the two are pinned by one test.
 */
const stretchedSx = {
  ...targetSx,
  cursor: 'pointer',
  '&::after': { content: '""', position: 'absolute', inset: 0 },
} as const;

/**
 * Make a four-stop lane fit the panel.
 *
 * The drawer is 400px on a desktop and the full viewport on a phone, so the
 * narrow case is ~320px of card minus its padding. `Stepper` renders its labels
 * at `body2` for every size but `sm` and reserves 24px of connector plus 8px of
 * margin on each side, which is more row than four short words have — measured
 * on a 320px viewport, the last stop hung off the edge and the DRAWER scrolled
 * sideways.
 *
 * Three overrides, each buying back a specific number of pixels: 11px labels, a
 * step column allowed to shrink below the package's 44px floor (so the row's
 * min-content width is the longest WORD rather than the longest phrase), and
 * thinner connectors. `overflow: hidden` is the backstop and not the mechanism
 * — a locale with longer words than any of this anticipates clips its own card
 * instead of making the panel scroll.
 */
const laneSx = {
  pt: 1.25,
  px: 0.5,
  overflow: 'hidden',
  '& .MuiTypography-root': { fontSize: 11, lineHeight: 1.25 },
  '& [data-testid^="stepper-step-content-"]': { minWidth: 0 },
  '& [data-testid^="stepper-connector-"]': { minWidth: 6, mx: 0.75 },
} as const;

/**
 * The lane, or nothing.
 *
 * `aria-hidden` AND `inert`, and each earns its place twice over. The stops are
 * real buttons, so leaving four focusable, named controls per entry in front of
 * an inbox would cost a keyboard user the list they opened the panel for —
 * that is what the pair was added for. `inert` then turns out to be what makes
 * the card's own hit area work as well, because an inert subtree is skipped by
 * hit-testing: see {@link stretchedSx}.
 *
 * Nothing is lost by hiding it — the stop the subject is at is already the
 * card's heading, and the row of dots restates it visually.
 */
function ActivityLane({ activity }: { activity: LiveActivity }): JSX.Element | null {
  const lane = liveActivityLane(activity);
  if (lane === null) return null;
  return (
    <Box sx={laneSx} aria-hidden inert>
      <Stepper
        steps={lane.steps.map((step) => ({ id: step.id, label: step.label }))}
        activeId={lane.activeStepId}
        completed={new Set(lane.completed)}
        orientation="horizontal"
        size="xs"
        clickable={false}
        data-testid={`live-activity-steps-${activity.id}`}
      />
    </Box>
  );
}

/** The card's props. Not part of the package's surface — see `./index`. */
interface LiveActivityCardProps {
  activity: LiveActivity;
  messages: NotificationMessages;
  live: LiveActivityMessages;
  renderIcon?: LiveActivitiesConfig['renderIcon'];
  /** The host's own body, drawn inside this card's shell — see `HostCardBody`. */
  renderCard?: LiveActivitiesConfig['renderCard'];
  /** The clock this render reads, so the "last moved" line can be ticked. */
  now: number;
  /**
   * Follow the card's link.
   *
   * Absent — as it is for a host with no router — renders the text as text. A
   * named, focusable control that does nothing is worse than no control.
   */
  onOpen?: (activity: LiveActivity) => void;
}

/**
 * The mark on the left, when the host draws one.
 *
 * PRESENTATIONAL ONLY. It is rendered inside the card's `<button>` and inside
 * an `aria-hidden` wrapper, so a host returning anything focusable — an
 * icon-button, a link — puts a button inside a button (invalid HTML, and the
 * defect this card was restructured to remove) and hides a focusable node from
 * the accessibility tree. An icon, an emoji, an `<svg>`: yes. A control: no.
 */
function ActivityIcon({ icon }: { icon: ReactNode }): JSX.Element | null {
  if (icon === undefined || icon === null) return null;
  return (
    <Box aria-hidden sx={{ display: 'flex', flex: '0 0 auto', color: 'primary.main' }}>
      {icon}
    </Box>
  );
}

/** The mark, the heading and the line under it. */
function ActivityTarget({
  activity,
  renderIcon,
  bodyId,
}: Pick<LiveActivityCardProps, 'activity' | 'renderIcon'> & {
  /** Ties the sentence to the button, so a label does not swallow it. */
  bodyId: string;
}): JSX.Element {
  return (
    <>
      <ActivityIcon icon={renderIcon?.(activity)} />
      {/* A COLUMN, not a bare block: `Text` sets no `display`, so two adjacent
          spans in an ordinary div run together on one line with not even a
          space between them — which is how the heading and the sentence under
          it ended up as one word in an earlier draft. `row.tsx` gets this right
          the same way. */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, minWidth: 0 }}>
        {/*
          The live region is THIS LINE and nothing else. The card also carries a
          relative timestamp that moves every minute for as long as the subject
          lasts, and announcing that is a polite interruption per minute for
          news the reader did not ask to be read. What is worth interrupting for
          is the subject MOVING, which is what the heading says.
        */}
        <Text
          variant="body"
          size="sm"
          weight="semibold"
          as="span"
          aria-live="polite"
          data-testid={`live-activity-title-${activity.id}`}
        >
          {activity.title}
        </Text>
        {activity.body === null ? null : (
          <Text id={bodyId} variant="caption" size="xs" color="secondary" as="span">
            {activity.body}
          </Text>
        )}
      </Box>
    </>
  );
}

/**
 * Visually hidden, still in the accessibility tree — so a host-drawn card keeps
 * the announcement of its title moving without drawing the title twice.
 */
const srOnlySx = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  p: 0,
  m: '-1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const;

/**
 * The SHELL around a host's own body (`LiveActivitiesConfig.renderCard`).
 *
 * Everything the default card guarantees that is not about how the body looks
 * stays here, so a host cannot opt out of it by drawing its own card:
 *
 * - the stretched `<button>` and its accessible name, when the card is
 *   followable. The host's node is its SIBLING, never its child — the same
 *   reason the lane is — and is `inert` (skipped by hit-testing, so a click on
 *   it reaches the overlay, and no tab stops) and `aria-hidden`; the button
 *   names it as its DESCRIPTION, so its text is still read with the link.
 * - the one polite live region, on the title, as the default card has it. The
 *   host draws its own heading, so this one is visually hidden.
 */
function HostCardShell({
  activity,
  live,
  body,
  onOpen,
}: {
  activity: LiveActivity;
  live: LiveActivityMessages;
  body: ReactNode;
  onOpen: ((activity: LiveActivity) => void) | undefined;
}): JSX.Element {
  const bodyId = useId();
  const followable = activity.link !== null && onOpen !== undefined;
  return (
    <Box data-testid={`live-activity-${activity.id}`} sx={cardSx}>
      <Box
        component="span"
        aria-live="polite"
        data-testid={`live-activity-title-${activity.id}`}
        sx={srOnlySx}
      >
        {activity.title}
      </Box>
      {followable ? (
        <>
          <Box
            component="button"
            type="button"
            onClick={() => onOpen(activity)}
            aria-label={live.openActivity(activity.title)}
            aria-describedby={bodyId}
            data-testid={`live-activity-open-${activity.id}`}
            sx={stretchedSx}
          />
          <Box
            id={bodyId}
            aria-hidden
            inert
            data-testid={`live-activity-body-${activity.id}`}
          >
            {body}
          </Box>
        </>
      ) : (
        <Box data-testid={`live-activity-body-${activity.id}`}>{body}</Box>
      )}
    </Box>
  );
}

export function LiveActivityCard({
  activity,
  messages,
  live,
  renderIcon,
  renderCard,
  now,
  onOpen,
}: LiveActivityCardProps): JSX.Element {
  const updated = live.updated(relativeTime(activity.updatedAt, messages, now));
  const custom = renderCard?.(activity, { now, updated });
  if (custom !== undefined && custom !== null) {
    return <HostCardShell activity={activity} live={live} body={custom} onOpen={onOpen} />;
  }
  return (
    <DefaultActivityCard
      activity={activity}
      live={live}
      updated={updated}
      {...(renderIcon ? { renderIcon } : {})}
      {...(onOpen ? { onOpen } : {})}
    />
  );
}

/** The package's own card: the mark, the heading, the lane and the timestamp. */
function DefaultActivityCard({
  activity,
  live,
  renderIcon,
  updated,
  onOpen,
}: Pick<LiveActivityCardProps, 'activity' | 'live' | 'renderIcon' | 'onOpen'> & {
  updated: string;
}): JSX.Element {
  const followable = activity.link !== null && onOpen !== undefined;
  const bodyId = useId();
  const target = (
    <ActivityTarget
      activity={activity}
      bodyId={bodyId}
      {...(renderIcon ? { renderIcon } : {})}
    />
  );
  return (
    <Box data-testid={`live-activity-${activity.id}`} sx={cardSx}>
      {followable ? (
        <Box
          component="button"
          type="button"
          onClick={() => onOpen(activity)}
          // `aria-label` REPLACES the contents, so the sentence under the
          // heading — the detail that makes the heading actionable — would be
          // announced to nobody. `aria-describedby` puts it back.
          aria-label={live.openActivity(activity.title)}
          {...(activity.body === null ? {} : { 'aria-describedby': bodyId })}
          data-testid={`live-activity-open-${activity.id}`}
          sx={stretchedSx}
        >
          {target}
        </Box>
      ) : (
        <Box sx={targetSx}>{target}</Box>
      )}
      <ActivityLane activity={activity} />
      <Text variant="caption" size="xs" color="secondary" as="span" italic>
        {updated}
      </Text>
    </Box>
  );
}
