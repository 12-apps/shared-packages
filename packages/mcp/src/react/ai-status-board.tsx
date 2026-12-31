"use client";

import type { AiStatusBoardCopy } from "./copy";

import { ConfirmAction } from "@12-apps/ui/feedback/ConfirmAction";
import { Button } from "@12-apps/ui/form/Button";
import type { IconGlyph } from "@12-apps/ui/icons";
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import CheckCircle from "@12-apps/ui/icons/glyphs/CheckCircle";
import MenuBookOutlined from "@12-apps/ui/icons/glyphs/MenuBookOutlined";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";

import type { AiHostGuide } from "../guide";
import { HostBrandAvatar } from "./ai-icons";
import { useCardPairs } from "./card-columns";
import { ADD_LINK, LINK_OFF } from "./glyphs";

/**
 * Revoke a host's access. Returning a promise holds the confirmation popup in
 * its pending state until the write settles, and a rejection keeps it open
 * carrying the reason — so the owner sees the disconnect finish or fail.
 */
export type DisconnectHandler = (hostId: string) => void | Promise<unknown>;

/** One assistant's connection state. */
export interface HostStatus {
  host: AiHostGuide;
  connected: boolean;
  /** Freeform activity line for a connected host (e.g. "ativo há 3 min"). */
  detail?: string;
}

/** Under this width of its card, a host's controls take a line of their own. */
const CONTROLS_BESIDE = 480;

const actionIcon = (glyph: IconGlyph): React.JSX.Element => <GlyphIcon glyph={glyph} size="px(16)" />;

/**
 * The right-hand side of a CONNECTED box: the green pill, then the two things
 * the pill alone left the owner unable to do.
 *
 * "{copy.instructions}" exists because the setup steps were reachable ONLY from a RED
 * card's "Conectar" — so on an all-green board there was no way to re-read how
 * any of them was connected, which is exactly when someone re-doing the setup on
 * a second machine needs them. It re-enters the same flow that button does.
 *
 * "Desconectar" is only drawn when the app supplies a revoke path: a board with
 * nowhere to send the revoke must not offer a button that does nothing.
 */
function ConnectedControls({
  host,
  onConnect,
  onDisconnect,
  copy,
}: {
  host: AiHostGuide;
  onConnect: (hostId: string) => void;
  onDisconnect?: DisconnectHandler;
  copy: AiStatusBoardCopy;
}): React.JSX.Element {
  return (
    // Wraps rather than squeezing: three controls do not fit a half-width card at every width.
    <Stack direction="row" gap={1} rowGap={0.5} align="center" justify="end" wrap shrink={0} maxWidth="100%">
      <Box px={1} py={0.25} radius={999} bg="success">
        <Text variant="caption" weight="bold" as="span" color="success" ink="onFill">
          {copy.connected}
        </Text>
      </Box>
      <Button
        variant="text"
        size="sm"
        icon={actionIcon(MenuBookOutlined)}
        onClick={() => onConnect(host.id)}
        dataTestId={`ai-status-instructions-${host.id}`}
      >
        {copy.instructions}
      </Button>
      {onDisconnect ? (
        <ConfirmAction
          tone="destructive"
          title={copy.disconnectTitle}
          entityName={host.label}
          description={copy.disconnectBody}
          confirmText={copy.disconnectConfirm}
          cancelText={copy.confirmAction.cancel}
          errorText={copy.disconnectError}
          copy={copy.confirmAction}
          dataTestId={`ai-status-disconnect-confirm-${host.id}`}
          onConfirm={() => onDisconnect(host.id)}
        >
          {(request) => (
            <Button
              variant="outline"
              color="danger"
              size="sm"
              icon={actionIcon(LINK_OFF)}
              onClick={request}
              dataTestId={`ai-status-disconnect-${host.id}`}
            >
              {copy.disconnect}
            </Button>
          )}
        </ConfirmAction>
      ) : null}
    </Stack>
  );
}

/** A single green (connected) / red (to connect) status box for one assistant. */
function StatusBox({
  status,
  onConnect,
  onDisconnect,
  copy,
}: {
  status: HostStatus;
  onConnect: (hostId: string) => void;
  onDisconnect?: DisconnectHandler;
  copy: AiStatusBoardCopy;
}): React.JSX.Element {
  const { host, connected, detail } = status;
  return (
    <Box
      dataTestId={`ai-status-${host.id}`}
      data-connected={connected}
      container="ai-status"
      p={2}
      radius={12}
      bordered
      borderColor={connected ? "success" : "danger"}
      bg="paper"
    >
      <Box
        direction="row"
        align="center"
        justify="end"
        gap={1.5}
        below={{ width: CONTROLS_BESIDE, container: "ai-status", wrap: true }}
      >
        <Box direction="row" align="center" gap={1.5} grow={1} minWidth={0}>
          <HostBrandAvatar brand={host.brand} size={36} />
          <Box shrink={1} grow={1} minWidth={0}>
            <Stack direction="row" gap={0.75} align="center">
              <Box shrink={1} minWidth={0}>
                <Text variant="body" weight="bold" as="p" wrapAnywhere="break-word">
                  {host.label}
                </Text>
              </Box>
              {connected ? <GlyphIcon glyph={CheckCircle} size="px(18)" color="success" /> : null}
            </Stack>
            <Text variant="caption" as="p" color="secondary">
              {connected ? (detail ?? copy.connected) : copy.notConnected}
            </Text>
          </Box>
        </Box>
        {connected ? (
          <ConnectedControls copy={copy} host={host} onConnect={onConnect} onDisconnect={onDisconnect} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            icon={actionIcon(ADD_LINK)}
            onClick={() => onConnect(host.id)}
            dataTestId={`ai-status-connect-${host.id}`}
          >
            {copy.connect}
          </Button>
        )}
      </Box>
    </Box>
  );
}

/**
 * The completed-state status board for the AI integration: every assistant as a
 * box — green when connected, red when still to connect (with a "Conectar"
 * button that re-enters the guided flow for that host). Each connection is
 * attributed to its provider (derived from the OAuth client + confirmed by
 * `announceAiConnection`), so several assistants can show connected at once.
 *
 * A connected box carries two more controls, because the pill it used to show
 * alone was a dead end in both directions: "{copy.instructions}" re-enters the host's
 * setup steps (previously reachable only from a RED card, so an all-green board
 * hid them entirely), and "Desconectar" — when the app passes `onDisconnect` —
 * revokes access, which nothing in the UI could do at all.
 */
export function AiStatusBoard({
  statuses,
  onConnect,
  onDisconnect,
  copy,
}: {
  statuses: readonly HostStatus[];
  onConnect: (hostId: string) => void;
  /** Revoke this host's access. Omit to render a read-only board. */
  onDisconnect?: DisconnectHandler;
  copy: AiStatusBoardCopy;
}): React.JSX.Element {
  const columns = useCardPairs();
  return (
    <Stack gap={2} dataTestId="ai-status-board">
      <Box>
        <Text variant="heading" size="sm" as="h2">
          {copy.boardTitle}
        </Text>
        <Text variant="caption" as="p" color="secondary">
          {copy.boardCaption}
        </Text>
      </Box>
      <Box columns={columns} gap={2}>
        {statuses.map((status) => (
          <StatusBox copy={copy}
            key={status.host.id}
            status={status}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
          />
        ))}
      </Box>
    </Stack>
  );
}
