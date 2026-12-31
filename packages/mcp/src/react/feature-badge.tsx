import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";

/** One entry of a landing's trust/feature strip. */
export interface FeatureBadgeItem {
  icon: React.ReactNode;
  label: string;
  caption: string;
}

/**
 * One item of an onboarding landing's trust/feature strip: a paper icon tile
 * (primary-coloured glyph) with a two-line label + caption.
 */
export function FeatureBadge({ icon, label, caption }: FeatureBadgeItem): React.JSX.Element {
  return (
    <Stack direction="row" gap={1.5} align="start">
      <Box
        direction="row"
        align="center"
        justify="center"
        width="px(36)"
        height="px(36)"
        radius={8}
        bg="paper"
        bordered
        shrink={0}
      >
        {icon}
      </Box>
      <Box shrink={1} minWidth={0}>
        <Text variant="body" size="sm" weight="bold" as="p">
          {label}
        </Text>
        <Text variant="caption" color="secondary" as="p">
          {caption}
        </Text>
      </Box>
    </Stack>
  );
}
