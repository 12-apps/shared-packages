/**
 * What a pull-to-refresh looks like (12-61): `@12-apps/ui`'s chip, given this
 * package's words.
 *
 * {@link PullToRefresh} draws the same chip by itself. This one is for a host
 * that follows the finger with its own code: on the web it writes
 * `--pwa-ptr-y`, `--pwa-ptr-opacity` and `--pwa-ptr-progress` on the node `ref`
 * gives, so a pull re-renders only when the PHASE changes. On a device the chip
 * is out or away, by its phase.
 */
import { PullRefreshIndicator } from "@12-apps/ui/utility/PullRefresh";
import type { ComponentPropsWithRef, JSX } from "react";

import type { PullToRefreshMessages } from "../messages";

/** The phases the indicator draws — the tracker's three, plus the reload. */
export type PullIndicatorPhase = "idle" | "pulling" | "armed" | "refreshing";

export interface PullIndicatorProps {
  /** The chip's node: an element on the web, a view on a device. */
  ref?: ComponentPropsWithRef<typeof PullRefreshIndicator>["ref"];
  phase: PullIndicatorPhase;
  messages: PullToRefreshMessages;
  /** Distance from the top of the viewport the chip descends from. */
  offsetTop: number | string;
  zIndex: number | string;
}

/** The announcement for a phase — see the note on {@link PullToRefreshMessages}. */
function statusFor(phase: PullIndicatorPhase, messages: PullToRefreshMessages): string {
  if (phase === "refreshing") return messages.refreshing;
  if (phase === "armed") return messages.armed;
  if (phase === "pulling") return messages.pulling;
  return "";
}

export function PullIndicator({
  ref,
  phase,
  messages,
  offsetTop,
  zIndex,
}: PullIndicatorProps): JSX.Element {
  return (
    <PullRefreshIndicator
      ref={ref}
      phase={phase}
      status={statusFor(phase, messages)}
      offsetTop={offsetTop}
      zIndex={zIndex}
      dataTestId="pull-to-refresh-indicator"
    />
  );
}
