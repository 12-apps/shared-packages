'use client';

import { Alert, Box, Button, IconButton, Link, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';

import type { SetupStep } from '@12-apps/payments-backend';

import { BAR_MSG_SX, BAR_SX, BTN_PRIMARY_SX, BTN_SECONDARY_SX, T } from './panel-tokens';
import { richText } from './rich-text';
import { usePaymentsSettingsCopy } from './settings-copy-context';

/**
 * One step of a provider's walkthrough, as a row: its sentence, its reference
 * value to copy, the provider's page it opens, or — for an action-only step —
 * the panel's action bar. Split out of `ProviderSetupGuide` for the size gate;
 * the card that lays these rows out stays there.
 */

function CopyField({
  label,
  text,
  collapsible,
}: {
  label: string;
  text: string;
  collapsible?: boolean;
}) {
  const [open, setOpen] = useState(!collapsible);
  if (!collapsible) return <CopyRow label={label} text={text} />;
  return (
    // Stretch, not flex-start: the revealed field is a full-width address and
    // shrinking it to its own content clipped the URL mid-domain. The toggle
    // keeps its intrinsic width by sitting in a Box of its own.
    <Stack spacing={1}>
      <Box>
        <Button
          size="small"
          sx={{ ...BUTTON_SX, px: 0 }}
          onClick={() => setOpen((shown) => !shown)}
          data-testid="payments-setup-copy-reveal"
        >
          {label} {open ? '▴' : '▾'}
        </Button>
      </Box>
      {open ? <CopyRow label={label} text={text} /> : null}
    </Stack>
  );
}

function CopyRow({ label, text }: { label: string; text: string }) {
  const copy = usePaymentsSettingsCopy().setupGuide;
  const [copied, setCopied] = useState(false);
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ width: '100%' }}>
      {/*
        Disabled, not merely read-only: nothing here is to be edited, and a
        live-looking field invited owners to type into the one value on the step
        that is pure reference.
      */}
      <TextField fullWidth size="small" disabled value={text} />
      <IconButton
        aria-label={copied ? copy.copied : copy.copyValue(label)}
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => setCopied(true));
        }}
      >
        {copied ? '✓' : '⧉'}
      </IconButton>
    </Stack>
  );
}

/**
 * Sentence case. MUI upper-cases button labels by default, which turns copy
 * written to be read into copy that is shouted — "VER A MINHA INFINITETAG"
 * also loses the capitalisation that made "InfiniteTag" one word.
 */
const BUTTON_SX = { textTransform: 'none' } as const;

/**
 * Handlers for the in-app actions a step can request, keyed by the adapter's
 * opaque action id — `ProviderSetupGuideProps['actions']`.
 */
export type StepActions = Record<string, { label: string; run: () => void | Promise<void> }> | undefined;

/** A step's sentence, with the provider's own reference inline after it. */
function StepText({ text, link }: { text?: string; link?: SetupStep['link'] }) {
  if (!text) return null;
  return (
    <Typography sx={{ fontSize: '13px', color: T.ink2, lineHeight: 1.5 }}>
      {richText(text)}{' '}
      {link ? (
        <Link href={link.url} target="_blank" rel="noreferrer">
          {link.label}
        </Link>
      ) : null}
    </Typography>
  );
}

/**
 * The panel's action bar: what this step is asking, and the button that answers.
 *
 * The sentence is not decoration. This is the one step no API can report, so
 * the owner is being asked to vouch for work done somewhere else — and a bare
 * button gives them nothing to weigh that against.
 */
function ConfirmBar({ action }: { action: { label: string; run: () => void } }) {
  const copy = usePaymentsSettingsCopy().setupGuide;
  return (
    <Box sx={BAR_SX} data-testid="payments-setup-confirm-bar">
      <Typography sx={BAR_MSG_SX}>{copy.confirmPrompt}</Typography>
      <Button variant="contained" disableElevation sx={BTN_PRIMARY_SX} onClick={() => action.run()}>
        {action.label}
      </Button>
    </Box>
  );
}

interface StepRowProps {
  step: SetupStep;
  actions: StepActions;
}

/**
 * The numbers an owner reads, which are not the array indices.
 *
 * Warnings sit between instructions and carry no number of their own, so
 * numbering by position would print "1, 3" and skip a step that was never
 * there. Counted rather than indexed.
 */
/**
 * A step that warns rather than instructs.
 *
 * Un-numbered on purpose: it is not a thing to DO, and numbering it made the
 * two most important sentences in InfinitePay's walkthrough — the tag decides
 * who gets paid, and the page we link to can also change it — read as further
 * instructions BELOW the button that had already taken the owner there.
 */
function WarningRow({ text }: { text: string }) {
  return (
    <Alert severity="warning" data-testid="payments-setup-warning">
      <Typography variant="body2">{richText(text)}</Typography>
    </Alert>
  );
}

export function StepRow({ step, actions }: StepRowProps) {
  const action = step.action ? actions?.[step.action] : undefined;
  if (step.tone === 'warning') return <WarningRow text={step.text ?? ''} />;
  // An action-only step IS the panel's action bar — see `SectionCard`.
  if (action && !step.text) return <ConfirmBar action={action} />;
  // A bordered row with the work on the left and the way to do it on the
  // right, so a step reads as a thing to tick off rather than as a paragraph.
  // The instructions on this screen are a CHECKLIST — each one is a piece of
  // work the owner does somewhere else and comes back from. On a phone the
  // row wraps: the text keeps a readable measure and the button drops under
  // it, rather than squeezing the text to a word per line beside it.
  return (
    <Stack
      direction="row"
      gap="12px"
      alignItems="flex-start"
      flexWrap="wrap"
      sx={{ border: `1px solid ${T.line}`, borderRadius: '9px', px: '14px', py: '12px' }}
    >
      <Stack spacing={1} sx={{ flex: '1 1 240px', minWidth: 0 }}>
        <StepText text={step.text} link={step.link} />
      {action ? (
        <Box>
          <Button variant="contained" size="small" sx={BUTTON_SX} onClick={() => void action.run()}>
            {action.label}
          </Button>
        </Box>
      ) : null}
        {step.copy ? (
          <CopyField
            label={step.copy.label}
            text={step.copy.text}
            collapsible={step.copy.collapsible}
          />
        ) : null}
      </Stack>
      {step.button ? (
        <Button
          size="small"
          href={step.button.url}
          target="_blank"
          rel="noreferrer"
          // Never narrower than its label beside the text, but never wider than
          // the row once it has wrapped under it: at 320px "Abrir o portal do
          // desenvolvedor ↗" was wider than the step and spilled out of it.
          sx={{ ...BTN_SECONDARY_SX, px: '12px', py: '7px', fontSize: '12px', flexShrink: 0, maxWidth: '100%' }}
          // The mark is the promise: this leaves the store and opens the
          // provider's site. A button that reads the same as the in-page ones
          // and then navigates away is a small betrayal, and here it lands on
          // a screen that can CHANGE where the money goes.
          endIcon={
            <Box component="span" aria-hidden sx={{ fontSize: '0.9em' }}>
              ↗
            </Box>
          }
        >
          {step.button.label}
        </Button>
      ) : null}
    </Stack>
  );
}
