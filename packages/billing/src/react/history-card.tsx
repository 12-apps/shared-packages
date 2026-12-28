import { EmptyState } from "@12-apps/ui/data-display/EmptyState";
import { Box } from "@12-apps/ui/layout/Box";
import { Card, CardContent } from "@12-apps/ui/layout/Card";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Heading } from "@12-apps/ui/typography/Heading";
import { Text } from "@12-apps/ui/typography/Text";

import type { HistoryRow, PlanBillingWords } from "./types";

export function HistoryCard({
  history,
  words,
  formatMoney,
  formatDate,
}: {
  history: readonly HistoryRow[];
  words: PlanBillingWords;
  formatMoney(cents: number): string;
  formatDate(date: Date): string;
}) {
  return (
    <Card variant="outlined" dataTestId="billing-history">
      <CardContent>
        <Stack gap={2}>
          <Heading level="h2" size="h6">
            {words.historyTitle}
          </Heading>
          {history.length === 0 ? (
            <EmptyState variant="minimal" title={words.historyEmpty} />
          ) : (
            history.map((row) => (
              <Box
                key={row.id}
                bordered="top"
                borderColor="divider"
                pt={2}
                direction="row"
                align="center"
                justify="between"
                gap={2}
                dataTestId="billing-history-row"
              >
                <Stack gap={0.5} flex={1} minWidth={0}>
                  <Text weight="semibold">{formatDate(row.date)}</Text>
                  <Text size="sm" color="secondary">
                    {words.historyLine(row)}
                  </Text>
                </Stack>
                <Text weight="bold" tabularNums noWrap>
                  {formatMoney(row.amountCents)}
                </Text>
              </Box>
            ))
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
