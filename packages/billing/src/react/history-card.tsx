import { Chip } from "@12-apps/ui/data-display/Chip";
import { EmptyState } from "@12-apps/ui/data-display/EmptyState";
import { Button } from "@12-apps/ui/form/Button";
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
            history.map((row) => <HistoryLine key={row.id} row={row} words={words} formatMoney={formatMoney} formatDate={formatDate} />)
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * One charge: the date and the host's line, the amount, then the row's chip and
 * button when it has them. The words, amount and chip keep their room; the
 * button wraps under them when the row is too narrow for it, so the amount is
 * never squeezed and the line never breaks a word per line.
 */
function HistoryLine({
  row,
  words,
  formatMoney,
  formatDate,
}: {
  row: HistoryRow;
  words: PlanBillingWords;
  formatMoney(cents: number): string;
  formatDate(date: Date): string;
}) {
  return (
    <Box bordered="top" borderColor="divider" pt={2} direction="row" wrap align="center" justify="end" gap={2} dataTestId="billing-history-row">
      <Box direction="row" align="center" justify="between" gap={2} grow={1} shrink={1} basis={224} minWidth={0}>
        <Stack gap={0.5} flex={1} minWidth={0}>
          <Text weight="semibold">{formatDate(row.date)}</Text>
          <Text size="sm" color="secondary">
            {words.historyLine(row)}
          </Text>
        </Stack>
        <Stack gap={0.5} align="end">
          <Text weight="bold" tabularNums noWrap>
            {formatMoney(row.amountCents)}
          </Text>
          {row.badge ? <Chip label={row.badge.label} color={row.badge.tone} variant="soft" size="sm" dataTestId="billing-history-badge" /> : null}
        </Stack>
      </Box>
      {row.action ? (
        <Button variant="outline" size="sm" onClick={row.action.onAction} dataTestId="billing-history-action">
          {row.action.label}
        </Button>
      ) : null}
    </Box>
  );
}
