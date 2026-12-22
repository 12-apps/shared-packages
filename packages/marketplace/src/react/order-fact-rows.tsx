import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { MarketplaceFactRowsCopy } from './order-copy';
import type { MarketplaceFactsWire, MarketplaceOrderRowsWire } from './order-types';
import type { MarketplaceOrderTestIds, MarketplaceWebConfig } from './web-config';

/** A text with words in it, or null: absent, null and blank are all "nothing to show". */
function stated(value: string | null | undefined): string | null {
  const text = value?.trim() ?? '';
  return text === '' ? null : text;
}

/** One line per fact the marketplace stated, in the order they are read. A hidden hand-over code yields no line at all. */
function factLines(facts: MarketplaceOrderRowsWire, copy: MarketplaceFactRowsCopy, testIds: MarketplaceOrderTestIds): { testId: string; text: string }[] {
  const cutlery = facts.needCutlery ?? null;
  const locator = stated(facts.locator);
  const pickup = stated(facts.pickupCode);
  const handover = facts.handoverCode?.display === true ? stated(facts.handoverCode.code) : null;
  return [
    { testId: testIds.cutlery, text: cutlery === null ? null : copy.cutlery(cutlery) },
    { testId: testIds.locator, text: locator === null ? null : copy.locator(locator) },
    { testId: testIds.pickupCode, text: pickup === null ? null : copy.pickupCode(pickup) },
    { testId: testIds.handoverCode, text: handover === null ? null : copy.handoverCode(handover) },
  ].filter((line): line is { testId: string; text: string } => line.text !== null);
}

/**
 * The order's own facts, one row each: the buyer's note as the amber note
 * block staff screens already draw (a rule in the warning role at its left,
 * its lines as the buyer broke them), then cutlery, the locator and the codes
 * as secondary lines. A fact the marketplace did not state draws no row, and
 * with none stated nothing is drawn. Every row wraps whole, a long word too.
 */
export function BoundOrderFacts({ config, facts }: { config: MarketplaceWebConfig; facts: MarketplaceFactsWire | null | undefined }): JSX.Element | null {
  const copy = config.useCopy().order.facts;
  const { testIds } = config.order;
  if (!facts) return null;
  const note = stated(facts.note);
  const lines = factLines(facts, copy, testIds);
  if (note === null && lines.length === 0) return null;
  return (
    <Box direction="column" gap={0.5} minWidth={0} dataTestId={testIds.facts}>
      {note === null ? null : <NoteRow heading={copy.note} note={note} testId={testIds.note} />}
      {lines.map((line) => (
        <Text key={line.testId} variant="body" size="sm" color="secondary" as="p" wrapAnywhere dataTestId={line.testId}>
          {line.text}
        </Text>
      ))}
    </Box>
  );
}

function NoteRow({ heading, note, testId }: { heading: string; note: string; testId: string }): JSX.Element {
  return (
    <Box
      component="section"
      aria-label={heading}
      direction="column"
      gap={0.25}
      px={1.5}
      py={1}
      minWidth={0}
      radius={1}
      bordered="left"
      borderColor="warning"
      borderWidth={3}
      tint={{ color: 'warning', alpha: 0.1 }}
      whiteSpace="pre-line"
      dataTestId={testId}
    >
      <Text variant="body" size="sm" weight="bold" as="h3">
        {heading}
      </Text>
      <Text variant="body" size="sm" as="p" wrapAnywhere dataTestId={`${testId}-text`}>
        {note}
      </Text>
    </Box>
  );
}
