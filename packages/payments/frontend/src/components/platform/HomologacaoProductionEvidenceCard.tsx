'use client';

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useState, type ReactNode } from 'react';

import type {
  BrowserCardResult,
  BrowserWalletResult,
  DebitTestData,
  EvidenceBuyer,
  EvidenceRunSection,
  EvidenceSummary,
  ThreeDSecureSession,
} from '@12-apps/payments-backend';

import type { GooglePayApi } from '../checkout/google-pay-button';
import type { ApplePaySdkLoader } from '../checkout/apple-pay-sdk';
import { DIALOG_ELEVATION, raisedPaperSx } from '../panel-tokens';
import { CARD_SX, TAP_SX } from './ConnectEnvironmentCard';
import type { HomologacaoProductionEvidenceCopy, PlatformHomologacaoCopy } from './copy';
import { PlatformCopyProvider } from './copy-context';
import { ConnectOutcome, EvidenceResult, SellerBlock, type HomologacaoSellerView } from './HomologacaoEvidenceCard';
import { EvidenceProgress } from './HomologacaoEvidenceProgress';
import { EvidenceWalletBlock, useEvidenceWallets } from './HomologacaoEvidenceWallets';
import { ProductionEvidenceForm } from './ProductionEvidenceForm';
import { ProductionPixPanel, type ProductionPixView } from './ProductionPixPanel';
import { ProductionScenarioList, type ProductionScenarioOutcome } from './ProductionScenarioList';
import { useProductionForm, useProductionRun } from './use-production-run';
import { ProductionRetry } from './ProductionRetry';
import { stepResultsOf } from './production-step-results';

/**
 * The PRODUCTION homologação evidence card (FUT-4198, prototype option A+C):
 * a second card under the sandbox one. Four steps — connect the platform's
 * PagBank account as the production seller, type the cardholder and the real
 * cards, charge R$ 1,00 per scenario (after typing "confirmar") and let the
 * server refund each, then download the production file. The Pix waits for a
 * person: its QR stays beside the form, checked every few seconds, until the
 * server says it is refunded or skipped.
 *
 * As in the sandbox card, the browser only encrypts and authenticates the
 * cards and opens the wallets' sheets; every other step is a call to the
 * host's routes, and every count is the server's.
 */

export interface HomologacaoProductionSellerView extends HomologacaoSellerView {
  /** The latest run's Pix, so a reloaded screen shows an open QR again. */
  pix?: ProductionPixView | null;
  /** The latest run's outcomes (FUT-4322), always shown, a reload included (FUT-5519). */
  scenarios?: readonly ProductionScenarioOutcome[] | null;
  /** When the latest run started (ISO-8601), shown with its outcomes (FUT-5519). */
  lastRunAt?: string | null;
  /** The latest run's id, so the card knows whether these outcomes are the run it just made (FUT-5519). */
  lastRunId?: string | null;
  /** The latest run's sections a retry may raise again: did not pass, took no money (FUT-5584). */
  retryable?: readonly EvidenceRunSection[] | null;
}

/** What the run answers: the Pix it raised and, from a host that reads them, each scenario's outcome. */
export type ProductionRunAnswer = ProductionPixView | { pix: ProductionPixView; scenarios: readonly ProductionScenarioOutcome[] | null };

export interface HomologacaoProductionEvidenceCardProps {
  copy: PlatformHomologacaoCopy;
  seller: HomologacaoProductionSellerView | null;
  connectOutcome?: 'connected' | 'failed' | null;
  onConnect: () => Promise<void>;
  /** Phase 1, with the cardholder: the public key, the 3DS session and the debit data to authenticate with. */
  onPrepare: (buyer: EvidenceBuyer) => Promise<{
    runId: string;
    publicKey: string | null;
    threeDSSession?: ThreeDSecureSession | null;
    debitTest?: DebitTestData;
  }>;
  /**
   * Called once a run ends, answered or not, so the host reads the seller view
   * again and the list shows the run that just happened (FUT-5519).
   */
  onRunEnded?: () => void;
  /** Phase 2: raise the orders; answers the run's Pix and its scenarios' outcomes. */
  onRun: (
    runId: string,
    cards: BrowserCardResult[],
    wallets: BrowserWalletResult[],
    /** Told each part as it starts, with the outcomes of the parts already done (FUT-5519). */
    onSection: (section: EvidenceRunSection, done?: readonly ProductionScenarioOutcome[]) => void,
    buyer: EvidenceBuyer,
    /** Only these sections (FUT-5519): the ones not fired at once through `onChargeNow`. Absent: all. */
    sections?: readonly EvidenceRunSection[],
    /** `retry` (FUT-5584): raise again sections of the latest run that did not pass, in the same run. */
    options?: { retry?: boolean },
  ) => Promise<ProductionRunAnswer>;
  /**
   * Phase 1 again for a retry of the latest run (FUT-5584): a fresh public key
   * and 3DS session for the SAME run. Present, the card offers "Tentar de novo
   * só o que falhou" once a run left sections that did not pass.
   */
  onPrepareRetry?: (runId: string, buyer: EvidenceBuyer) => ReturnType<HomologacaoProductionEvidenceCardProps['onPrepare']>;
  /**
   * The sections that need no card encryption, fired as soon as the run is
   * prepared (FUT-5519): the Pix and Google Pay at once, Apple Pay while its
   * sheet is open. Present, the run raises everything it can in parallel.
   */
  onChargeNow?: (
    runId: string,
    /** `retry` (FUT-5584): raise again sections of the latest run that did not pass. */
    input: { pix: boolean; wallets: BrowserWalletResult[]; retry?: boolean },
    buyer: EvidenceBuyer,
  ) => Promise<{ paid: Partial<Record<'GOOGLE_PAY' | 'APPLE_PAY', boolean>>; outcomes: readonly ProductionScenarioOutcome[] }>;
  /**
   * Apple Pay, charged while its sheet is open (FUT-5519): the prepared run's
   * Apple Pay order, raised at once because Apple's token lives minutes.
   * Present, the Apple Pay press includes it and the sheet opens on confirm.
   */
  onChargeApplePay?: (runId: string, wallet: BrowserWalletResult, buyer: EvidenceBuyer) => Promise<{ paid: boolean }>;
  /**
   * Phase 3: check the Pix, skip it, or — once the refund's attempts ran out —
   * try refunding it again; answers where it stands.
   */
  onConfirmPix: (runId: string, action: 'CHECK' | 'SKIP' | 'RETRY_REFUND') => Promise<ProductionPixView>;
  onDownload: () => Promise<EvidenceSummary>;
  onValidateApplePayMerchant?: (validationURL: string) => Promise<unknown>;
  googlePayApi?: GooglePayApi | null;
  /** Injectable Apple Pay SDK loader for tests; omit to load Apple's script where Safari's session is missing (FUT-5372). */
  loadApplePaySdk?: ApplePaySdkLoader;
  /** How often an open Pix is checked; tests pass a short one. */
  pixPollMs?: number;
  /** How long one Pix is checked on its own before "Verificar o Pix" takes over; tests pass a short one. */
  pixPollWindowMs?: number;
  /** How long a refund being retried is read; tests pass a short one. */
  pixRefundWindowMs?: number;
}

/** Off a phone's screen but still read out: the one line above says the same to the eye. */
const PHONE_HIDDEN_SX = {
  position: { xs: 'absolute', sm: 'static' },
  width: { xs: '1px', sm: 'auto' },
  height: { xs: '1px', sm: 'auto' },
  overflow: { xs: 'hidden', sm: 'visible' },
  clip: { xs: 'rect(0 0 0 0)', sm: 'auto' },
  whiteSpace: { xs: 'nowrap', sm: 'normal' },
} as const;

/** Why a new run waits: the Pix to pay or refund, or a card whose refund did not go back (FUT-4740, C34). */
function blockingHint(pix: ProductionPixView | null | undefined, copy: HomologacaoProductionEvidenceCopy): string {
  if (pix?.state === 'REFUND_PENDING') return copy.pixBlocksChargeRefund;
  if (pix?.state === 'AWAITING_PAYMENT') return copy.pixBlocksCharge;
  return (pix?.cards?.length ?? 0) > 0 ? copy.cardBlocksChargeRefund : copy.pixBlocksCharge;
}

function Stepper({ copy, done }: { copy: HomologacaoProductionEvidenceCopy['stepper']; done: readonly boolean[] }): ReactNode {
  const labels = [copy.connect, copy.data, copy.charge, copy.download];
  const found = done.findIndex((isDone) => !isDone);
  const current = found === -1 ? labels.length - 1 : found;
  return (
    <Stack spacing={0.75}>
      {/* A phone has no room for four labels side by side: one line says where the operator is. */}
      <Typography variant="caption" aria-hidden sx={{ display: { xs: 'block', sm: 'none' } }} data-testid="production-step-progress">
        {copy.progress(current + 1, labels.length, labels[current]!)}
      </Typography>
      <Box
        component="ol"
        aria-label={copy.label}
        sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1, m: 0, p: 0, listStyle: 'none' }}
      >
        {labels.map((label, index) => (
          <Box
            component="li"
            key={label}
            aria-current={index === current ? 'step' : undefined}
            // The ink, never the theme's primary: on a staff screen whose primary is
            // red, a red bar reads as a failure (as the run's progress bar argues).
            sx={{ borderTop: 4, borderColor: done[index] || index === current ? 'text.primary' : 'divider', pt: { xs: 0, sm: 1 } }}
          >
            <Typography
              variant="caption"
              fontWeight={index === current ? 600 : 400}
              color={done[index] || index === current ? 'text.primary' : 'text.secondary'}
              sx={{ display: 'block', ...PHONE_HIDDEN_SX }}
            >
              {done[index] ? '✓ ' : ''}
              {index + 1} · {label}
            </Typography>
          </Box>
        ))}
      </Box>
    </Stack>
  );
}

export function ConfirmDialog({
  open,
  copy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  copy: HomologacaoProductionEvidenceCopy['confirm'];
  onCancel: () => void;
  onConfirm: () => void;
}): ReactNode {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);
  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth PaperProps={{ sx: raisedPaperSx(DIALOG_ELEVATION) }}>
      <DialogTitle>{copy.title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Typography variant="body2">{copy.body}</Typography>
          <TextField
            size="small"
            label={copy.typeLabel}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            inputProps={{ 'data-testid': 'production-confirm-input', autoComplete: 'off' }}
            autoFocus
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 1.5, px: 3, pb: 2, '& > :not(:first-of-type)': { ml: 0 } }}>
        <Button
          variant="contained"
          disabled={typed.trim().toLowerCase() !== copy.word}
          onClick={onConfirm}
          data-testid="production-confirm-submit"
          sx={TAP_SX}
        >
          {copy.submit}
        </Button>
        <Button variant="text" onClick={onCancel} sx={TAP_SX}>
          {copy.cancel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function HomologacaoProductionEvidenceCard(props: HomologacaoProductionEvidenceCardProps): ReactNode {
  // The shared parts (seller, wallets, progress, counts) read `evidence`: give them production's lines.
  return (
    <PlatformCopyProvider copy={{ ...props.copy, evidence: props.copy.productionEvidence }}>
      <ProductionBody {...props} />
    </PlatformCopyProvider>
  );
}

/** The two actions under the form: charge (step 3), and download (step 4, or the latest recorded). */
function ProductionActions({
  copy,
  canCharge,
  charged,
  busy,
  onCharge,
  onDownload,
}: {
  copy: HomologacaoProductionEvidenceCopy;
  canCharge: boolean;
  charged: boolean;
  busy: boolean;
  onCharge: () => void;
  onDownload: () => void;
}): ReactNode {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
      <Button variant={charged ? 'outlined' : 'contained'} disabled={!canCharge} onClick={onCharge} data-testid="production-charge" sx={TAP_SX}>
        {copy.charge}
      </Button>
      <Button variant={charged ? 'contained' : 'text'} disabled={busy} onClick={onDownload} data-testid="production-download" sx={TAP_SX}>
        {charged ? copy.download : copy.downloadLatest}
      </Button>
    </Stack>
  );
}

type ProductionFlow = ReturnType<typeof useProductionRun>;

/**
 * The run's steps, each with its own result (FUT-5519): while it runs, the
 * outcomes the server told so far; once it is over, every scenario's.
 */
function RunProgress({ flow, copy }: { flow: ProductionFlow; copy: HomologacaoProductionEvidenceCopy }): ReactNode {
  const { progress, phase } = flow;
  if (phase === 'downloading') return <EvidenceProgress phase={phase} section={progress.section} full={false} walletResults={null} />;
  const running = phase !== 'idle';
  if (!running && !progress.finished) return null;
  const outcomes = progress.finished && flow.scenarios ? flow.scenarios : progress.outcomes;
  return (
    <EvidenceProgress
      phase={running ? phase : 'running'}
      section={progress.section}
      full
      walletResults={null}
      results={stepResultsOf(outcomes, progress.cardFailure, copy.scenarios)}
      finished={!running}
      parallel={flow.parallel ? { cardsReady: progress.cardsReady } : undefined}
    />
  );
}

/** Beside the form while it matters: the run's progress, then the Pix a person pays. */
function ProductionSidePanel({ flow, copy }: { flow: ProductionFlow; copy: HomologacaoProductionEvidenceCopy }): ReactNode {
  if (!flow.busy && !flow.pix && !flow.scenarios && !flow.progress.finished) return null;
  return (
    <Stack spacing={2.5} sx={{ flex: '1 1 320px', minWidth: 0 }}>
      <RunProgress flow={flow} copy={copy} />
      {flow.pix ? <ProductionPixPanel pix={flow.pix} copy={copy.pix} onSkip={flow.skip} onCheck={flow.check} skipping={flow.skipping} /> : null}
      {flow.phase === 'idle' || flow.phase === 'downloading' ? (
        <ProductionScenarioList
          scenarios={flow.scenarios}
          ranAt={flow.ranAt}
          pix={flow.pix}
          checking={flow.check === null}
          copy={copy.scenarios}
          onRetryRefund={flow.retryRefund}
          retrying={flow.retrying}
        />
      ) : null}
    </Stack>
  );
}

/** What a connected seller's wallets need; nothing before one is connected. */
function walletsConfigOf(seller: HomologacaoProductionSellerView | null) {
  return seller?.connected ? (seller.wallets ?? null) : null;
}

/**
 * Which of the four steps are done: connected, data in, charged and settled,
 * file downloaded. A run going or a Pix still open is step 3, whatever the
 * cleared card fields say.
 */
function stepsDone(connected: boolean, ready: boolean, flow: ProductionFlow): boolean[] {
  const charging = flow.busy || flow.pixOpen || flow.ran;
  return [connected, ready || charging, flow.charged, flow.summary !== null];
}

/** Why the charge cannot be pressed, when it cannot: the open Pix first, then the missing data. */
function chargeBlockedBy(connected: boolean, ready: boolean, flow: ProductionFlow, copy: HomologacaoProductionEvidenceCopy): string | null {
  if (!connected || flow.busy) return null;
  if (flow.pixOpen) return blockingHint(flow.pix, copy);
  return !ready && !flow.charged ? copy.incompleteData : null;
}

function ProductionBody(props: HomologacaoProductionEvidenceCardProps): ReactNode {
  const copy = props.copy.productionEvidence;
  const form = useProductionForm();
  const wallets = useEvidenceWallets({
    config: walletsConfigOf(props.seller),
    validateApplePayMerchant: props.onValidateApplePayMerchant,
    googlePayApi: props.googlePayApi,
    loadApplePaySdk: props.loadApplePaySdk,
    appleInSheet: props.onChargeApplePay !== undefined || props.onChargeNow !== undefined,
  });
  const flow = useProductionRun(props, form, wallets);
  const connected = props.seller?.connected === true;
  const blockedBy = chargeBlockedBy(connected, form.ready, flow, copy);
  return (
    <Stack spacing={2.5} data-testid="homologacao-production-evidence-card" sx={CARD_SX}>
      <Stack spacing={0.75}>
        <Typography variant="body1" fontWeight={600}>
          {copy.heading}
        </Typography>
        <Typography variant="body2">{copy.lede}</Typography>
      </Stack>
      <Stepper copy={copy.stepper} done={stepsDone(connected, form.ready, flow)} />
      <ConnectOutcome seller={props.seller} connectOutcome={props.connectOutcome} />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3.5, alignItems: 'flex-start' }}>
        <Stack spacing={2.5} sx={{ flex: '999 1 480px', minWidth: 0 }}>
          <SellerBlock seller={props.seller} onConnect={props.onConnect} />
          <ProductionEvidenceForm copy={copy} {...form.fields} disabled={flow.busy} />
          <EvidenceWalletBlock wallets={wallets} />
          <ProductionActions
            copy={copy}
            canCharge={connected && form.ready && !flow.busy && !flow.pixOpen}
            charged={flow.charged}
            busy={flow.busy}
            onCharge={() => flow.setConfirming(true)}
            onDownload={() => void flow.download()}
          />
          {blockedBy ? (
            <Typography variant="caption" color="text.secondary" data-testid="production-incomplete-data">
              {blockedBy}
            </Typography>
          ) : null}
          {/* Under the charge's own hint, which is about the full run (FUT-5584). */}
          <ProductionRetry copy={copy} seller={props.seller} form={form} wallets={wallets} flow={flow} />
          <EvidenceResult summary={flow.summary} failed={flow.failed} />
        </Stack>
        <ProductionSidePanel flow={flow} copy={copy} />
      </Box>
      <ConfirmDialog open={flow.confirming} copy={copy.confirm} onCancel={() => flow.setConfirming(false)} onConfirm={() => void flow.run(wallets.openApple())} />
    </Stack>
  );
}
