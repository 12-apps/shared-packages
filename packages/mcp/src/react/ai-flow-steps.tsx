"use client";

import type { McpAiCopy } from "./copy";
import { useEffect, useState } from "react";

import { type GuidedNav } from "@12-apps/onboarding";
import { Progress } from "@12-apps/ui/data-display/Progress";
import { Button } from "@12-apps/ui/form/Button";
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import CheckCircle from "@12-apps/ui/icons/glyphs/CheckCircle";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";

import type { AiHostConfigureStage, AiHostGuide } from "../guide";
import { activeAgo, connectionForHost, hostLabel, type AiConnection } from "./ai-connection-utils";
import {
  EndpointCopyBlock,
  HostConnectHeader,
  HostDocsLink,
  HostOpenButton,
  HostStepList,
  OpenPageButton,
  PromptCopyBlock,
} from "./host-connect-guide";

/** The host's connect steps split across the Configurar / Conectar stages. */
const CONFIGURE_STEP_COUNT = 3;

/**
 * How often the Confirmar step re-checks the live connection while waiting,
 * unless the host passes `pollIntervalMs`.
 */
const POLL_INTERVAL_MS = 3000;

/** A step's continue/back controls (Voltar left, primary next right). */
function StepNav({
  nav,
  onNext,
  nextLabel,
  nextDisabled = false,
  nextTestId,
  copy,
}: {
  nav: GuidedNav;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextTestId?: string;
  copy: McpAiCopy;
}): React.JSX.Element {
  return (
    <Stack direction="row" gap={1} align="center" justify="between">
      <Button variant="ghost" onClick={() => nav.back()} dataTestId="ai-step-back">{copy.flow.back}</Button>
      <Button onClick={onNext} disabled={nextDisabled} dataTestId={nextTestId}>
        {nextLabel}
      </Button>
    </Stack>
  );
}

/** Step 2 — copy the store URL; copying is the action that advances the wizard. */
export function CopyUrlStep({
  nav,
  endpointUrl,
  copy,
}: {
  nav: GuidedNav;
  endpointUrl: string;
  copy: McpAiCopy;
}): React.JSX.Element {
  return (
    <Stack gap={3} dataTestId="ai-copy-step">
      <Box>
        <Text variant="heading" size="sm" as="h2">
          {copy.flow.copyUrlTitle}
        </Text>
        <Text variant="caption" as="p" color="secondary">
          {copy.flow.urlCaption}
        </Text>
      </Box>
      <EndpointCopyBlock copy={copy.connectGuide} flowCopy={copy.flow} endpointUrl={endpointUrl} copied={false} onCopy={() => nav.next()} />
      <Box direction="row">
        <Button variant="ghost" onClick={() => nav.back()} dataTestId="ai-step-back">{copy.flow.back}</Button>
      </Box>
    </Stack>
  );
}

/** Step 3 — open the host's connectors and add + configure the custom connector. */
export function ConfigureStep({
  nav,
  host,
  copy,
}: {
  nav: GuidedNav;
  host: AiHostGuide;
  copy: McpAiCopy;
}): React.JSX.Element {
  // Hosts with no direct link (e.g. Claude Desktop) have nothing to open, so
  // "Próximo" is available immediately; otherwise it unlocks on the open click.
  const [opened, setOpened] = useState(!host.link);
  return (
    <Stack gap={2.5} dataTestId="ai-configure-step">
      <HostConnectHeader copy={copy.connectGuide} host={host} />
      <HostOpenButton host={host} onOpen={() => setOpened(true)} />
      <HostStepList steps={host.steps.slice(0, CONFIGURE_STEP_COUNT)} start={1} />
      <HostDocsLink copy={copy.connectGuide} host={host} />
      <StepNav copy={copy} nav={nav} onNext={() => nav.next()} nextDisabled={!opened} nextTestId="ai-configure-next" />
    </Stack>
  );
}

/**
 * One stage of a host's per-stage configuration (e.g. ChatGPT's "enable
 * developer mode" then "configurar"). Each stage has its OWN deep link — opening
 * it unlocks "Próximo" — and its own instructions.
 */
export function ConfigureStageStep({
  nav,
  host,
  stage,
  copy,
}: {
  nav: GuidedNav;
  host: AiHostGuide;
  stage: AiHostConfigureStage;
  copy: McpAiCopy;
}): React.JSX.Element {
  const [opened, setOpened] = useState(!stage.link);
  return (
    <Stack gap={2.5} dataTestId={`ai-stage-${stage.id}`}>
      <HostConnectHeader copy={copy.connectGuide} host={host} />
      {stage.link && (
        <OpenPageButton
          url={stage.link.url}
          label={stage.link.label}
          onOpen={() => setOpened(true)}
          dataTestId={`ai-stage-link-${stage.id}`}
        />
      )}
      <HostStepList steps={stage.steps} start={1} />
      <HostDocsLink copy={copy.connectGuide} host={host} />
      <StepNav copy={copy}
        nav={nav}
        onNext={() => nav.next()}
        nextDisabled={!opened}
        nextTestId={`ai-stage-next-${stage.id}`}
      />
    </Stack>
  );
}

/** Step 4 — connect: log in, authorize and activate the connector. */
export function ConnectStep({
  nav,
  host,
  connectPrompt,
  copy,
}: {
  nav: GuidedNav;
  host: AiHostGuide;
  connectPrompt: string;
  copy: McpAiCopy;
}): React.JSX.Element {
  return (
    <Stack gap={2.5} dataTestId="ai-connect-step">
      <HostConnectHeader copy={copy.connectGuide} host={host} />
      <HostStepList steps={host.steps.slice(CONFIGURE_STEP_COUNT)} start={CONFIGURE_STEP_COUNT + 1} />
      <PromptCopyBlock flowCopy={copy.flow}
        title={copy.flow.pasteTitle}
        caption={copy.flow.promptCaption}
        message={connectPrompt}
      />
      <HostDocsLink copy={copy.connectGuide} host={host} />
      <StepNav copy={copy} nav={nav} onNext={() => nav.next()} nextLabel={copy.flow.advance} nextTestId="ai-connect-done" />
    </Stack>
  );
}

/**
 * Simplified-flow step (host has a published `pluginUrl`): open the one-click
 * plugin (install + authorize), then paste the prompt asking the assistant to
 * connect. No URL to copy, no manual connector. The next step (Confirmar) waits.
 */
export function InstallStep({
  nav,
  host,
  connectPrompt,
  copy,
}: {
  nav: GuidedNav;
  host: AiHostGuide;
  connectPrompt: string;
  copy: McpAiCopy;
}): React.JSX.Element {
  const [opened, setOpened] = useState(false);
  return (
    <Stack gap={2.5} dataTestId="ai-install-step">
      <HostConnectHeader copy={copy.connectGuide} host={host} />
      <Text variant="body" as="p" color="secondary">
        {copy.flow.installBody}
      </Text>
      {host.pluginUrl && (
        <OpenPageButton
          url={host.pluginUrl}
          label={copy.flow.installAction}
          onOpen={() => setOpened(true)}
          dataTestId="ai-install-open"
        />
      )}
      <PromptCopyBlock flowCopy={copy.flow}
        title={copy.flow.askTitle}
        caption={copy.flow.pasteInstallCaption}
        message={connectPrompt}
      />
      <HostDocsLink copy={copy.connectGuide} host={host} />
      <StepNav copy={copy}
        nav={nav}
        onNext={() => nav.next()}
        nextLabel={copy.flow.advance}
        nextDisabled={!opened}
        nextTestId="ai-install-done"
      />
    </Stack>
  );
}

/**
 * Step 5: auto-detect the live connection. While waiting it polls the server
 * (the sign-in / `announceAiConnection` tool call registers the connection
 * server-side), showing a spinner — the owner never clicks "verify". Completes
 * when the selected host's connection appears.
 */
export function ConfirmStep({
  nav,
  connections,
  hosts,
  onRetest,
  pollIntervalMs = POLL_INTERVAL_MS,
  copy,
}: {
  nav: GuidedNav;
  connections: readonly AiConnection[];
  hosts: readonly AiHostGuide[];
  /** Absent on a device whose host passed none: the step then waits for new `connections`. */
  onRetest: (() => void) | undefined;
  /** The wait's re-check interval — see `AiIntegrationOnboardingProps.pollIntervalMs`. */
  pollIntervalMs?: number | undefined;
  copy: McpAiCopy;
}): React.JSX.Element {
  const selectedHostId = nav.data.selectedHost as string | undefined;
  const connection = connectionForHost(connections, selectedHostId);
  const label = connection?.clientName ?? hostLabel(hosts, selectedHostId);

  // Auto-detect: re-check on an interval until the connection shows up. The
  // interval is cleared as soon as `connection` is non-null (and on unmount).
  useEffect(() => {
    if (connection || !onRetest) return undefined;
    const id = setInterval(() => onRetest(), pollIntervalMs);
    return () => clearInterval(id);
  }, [connection, onRetest, pollIntervalMs]);

  if (connection) {
    return (
      <Stack gap={2} dataTestId="ai-confirm-connected">
        <Stack direction="row" gap={1.5} align="center">
          <GlyphIcon glyph={CheckCircle} size={24} color="success" />
          <Box shrink={1} minWidth={0}>
            <Text variant="body" weight="bold" as="p">
              {copy.flow.connectedTo(label)}
            </Text>
            <Text variant="caption" as="p" color="secondary">
              {activeAgo(connection.lastActiveAt, copy.summary)}
            </Text>
          </Box>
        </Stack>
        <Box direction="row">
          <Button onClick={() => nav.complete({ connectedHost: selectedHostId })}>{copy.flow.finish}</Button>
        </Box>
      </Stack>
    );
  }

  return (
    <Stack gap={2.5} dataTestId="ai-confirm-waiting">
      <Stack direction="row" gap={1.5} align="center">
        <Progress variant="circular" circularSize={22} thickness={4} dataTestId="ai-confirm-spinner" />
        <Box shrink={1} minWidth={0}>
          <Text variant="body" weight="bold" as="p">
            {copy.flow.waitingTitle}
          </Text>
          <Text variant="caption" as="p" color="secondary">
            {copy.flow.waitingBody(label)}
          </Text>
        </Box>
      </Stack>
      <Stack direction="row" gap={1} wrap>
        {onRetest && (
          <Button variant="ghost" size="sm" onClick={() => onRetest()} dataTestId="ai-confirm-retest">
            {copy.flow.testNow}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => nav.back()}>{copy.flow.back}</Button>
      </Stack>
    </Stack>
  );
}
