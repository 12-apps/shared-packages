"use client";

import type { AiHostSelectCopy } from "./copy";

import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import CheckCircle from "@12-apps/ui/icons/glyphs/CheckCircle";
import { Box } from "@12-apps/ui/layout/Box";
import { BoxButton } from "@12-apps/ui/layout/BoxButton";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";

import type { AiHostGuide } from "../guide";
import { HostBrandAvatar } from "./ai-icons";
import { useCardPairs } from "./card-columns";

/** One selectable assistant card (brand mark + name + kind, checked when active). */
function HostCard({
  host,
  active,
  onSelect,
}: {
  host: AiHostGuide;
  active: boolean;
  onSelect: () => void;
}): React.JSX.Element {
  return (
    <Box
      radius={12}
      bordered
      borderWidth={2}
      borderColor={active ? "primary" : "divider"}
      bg={active ? "selected" : "paper"}
      hover={{ borderColor: "primary" }}
      transition="colors"
    >
      <BoxButton
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        dataTestId={`ai-host-card-${host.id}`}
        position="relative"
        direction="row"
        align="center"
        gap={1.5}
        p={2}
        width="100%"
        radius={10}
        bordered
        borderWidth={0}
        bg="transparent"
        cursor="pointer"
      >
        <HostBrandAvatar brand={host.brand} size={40} />
        <Box shrink={1} minWidth={0}>
          <Text variant="body" weight="bold" as="p" align="start" wrapAnywhere>
            {host.label}
          </Text>
          <Text variant="caption" as="p" color="secondary" align="start">
            {host.kind}
          </Text>
        </Box>
        {active && (
          <Box position="absolute" top="px(10)" right="px(10)" direction="row">
            <GlyphIcon glyph={CheckCircle} size="px(20)" color="primary" />
          </Box>
        )}
      </BoxButton>
    </Box>
  );
}

/**
 * Step 1 of the guided AI connect flow: the owner picks a single assistant
 * (Claude.ai, Claude Desktop, ChatGPT, Codex) from a card grid. Picking a card
 * advances straight to the next step — no separate "Próximo" button. Selection
 * is controlled (persisted by the onboarding flow) so a refresh resumes with the
 * same assistant highlighted.
 */
export function HostSelectStep({
  hosts,
  selectedId,
  onSelect,
  copy,
}: {
  hosts: readonly AiHostGuide[];
  selectedId: string | null;
  onSelect: (hostId: string) => void;
  copy: AiHostSelectCopy;
}): React.JSX.Element {
  const columns = useCardPairs();
  return (
    <Stack gap={3} dataTestId="ai-host-select">
      <Box>
        <Text variant="heading" size="sm" as="h2">
          {copy.heading}
        </Text>
        <Text variant="caption" as="p" color="secondary">
          {copy.caption}
        </Text>
      </Box>

      <Box columns={columns} gap={2}>
        {hosts.map((host) => (
          <HostCard
            key={host.id}
            host={host}
            active={host.id === selectedId}
            onSelect={() => onSelect(host.id)}
          />
        ))}
      </Box>
    </Stack>
  );
}
