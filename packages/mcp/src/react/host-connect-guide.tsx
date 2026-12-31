"use client";

import type { AiConnectGuideCopy, AiFlowCopy } from "./copy";
import { useState } from "react";

import { Button } from "@12-apps/ui/form/Button";
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import Check from "@12-apps/ui/icons/glyphs/Check";
import ContentCopyOutlined from "@12-apps/ui/icons/glyphs/ContentCopyOutlined";
import OpenInNew from "@12-apps/ui/icons/glyphs/OpenInNew";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Link } from "@12-apps/ui/navigation/Link";
import { InlineText } from "@12-apps/ui/typography/InlineText";
import { Text } from "@12-apps/ui/typography/Text";
import { copyText } from "@12-apps/ui/utility/copyText";

import type { AiHostGuide } from "../guide";
import { HostBrandAvatar } from "./ai-icons";
import { LIST_WRITES_NUMBERS } from "./device";
import { McpEndpointUrl } from "./mcp-endpoint-url";
import { openPage } from "./open-page";

const copyIcon = (copied: boolean): React.JSX.Element => (
  <GlyphIcon glyph={copied ? Check : ContentCopyOutlined} size="px(18)" />
);

/**
 * A button that opens a page of the assistant's own: a new tab, or the
 * app the system picks. `onOpen` fires on every press, once the page was asked for.
 */
export function OpenPageButton({
  url,
  label,
  onOpen,
  dataTestId,
}: {
  url: string;
  label: string;
  onOpen?: (() => void) | undefined;
  dataTestId: string;
}): React.JSX.Element {
  return (
    // A column caps the button at its own width, so on a phone a long label wraps; a row would let it run off.
    <Box direction="column" align="start">
      <Button
        wrapLabel
        icon={<GlyphIcon glyph={OpenInNew} size="px(16)" />}
        iconPosition="right"
        onClick={() => {
          openPage(url);
          onOpen?.();
        }}
        dataTestId={dataTestId}
      >
        {label}
      </Button>
    </Box>
  );
}

/**
 * The store's MCP endpoint URL with a blue "Copiar" button (the display-only
 * field defers the copy to this button). Controlled: `copied` flips the label to
 * "Copiado" and `onCopy` fires after the clipboard write — the wizard uses it to
 * unlock the "Próximo" button on the Copiar-URL step.
 */
export function EndpointCopyBlock({
  endpointUrl,
  copied,
  onCopy,
  flowCopy,
  copy,
}: {
  endpointUrl: string;
  copied: boolean;
  onCopy: () => void;
  flowCopy: AiFlowCopy;
  copy: AiConnectGuideCopy;
}): React.JSX.Element {
  const handleClick = (): void => {
    void copyText(endpointUrl).catch(() => undefined);
    onCopy();
  };

  return (
    <Box p={2} radius={8} bordered borderColor="primary" bg="hover">
      <Text variant="caption" as="p" weight="bold">
        {copy.urlLabel}
      </Text>
      <Text variant="caption" as="p" color="secondary">
        {copy.urlHint}
      </Text>
      <Box mt={1}>
        <McpEndpointUrl url={endpointUrl} copyable={false} />
      </Box>
      <Box mt={1.5} direction="column" align="start">
        <Button wrapLabel icon={copyIcon(copied)} onClick={handleClick} dataTestId="ai-copy-endpoint">
          {copied ? flowCopy.copied : flowCopy.copyUrl}
        </Button>
      </Box>
    </Box>
  );
}

/**
 * A copyable multi-line message block (preserves line breaks). Used on the
 * Conectar step for the prompt the owner pastes into the assistant so it
 * identifies itself and calls a tool (which registers the connection).
 */
export function PromptCopyBlock({
  title,
  caption,
  message,
  flowCopy,
}: {
  title: string;
  caption: string;
  message: string;
  flowCopy: AiFlowCopy;
}): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleClick = (): void => {
    void copyText(message).catch(() => undefined);
    setCopied(true);
  };

  return (
    <Box p={2} radius={8} bordered borderColor="primary" bg="hover">
      <Text variant="caption" as="p" weight="bold">
        {title}
      </Text>
      <Text variant="caption" as="p" color="secondary">
        {caption}
      </Text>
      <Box mt={1} p={1.5} radius={4} bordered bg="paper">
        <Text variant="body" size="sm" as="p" preserveLines wrapAnywhere="break-word">
          {message}
        </Text>
      </Box>
      <Box mt={1.5} direction="column" align="start">
        <Button wrapLabel icon={copyIcon(copied)} onClick={handleClick} dataTestId="ai-copy-prompt">
          {copied ? flowCopy.copied : flowCopy.copyMessage}
        </Button>
      </Box>
    </Box>
  );
}

/** The brand mark + "Conectar no <host>" header shared by the connect sub-steps. */
export function HostConnectHeader({
  host,
  copy,
}: {
  host: AiHostGuide;
  copy: AiConnectGuideCopy;
}): React.JSX.Element {
  return (
    <Stack direction="row" gap={1.5} align="center">
      <HostBrandAvatar brand={host.brand} size={36} />
      <Box shrink={1} minWidth={0}>
        <Text variant="heading" size="sm" as="h3">
          {copy.connectOn(host.label)}
        </Text>
      </Box>
    </Stack>
  );
}

/**
 * The primary direct-link button to a host's connector settings (nothing when it
 * has none). `onOpen` fires after the link opens so the Configurar step can
 * unlock its "Próximo" only once the owner has actually gone to the connectors.
 */
export function HostOpenButton({
  host,
  onOpen,
}: {
  host: AiHostGuide;
  onOpen?: () => void;
}): React.JSX.Element | null {
  if (!host.link) return null;
  return (
    <OpenPageButton
      url={host.link.url}
      label={host.link.label}
      onOpen={onOpen}
      dataTestId={`ai-host-link-${host.id}`}
    />
  );
}

/** A "Para mais informações" reference to the host's official connector docs. */
export function HostDocsLink({ host,
  copy,
}: { host: AiHostGuide;
  copy: AiConnectGuideCopy;}): React.JSX.Element | null {
  if (!host.docs) return null;
  return (
    <Text variant="caption" as="p" color="secondary">
      {copy.moreInfo}{" "}
      <Link external underline to={host.docs.url} minTapHeight={40} dataTestId={`ai-host-docs-${host.id}`}>
        <InlineText size="xs">{host.docs.label}</InlineText>
      </Link>
      .
    </Text>
  );
}

/**
 * A numbered slice of a host's connect steps. `start` keeps the numbering
 * continuous when the steps are split across wizard stages (e.g. the Conectar
 * stage continues at 4 after Configurar showed 1–3).
 */
export function HostStepList({
  steps,
  start = 1,
}: {
  steps: readonly string[];
  start?: number;
}): React.JSX.Element {
  if (!LIST_WRITES_NUMBERS) {
    return (
      <Stack gap={1} pb={1}>
        {steps.map((step, index) => (
          <Box key={index} direction="row" gap={1}>
            <Text variant="body">{`${start + index}.`}</Text>
            <Box flex={1} minWidth={0}>
              <Text variant="body">{step}</Text>
            </Box>
          </Box>
        ))}
      </Stack>
    );
  }
  return (
    <Box component="ol" start={start} m={0} pl={3}>
      {steps.map((step, index) => (
        <Box component="li" key={index} mb={1}>
          <Text variant="body" as="span">
            {step}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
