import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";
import type { ReactNode } from "react";

/** A divided row: what it is about on the left, its amount or button on the right. */
export function Row({
  title,
  detail,
  end,
  dataTestId,
}: {
  title: string;
  detail: string;
  end: ReactNode;
  dataTestId: string;
}) {
  return (
    <Box bordered="top" borderColor="divider" pt={2} direction="row" align="center" justify="between" gap={2} dataTestId={dataTestId}>
      <Stack gap={0.5} flex={1} minWidth={0}>
        <Text weight="semibold">{title}</Text>
        <Text size="sm" color="secondary">
          {detail}
        </Text>
      </Stack>
      {end}
    </Box>
  );
}
