import type { IconGlyph } from "@12-apps/ui/icons";
import { GlyphIcon } from "@12-apps/ui/icons/GlyphIcon";
import Category from "@12-apps/ui/icons/glyphs/Category";
import Inventory2 from "@12-apps/ui/icons/glyphs/Inventory2";
import ReceiptLong from "@12-apps/ui/icons/glyphs/ReceiptLong";
import { Box } from "@12-apps/ui/layout/Box";

import type { AiHostBrand } from "../guide";
import { DISC, HUB, QUERY_STATS, SPARKLE } from "./glyphs";

/**
 * Brand accents for the host avatars. These are deliberately hardcoded (not
 * theme tokens): they are BRAND marks whose recognizability depends on the
 * vendor's own accent colour, so the "always semantic colours" rule doesn't
 * apply here. The glyphs are simple, original stand-ins — not the vendors'
 * proprietary logo artwork.
 */
const BRAND: Record<AiHostBrand, { bg: string; glyph: IconGlyph; label: string }> = {
  claude: { bg: "#D97757", glyph: SPARKLE, label: "Claude (Anthropic)" },
  openai: { bg: "#10A37F", glyph: HUB, label: "OpenAI" },
};

/** A round brand chip: the vendor accent + a simple glyph. */
export function HostBrandAvatar({
  brand,
  size = 40,
}: {
  brand: AiHostBrand;
  size?: number;
}): React.JSX.Element {
  const { bg, glyph, label } = BRAND[brand];
  return (
    <Box position="relative" direction="row" align="center" justify="center" width={`px(${size})`} height={`px(${size})`} shrink={0}>
      <Box position="absolute" inset={0} direction="row">
        <GlyphIcon glyph={DISC} size={`px(${size})`} color={bg} label={label} hoverTitle={false} />
      </Box>
      <Box position="relative" direction="row">
        <GlyphIcon glyph={glyph} size={`px(${size * 0.55})`} color="#fff" />
      </Box>
    </Box>
  );
}

const CAPABILITY_GLYPH: Record<string, IconGlyph> = {
  orders: ReceiptLong,
  inventory: Inventory2,
  catalog: Category,
  sales: QUERY_STATS,
};

/** The icon for a capability card, by capability id (falls back to a sparkle), in the ink of the text around it. */
export function CapabilityIcon({
  id,
  fontSize = 24,
  color,
}: {
  id: string;
  fontSize?: number;
  /** The colour it draws. @default the ink of the text around it. */
  color?: string;
}): React.JSX.Element {
  return (
    <GlyphIcon
      glyph={CAPABILITY_GLYPH[id] ?? SPARKLE}
      size={`px(${fontSize})`}
      {...(color !== undefined && { color })}
    />
  );
}
