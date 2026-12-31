"use client";

import { Button } from "@12-apps/ui/form/Button";
import type { IconGlyph } from "@12-apps/ui/icons";
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import LanguageOutlined from "@12-apps/ui/icons/glyphs/LanguageOutlined";
import LockOpenOutlined from "@12-apps/ui/icons/glyphs/LockOpenOutlined";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { useCompact } from "@12-apps/ui/layout/useCompact";
import { InlineText } from "@12-apps/ui/typography/InlineText";
import { Text } from "@12-apps/ui/typography/Text";

import type { AiCapability } from "../guide";
import type { AiCapabilitiesCopy, AiLandingCopy } from "./copy";
import { AiCapabilities } from "./ai-capabilities";
import { useCardRow } from "./card-columns";
import { FeatureBadge, type FeatureBadgeItem } from "./feature-badge";
import { BOLT, VERIFIED_USER } from "./glyphs";

/**
 * The ICONS for the landing's reassurance strip, keyed by the copy's own ids.
 *
 * The package keeps the icons and the host keeps the words: an icon is not
 * copy, and a pack that had to ship React elements could not be a plain data
 * file. An id the map does not know renders without an icon rather than
 * throwing — a host adding a fifth point should get its words on screen.
 */
const TRUST_ICONS: Readonly<Record<string, IconGlyph>> = {
  login: LockOpenOutlined,
  install: BOLT,
  permissions: VERIFIED_USER,
  surface: LanguageOutlined,
};

function trustBadges(trust: AiLandingCopy["trust"]): FeatureBadgeItem[] {
  return trust.map((point) => {
    const glyph = TRUST_ICONS[point.id];
    return {
      icon: glyph && <GlyphIcon glyph={glyph} size={24} color="primary" />,
      label: point.label,
      caption: point.caption,
    };
  });
}

/** The single-column marketing hero: eyebrow + headline + description + CTA. */
function Hero({
  onStart,
  copy,
}: {
  onStart: () => void;
  copy: AiLandingCopy;
}): React.JSX.Element {
  return (
    <Stack gap={2.5} maxWidth="px(680)">
      <Text
        variant="overline"
        size={12}
        lineHeight={1.5}
        weight="bold"
        color="primary"
        tracking={0.1}
        as="div"
      >
        {copy.eyebrow}
      </Text>
      <Text variant="heading" size="xl" weight="bold" as="h1">
        {copy.titleLead}{" "}
        <InlineText color="primary">{copy.titleEmphasis}</InlineText>{" "}
        {copy.titleTail}
      </Text>
      <Text variant="body" color="secondary" as="p">
        {copy.lede}
      </Text>
      <Box pt={1} alignSelf="start">
        <Button onClick={onStart} dataTestId="ai-landing-start">
          {copy.start}
        </Button>
      </Box>
    </Stack>
  );
}

/**
 * Homepage-style marketing landing for the AI integration (shown before the
 * owner starts): a hero, the permission reassurance, a trust/feature strip, and
 * the capability highlights. `onStart` begins the guided flow. `permissionModel`
 * and `capabilities` are REQUIRED host copy — the package ships no default
 * sentence (FUT-760).
 */
export function AiLanding({
  onStart,
  permissionModel,
  capabilities,
  copy,
  capabilitiesCopy,
}: {
  onStart: () => void;
  permissionModel: string;
  capabilities: readonly AiCapability[];
  copy: AiLandingCopy;
  capabilitiesCopy: AiCapabilitiesCopy;
}): React.JSX.Element {
  const columns = useCardRow();
  const narrow = useCompact(900);
  return (
    <Stack gap={6} dataTestId="ai-landing">
      <Hero onStart={onStart} copy={copy} />

      <Stack
        direction="row"
        gap={1.5}
        align="start"
        dataTestId="ai-permission-callout"
        p={2}
        radius={8}
        bg="hover"
        bordered
      >
        <Box direction="row" shrink={0}>
          <GlyphIcon glyph={VERIFIED_USER} size={24} color="success" />
        </Box>
        <Box shrink={1} minWidth={0}>
          <Text variant="body" as="p">
            {permissionModel}
          </Text>
        </Box>
      </Stack>

      <Box p={narrow ? 2.5 : 3} radius={12} bg="hover" bordered>
        <Box columns={columns} gap={3}>
          {trustBadges(copy.trust).map((f) => (
            <FeatureBadge key={f.label} icon={f.icon} label={f.label} caption={f.caption} />
          ))}
        </Box>
      </Box>

      <Box>
        <AiCapabilities capabilities={capabilities} copy={capabilitiesCopy} />
      </Box>
    </Stack>
  );
}
