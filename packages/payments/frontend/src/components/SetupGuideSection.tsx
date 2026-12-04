'use client';

import { Alert, Box, Button } from '@mui/material';
import { useEffect, useRef, type JSX, type ReactNode } from 'react';

import type { ProviderSetupGuide as Guide, SetupSection } from '@12-apps/payments-backend';

import { DoneRow } from './CredentialFields';
import { INSET_FORM_SX } from './panel-tokens';
import { GuideFrame } from './ProviderSetupGuide';
import { usePaymentsSettingsCopy } from './settings-copy-context';

/**
 * The walkthrough, plus the one step whose completion only the OWNER can
 * report.
 *
 * ## The action id is a contract, like PagBank's
 *
 * `SetupStep.action` has always been an opaque id an adapter and a host agree
 * on out of band — PagBank's `homologacao-anexo` asks the host to generate the
 * evidence file its review form wants. This is the second such agreement, and
 * the first whose answer is a FACT rather than a side effect: InfinitePay ships
 * Checkout Integrado disabled and publishes nothing that reports its state, so
 * the only reading available is the owner's.
 *
 * A guide that offers this action is asking "have you done this?", and a host
 * that handles it owes an answer it can remember.
 */
export const CHECKOUT_CONFIRM_ACTION = 'checkout-integrado-confirmado';

/**
 * The confirm button's copy when a section does not author its own.
 *
 * InfinitePay's wording, because it was the only confirmable guide when this
 * was a constant — and a constant is what made it wrong everywhere else: Stripe
 * and Stone both own a step no API can report, and neither of them has a
 * "Checkout Integrado" to have enabled. Sections say what they are asking about
 * via `SetupSection.confirmLabel`; this fallback keeps InfinitePay's rendered
 * guide identical. It is `setupGuide.defaultConfirmLabel` on the host's pack
 * now, so the vendor's product name is at least chosen rather than compiled in.
 */


/** Does this section end in a question only the owner can answer? */
function isConfirmable(section: SetupSection): boolean {
  return section.steps.some((step) => step.action === CHECKOUT_CONFIRM_ACTION);
}

/**
 * Which stage the walkthrough is REALLY on.
 *
 * The server reports what it can prove — credentials that reach an account, a
 * charge that landed — and that is not the whole answer. One step in the middle
 * can only be confirmed by the owner, because no API reports whether Checkout
 * Integrado is switched on. Left to the server's number alone the screen ticked
 * that step off and jumped to step 3 the moment the probe passed, having never
 * shown it.
 *
 * So an unconfirmed confirmable section holds the walkthrough where it is. And
 * `editing` beats everything: reopening a finished step means going back to it.
 */
function effectiveStage(
  guide: Guide,
  confirmed: boolean,
  editing: boolean,
  stored = true,
): number {
  const stage = guide.activeStage ?? 0;
  if (editing) return 0;
  // Nothing stored for the environment being LOOKED AT ⇒ step 1, whatever the
  // active environment has achieved. `activeStage` is computed from the config
  // the store actually charges with, so on the other tab it reported progress
  // made somewhere else — a walkthrough claiming steps 1 and 2 were done over
  // an empty Produção field, on the screen whose whole subject is which
  // account receives the money.
  if (!stored) return 0;
  if (confirmed) return stage;
  const waiting = confirmableStage(guide);
  return waiting < 0 ? stage : Math.min(stage, waiting);
}

/** Index of the stage whose section ends in a question only the owner can answer. */
function confirmableStage(guide: Guide): number {
  return guide.stages.findIndex((stage) => {
    const section = guide.sections.find((candidate) => candidate.id === stage.id);
    return section ? isConfirmable(section) : false;
  });
}

/**
 * The section the walkthrough is showing, or null when it has nothing left.
 *
 * Exported because the ACTIVATION STEP needs the same answer: it is the last
 * stage, so it may only appear once the guide is out of sections. Computing it
 * twice is how the screen ended up rendering "Passo 3 · Ative as vendas" —
 * complete with its pay button — directly under "Passo 2".
 */
export function openSection(
  guide: Guide | null,
  confirmed: boolean,
  editing: boolean,
  stored = true,
) {
  if (!guide) return null;
  return sectionAt(guide, effectiveStage(guide, confirmed, editing, stored));
}

/** The section paired with a stage, when the adapter ships one for it. */
function sectionAt(guide: Guide, stage: number): SetupSection | null {
  const wanted = guide.stages[stage];
  if (!wanted) return null;
  return guide.sections.find((section) => section.id === wanted.id) ?? null;
}

export interface SetupGuideSectionProps {
  guide: Guide | null;
  /** The owner has confirmed the step that only they can see. */
  confirmed: boolean;
  onConfirm: () => void;
  /** Re-open the confirmed step — the owner wants to check it again. */
  onReopen: () => void;
  /** Rows for steps finished elsewhere (a saved credential), shown alongside. */
  rows?: ReactNode;
  /** The live control for the open step — the credential form. */
  sectionFooter?: ReactNode;
  /** The owner has reopened a finished step; show that step, not the current one. */
  editing?: boolean;
  /** The environment on screen holds its credentials — see `renderGuide`. */
  stored?: boolean;
  /**
   * The latest walkthrough read failed after one had answered (FUT-6180): the
   * next step is unknown, so none is drawn, and the owner is offered to read
   * it again rather than left at a dead end.
   */
  unavailable?: { retrying: boolean; retry: () => void } | null;
}

/**
 * A confirmed step collapses to one line, exactly as a saved credential does.
 *
 * Not removed: "I told you this was on" is the claim step 3 is about to test,
 * and when the provider then refuses to mint a link, the owner needs the row
 * still there to press Revisar on.
 */
function ConfirmedRow({ section, onReopen }: { section: SetupSection; onReopen: () => void }) {
  const copy = usePaymentsSettingsCopy().setupGuide;
  return (
    <DoneRow
      testId="payments-setup-confirmed"
      label={section.doneSummary?.label ?? section.title}
      value={section.doneSummary?.value ?? copy.confirmedByYou}
      editLabel={copy.reviewAction}
      onEdit={onReopen}
    />
  );
}

/**
 * Everything the owner's confirmation contributes to this screen: the button's
 * copy, and the one-line row the step collapses into once the walkthrough is
 * past it.
 *
 * One function because both read the SAME section — the one that ASKS, which is
 * not necessarily the one that is open. Deriving them apart is how a screen
 * ends up captioning one step and collapsing another.
 */
function confirmationOf(
  guide: Guide,
  { stage, confirmed, editing }: { stage: number; confirmed: boolean; editing: boolean },
  fallbackLabel: string,
): { label: string; settledSection: SetupSection | null } {
  const asking = confirmableStage(guide);
  const section = asking >= 0 ? sectionAt(guide, asking) : null;
  const settled = confirmed && !editing && asking >= 0 && stage > asking;
  return {
    label: section?.confirmLabel ?? fallbackLabel,
    settledSection: settled ? section : null,
  };
}

/**
 * "Não foi possível carregar o próximo passo" and the button that reads it
 * again. The button stays where it is while the read is out — a disabled or
 * removed control would drop the owner's focus onto the page — and answers
 * nothing until it is back.
 */
function GuideUnavailable({ retrying, retry }: { retrying: boolean; retry: () => void }) {
  const copy = usePaymentsSettingsCopy().setupGuide;
  return (
    <Alert
      severity="warning"
      data-testid="payments-setup-guide-unavailable"
      sx={{ mb: '10px' }}
      action={
        <Button
          color="inherit"
          size="small"
          sx={{ textTransform: 'none' }}
          aria-busy={retrying}
          data-testid="payments-setup-guide-retry"
          onClick={() => {
            if (!retrying) retry();
          }}
        >
          {copy.retryGuide}
        </Button>
      }
    >
      {copy.guideUnavailable}
    </Alert>
  );
}

/**
 * After "Tentar de novo" brings a step back, focus goes to that step's title:
 * the button the owner pressed leaves with the warning, and focus must not
 * fall onto the page. Only after a press, and only when focus HAS fallen —
 * a read that lands while the owner is typing somewhere takes nothing.
 */
function useFocusAfterRetry(unavailable: SetupGuideSectionProps['unavailable'], openId: string | null) {
  const root = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (unavailable || !pressed.current) return;
    pressed.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target = root.current?.querySelector<HTMLElement>('[data-step-title]') ?? root.current;
    target?.focus();
  }, [unavailable, openId]);
  return { root, pressed };
}

/**
 * What the walkthrough decides for this render: the stage the store is on, the
 * step left open, and what the owner's confirmation contributes. All of it
 * empty without a walkthrough, where the form is drawn on its own.
 */
function walkthroughOf(
  guide: Guide | null,
  { confirmed, editing, stored }: { confirmed: boolean; editing: boolean; stored: boolean },
  fallbackLabel: string,
) {
  if (!guide) return { stage: 0, open: null, openId: null, confirmation: null };
  const stage = effectiveStage(guide, confirmed, editing, stored);
  const open = sectionAt(guide, stage);
  return {
    stage,
    open,
    openId: open?.id ?? null,
    confirmation: confirmationOf(guide, { stage, confirmed, editing }, fallbackLabel),
  };
}

/**
 * Nothing to place: no walkthrough, no slots and no warning (the walkthrough
 * slot on an OAuth manual path, with the form elsewhere).
 */
function nothingToPlace(
  guide: Guide | null,
  { rows, sectionFooter, unavailable }: Pick<SetupGuideSectionProps, 'rows' | 'sectionFooter' | 'unavailable'>,
): boolean {
  return !guide && !rows && !sectionFooter && !unavailable;
}

/** The confirm button's handler, for a walkthrough that asks for one. */
function confirmActions(confirmation: ReturnType<typeof confirmationOf> | null, onConfirm: () => void) {
  return confirmation
    ? { [CHECKOUT_CONFIRM_ACTION]: { label: confirmation.label, run: onConfirm } }
    : undefined;
}

/**
 * What sits above the open step: the slots' rows, the step the owner already
 * confirmed, and — after a failed read — the warning that reads it again.
 */
function beforeSectionsOf({
  rows,
  confirmation,
  onReopen,
  unavailable,
  pressed,
}: {
  rows: ReactNode;
  confirmation: ReturnType<typeof confirmationOf> | null;
  onReopen: () => void;
  unavailable: SetupGuideSectionProps['unavailable'];
  pressed: { current: boolean };
}) {
  return (
    <>
      {rows}
      {confirmation?.settledSection ? (
        <ConfirmedRow section={confirmation.settledSection} onReopen={onReopen} />
      ) : null}
      {unavailable ? (
        <GuideUnavailable
          retrying={unavailable.retrying}
          retry={() => {
            pressed.current = true;
            unavailable.retry();
          }}
        />
      ) : null}
    </>
  );
}

export function SetupGuideSection({
  guide,
  confirmed,
  onConfirm,
  onReopen,
  rows,
  sectionFooter,
  editing = false,
  stored = true,
  unavailable = null,
}: SetupGuideSectionProps): JSX.Element | null {
  const guideCopy = usePaymentsSettingsCopy().setupGuide;
  const { stage, open, openId, confirmation } = walkthroughOf(
    guide,
    { confirmed, editing, stored },
    guideCopy.defaultConfirmLabel,
  );
  const { root, pressed } = useFocusAfterRetry(unavailable, openId);
  // No walkthrough — PagBank ships none, because under Connect the platform is
  // reviewed centrally and the owner has nothing to follow. The SLOTS still
  // have to render: they are the credential form, and swallowing them left a
  // provider with a status chip, a pair of environment tabs and no way to type
  // anything in. Nothing to place either (the walkthrough slot on an OAuth
  // manual path, with the form elsewhere): no box, so the stack around it
  // spaces nothing (FUT-4144).
  if (nothingToPlace(guide, { rows, sectionFooter, unavailable })) return null;

  // ONE tree with a walkthrough or without, so the form never remounts when
  // one arrives, is refetched or fails (FUT-6180, `GuideFrame`): only this
  // box's id and inset change. Without a walkthrough the boxes take the card's
  // 20px inset themselves, as every block in its unpadded body does
  // (`ProviderCard`) — a guide's step panel carries it for them, and without
  // one they ran into the card's edges. The save bar and the saved-details row
  // carry their own inset for the guided layout; here the wrapper already
  // supplies it, so theirs is zeroed and their rule, text and button line up
  // with the fields.
  return (
    <Box
      ref={root}
      tabIndex={-1}
      data-testid={guide ? 'payments-setup' : 'payments-setup-unguided'}
      sx={{ ...(guide ? {} : INSET_FORM_SX), outline: 'none' }}
    >
      <GuideFrame
        guide={guide}
        activeStage={stage}
        actions={confirmActions(confirmation, onConfirm)}
        beforeSections={beforeSectionsOf({ rows, confirmation, onReopen, unavailable, pressed })}
        section={open}
        // A walkthrough with no step left open has nowhere to put the form.
        footer={guide && !open ? null : sectionFooter}
      />
    </Box>
  );
}
