import { Box } from "@12-apps/ui/layout/Box";
import { useUiTheme } from "@12-apps/ui/provider";
import { Text } from "@12-apps/ui/typography/Text";

import type { AiCapability } from "../guide";
import type { AiCapabilitiesCopy } from "./copy";
import { CapabilityIcon } from "./ai-icons";
import { useCardRow } from "./card-columns";

/** One marketing card: an icon, a headline and an example prompt (as a bubble). */
function CapabilityCard({ capability }: { capability: AiCapability }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <Box
      dataTestId={`ai-capability-${capability.id}`}
      p={2.5}
      radius={12}
      bordered
      bg="paper"
      transition="lift"
      hover={{ borderColor: "primary", lift: true }}
    >
      <Box
        direction="row"
        align="center"
        justify="center"
        width="px(44)"
        height="px(44)"
        radius={8}
        bg="primary"
        mb={1.5}
      >
        <CapabilityIcon id={capability.id} fontSize={26} color={palette.primary.contrastText} />
      </Box>
      <Text variant="body" weight="bold" as="h3">
        {capability.title}
      </Text>
      <Box
        dataTestId={`ai-capability-prompt-${capability.id}`}
        mt={1}
        px={1.5}
        py={1}
        radius={8}
        corners={{ bottomLeft: 4 }}
        bg="hover"
        bordered
      >
        <Text variant="body" size="sm" as="p" color="secondary">
          {capability.detail}
        </Text>
      </Box>
    </Box>
  );
}

/**
 * Marketing block for the AI integration: a headline + a responsive grid of
 * capability cards. Shown on the onboarding landing (before the owner starts) to
 * sell the feature — "here's what the assistant does for you". `capabilities`
 * and `copy` are REQUIRED host copy — the package ships no default sentence
 * (FUT-760).
 */
export function AiCapabilities({
  capabilities,
  copy,
}: {
  capabilities: readonly AiCapability[];
  copy: AiCapabilitiesCopy;
}): React.JSX.Element {
  const columns = useCardRow();
  return (
    <Box dataTestId="ai-capability-examples" width="100%">
      <Box mb={3}>
        <Text variant="heading" size="sm" as="h2">
          {copy.heading}
        </Text>
        <Box mt={0.5}>
          <Text variant="body" size="sm" as="p" color="secondary">
            {copy.subheading}
          </Text>
        </Box>
      </Box>
      <Box columns={columns} gap={3}>
        {capabilities.map((capability) => (
          <CapabilityCard key={capability.id} capability={capability} />
        ))}
      </Box>
    </Box>
  );
}
