import { Alert } from "@12-apps/ui/data-display/Alert";
import { FactList } from "@12-apps/ui/data-display/FactList";
import { LoadingState } from "@12-apps/ui/data-display/LoadingState";
import { QRCode } from "@12-apps/ui/data-display/QRCode";
import { Dialog, DialogActions, DialogContent } from "@12-apps/ui/feedback/Dialog";
import { Button } from "@12-apps/ui/form/Button";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { useCompact } from "@12-apps/ui/layout/useCompact";
import { Code } from "@12-apps/ui/typography/Code";
import { Text } from "@12-apps/ui/typography/Text";
import { useState, type JSX, type ReactNode } from "react";

import type { UpgradePaymentStage, UpgradePaymentStepProps, UpgradePaymentWords, UpgradePixWords } from "./types";

/** Below this width the step rises from the bottom edge, as the change dialog does. */
const PHONE_WIDTH = 600;
const QR_SIZE = 200;

/**
 * An upgrade's payment step (FUT-9463): opened once the host's write answered
 * an upgrade charged at once, it shows the Pix to pay or the card being
 * charged, then the outcome: paid, declined, or the Pix expired. The host binds
 * the stage from its own event and gives every word; this package draws.
 */
export function UpgradePaymentStep({ stage, words, cardForm, onAskAgain, onClose }: UpgradePaymentStepProps): JSX.Element {
  const phone = useCompact(PHONE_WIDTH);
  const [changingCard, setChangingCard] = useState(false);
  const saved = () => {
    setChangingCard(false);
    onAskAgain();
  };
  return (
    <Dialog
      open
      variant={phone ? "bottom-sheet" : "default"}
      size="sm"
      title={words.titles[stage.stage]}
      closeLabel={words.actions.close}
      onClose={onClose}
      dataTestId="billing-pay"
    >
      <DialogContent>{changingCard ? cardForm(saved, () => setChangingCard(false)) : <StageBody stage={stage} words={words} />}</DialogContent>
      {changingCard ? null : (
        <DialogActions alignment="left">
          <StageActions stage={stage} words={words.actions} wide={phone} onAskAgain={onAskAgain} onChangeCard={() => setChangingCard(true)} onClose={onClose} />
        </DialogActions>
      )}
    </Dialog>
  );
}

function StageBody({ stage, words }: { stage: UpgradePaymentStage; words: UpgradePaymentWords }): JSX.Element {
  switch (stage.stage) {
    case "pix":
      return <UpgradePixCard qrText={stage.qrText} words={words.pix} />;
    case "pix-opening":
      return <LoadingState message={words.pixOpening} dataTestId="billing-pay-opening" />;
    case "card-running":
      return <CardRunning words={words.card} />;
    case "ok":
      return <Paid words={words.ok} />;
    case "declined":
      return <Alert variant="danger" title={words.declined.title} description={words.declined.description} dataTestId="billing-pay-declined" />;
    case "expired":
      return <Alert variant="warning" title={words.expired.title} description={words.expired.description} dataTestId="billing-pay-expired" />;
  }
}

function CardRunning({ words }: { words: UpgradePaymentWords["card"] }): JSX.Element {
  return (
    <Stack gap={1} dataTestId="billing-pay-card">
      <Text as="p" variant="body" size="md">
        {words.body}
      </Text>
      <Text as="p" variant="body" size="sm" color="secondary">
        {words.hint}
      </Text>
    </Stack>
  );
}

function Paid({ words }: { words: UpgradePaymentWords["ok"] }): JSX.Element {
  return (
    <Stack gap={1.5} dataTestId="billing-pay-ok">
      <Alert variant="success" title={words.title} description={words.description} />
      {words.next === null ? null : <FactList facts={[{ key: "next", label: words.next.label, value: words.next.value }]} dataTestId="billing-pay-next" />}
    </Stack>
  );
}

/**
 * An open upgrade's Pix: the QR, the amount, until when, and the code to copy.
 * The step draws it, and a host draws it on its page for an upgrade still open.
 */
export function UpgradePixCard({ qrText, words }: { qrText: string; words: UpgradePixWords }): JSX.Element {
  return (
    <Stack gap={1.5} align="center" dataTestId="billing-pay-pix">
      <QRCode value={qrText} size={QR_SIZE} title={words.qrAlt} dataTestId="billing-pay-qr" />
      <Text as="p" variant="body" size="lg" weight="semibold">
        {words.amount}
      </Text>
      <Text as="p" variant="body" size="sm" color="secondary">
        {words.wait}
      </Text>
      <Box width="100%" minWidth={0}>
        <Code variant="block" copyable copyLabel={words.copyCode} copiedLabel={words.copied} dataTestId="billing-pay-code">
          {qrText}
        </Code>
      </Box>
    </Stack>
  );
}

interface StageActionsProps {
  stage: UpgradePaymentStage;
  words: UpgradePaymentWords["actions"];
  wide: boolean;
  onAskAgain(): void;
  onChangeCard(): void;
  onClose(): void;
}

/**
 * The step's actions, ranked (ADR 0049, 0147): a primary and a secondary as
 * the pair, and "close" as the quiet tertiary under it. On a phone the pair
 * stacks, each the sheet's width, so no label wraps.
 */
function StageActions({ stage, words, wide, onAskAgain, onChangeCard, onClose }: StageActionsProps): JSX.Element {
  const width = wide ? "100%" : undefined;
  const ranked = (pair: ReactNode) => (
    <Stack gap={1} width={width} alignItems="flex-start">
      <Stack direction={wide ? "column" : "row"} gap={1} width={width}>
        {pair}
      </Stack>
      <Button fullWidth={wide} variant="text" color="neutral" onClick={onClose} dataTestId="billing-pay-dismiss">
        {words.close}
      </Button>
    </Stack>
  );
  switch (stage.stage) {
    case "ok":
      return (
        <Button fullWidth={wide} variant="solid" onClick={onClose} dataTestId="billing-pay-done">
          {words.done}
        </Button>
      );
    case "declined":
      return ranked(
        <>
          <Button fullWidth={wide} variant="solid" onClick={onAskAgain} dataTestId="billing-pay-retry">
            {words.retry}
          </Button>
          <Button fullWidth={wide} variant="outline" onClick={onChangeCard} dataTestId="billing-pay-change-card">
            {words.changeCard}
          </Button>
        </>,
      );
    case "expired":
      return ranked(
        <Button fullWidth={wide} variant="solid" onClick={onAskAgain} dataTestId="billing-pay-new-pix">
          {words.newPix}
        </Button>,
      );
    default:
      return (
        <Button fullWidth={wide} variant="outline" onClick={onClose} dataTestId="billing-pay-dismiss">
          {words.close}
        </Button>
      );
  }
}
