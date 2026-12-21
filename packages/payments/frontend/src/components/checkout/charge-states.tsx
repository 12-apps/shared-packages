/**
 * What a card or wallet charge shows once it is out of the buyer's hands: the
 * wait for its confirmation, and a refusal (FUT-58, FUT-563, FUT-1144).
 *
 * Shared by every screen that charges — the one list's runners and wallet
 * block, and the factory's card entry — so a refusal reads the same wherever
 * the buyer met it.
 */
import { Box } from "@mui/material";
import { useContext, useEffect, useRef, type JSX } from "react";

import type { CardSubmit } from "./card-submit";
import { useCheckoutCopy } from "./copy-context";
import { BarLetGoContext } from "./list/bar-fit";
import { browserSettleDeps, fitsAboveBar, insideRowJustOpened, keepClearOfBar, placeAgainstBar, scrollClearOfBar } from "./list/reveal-row";
import { StalledWait } from "./stalled-wait";
import { useCheckoutComponents } from "./ui";

/**
 * Post-submit confirmation state: timeout > error > spinner.
 *
 * The elapsed wall-clock wait leads (the order stays AWAITING server-side and is
 * recoverable by webhook/reconcile/backfill, which is what its copy says), then
 * a poll that cannot reach us — a warning saying we are STILL TRYING, where
 * FUT-1144 found a danger Alert over a wait that had actually given up — then
 * the ordinary bounded spinner.
 *
 * That order inverted with the meaning of the two flags. An error used to BE the
 * ending; now the clock is, and a wait that failed its way to the clock carries
 * both. "We keep trying" over a wait nothing is scheduled for is the lie.
 */
export function SubmittedState({
  card,
}: {
  card: Pick<CardSubmit, "pollTimedOut" | "pollError" | "pollCheckAgain">;
}): JSX.Element {
  const { LoadingState } = useCheckoutComponents();
  const copy = useCheckoutCopy().screens.settling;
  if (card.pollTimedOut) {
    return (
      <StalledWait
        title={copy.takingLonger}
        description={copy.takingLongerHelp}
        onCheckAgain={card.pollCheckAgain}
        testId="card-poll-timeout"
        actionTestId="card-check-again"
      />
    );
  }
  if (card.pollError) {
    return (
      <StalledWait
        title={copy.connectionLost}
        description={card.pollError}
        onCheckAgain={card.pollCheckAgain}
        testId="card-poll-error"
        actionTestId="card-check-again"
      />
    );
  }
  return (
    <LoadingState
      variant="spinner"
      size="md"
      message={copy.processing}
      dataTestId="card-processing"
    />
  );
}

/**
 * What a submit came back with.
 *
 * An UNRESOLVED charge gets its own presentation (FUT-563): some provider may
 * be holding the buyer's money, so wording it as a failure — and heading it
 * "Não foi possível pagar" above a body that says "não pague de novo" — pushes
 * the buyer toward exactly the second payment it forbids.
 */
export function ChargeFailure({
  message,
  unresolved,
}: {
  message: string;
  unresolved: boolean;
}): JSX.Element {
  const { Alert } = useCheckoutComponents();
  const copy = useCheckoutCopy().screens.settling;
  const at = useBroughtIntoView(message);
  return (
    <Box ref={at} tabIndex={-1} data-testid="charge-failure" sx={{ "&:focus": { outline: "none" } }}>
      {unresolved ? (
        <Alert variant="warning" title={copy.confirming} description={message} showIcon data-testid="card-unresolved" />
      ) : (
        <Alert variant="danger" title={copy.cannotPay} description={message} showIcon data-testid="card-error" />
      )}
    </Box>
  );
}

/**
 * Scroll the refusal clear of the pinned bar smoothly, again on each size the
 * bar takes, and once the scroll has ended check it against the bar as it is
 * then, correcting at once what the smooth scroll left under it (FUT-7610 R4:
 * the bar takes its height back in the frame the refusal is drawn, and the
 * smooth scroll stopped 98 px short at 320x568). The settle is the opened
 * row's ({@link keepClearOfBar}). Not for a refusal drawn again inside the
 * row the buyer has just chosen ({@link insideRowJustOpened}). Returns the stop.
 */
function keepNoticeClear(node: HTMLElement): (() => void) | undefined {
  // Moved into the row the buyer just chose (Pix after the refusal): that row's
  // reveal owns the scroll, and keeps the chosen row's label on screen (R5).
  if (insideRowJustOpened(node)) return undefined;
  const reveal = (): void => {
    const now = placeAgainstBar(node);
    if (now && now.clearance > 0) scrollClearOfBar(node, now, "smooth");
  };
  const view = node.ownerDocument.defaultView;
  if (!view) {
    reveal();
    return undefined;
  }
  return keepClearOfBar(node, reveal, browserSettleDeps(view));
}

/**
 * Bring a charge's ending into view and give it the focus, once per message
 * (FUT-4401). It renders under the card's fields, which at 360 px is below the
 * fold and behind the sticky pay bar: said there and left there, the buyer saw
 * nothing happen. It is kept clear of the bar as MEASURED now (FUT-7610): the
 * CPF block in the bar (FUT-7528) makes it ~390 px tall at 320x568, and the
 * fixed 96 px margin this had left the notice under it. A notice taller than
 * the room above the pinned bar asks the list's bar to let go
 * ({@link BarLetGoContext}) and is centred once the bar is in the page flow,
 * so it is read whole; with no bar over it (a computer's column, a bar whose
 * top is below the screen, a screen with no bar) it is centred as before. A bar
 * in the page flow whose top is on screen is measured as one covering the
 * notice (a `nearest` scroll clear of it), as the measure cannot tell the two
 * apart. The focus is what a screen reader announces from.
 */
function useBroughtIntoView(message: string) {
  const at = useRef<HTMLDivElement | null>(null);
  const bar = useContext(BarLetGoContext);
  const release = bar?.release;
  const letGo = bar?.letGo ?? false;
  const letGoNow = useRef(letGo);
  letGoNow.current = letGo;
  // Centred once the bar has let go: asked for here, scrolled when the release is drawn.
  const afterRelease = useRef(false);
  useEffect(() => {
    const node = at.current;
    if (!node) return;
    const placed = placeAgainstBar(node);
    const covered = placed !== null && placed.clearance > 0 && !letGoNow.current;
    // A notice too tall for the room above the pinned bar: the bar lets go first (FUT-7610).
    afterRelease.current = covered && !fitsAboveBar(placed) && release !== undefined;
    let settling: (() => void) | undefined;
    if (afterRelease.current) release?.();
    else if (covered) settling = keepNoticeClear(node);
    else node.scrollIntoView?.({ block: "center", behavior: "smooth" });
    node.focus({ preventScroll: true });
    return settling;
  }, [message, release]);
  useEffect(() => {
    if (!letGo || !afterRelease.current) return;
    afterRelease.current = false;
    at.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [letGo]);
  return at;
}
