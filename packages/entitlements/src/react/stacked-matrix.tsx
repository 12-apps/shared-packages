/**
 * The comparison where a table cannot fit: each feature's label on its own
 * full-width line, and under it ONE line of tiers, each cell its mark (or
 * ceiling) over the tier's name.
 *
 * A table at 320 px gave the label column ~35% of the card, and a label like
 * "Atendente de chat com IA" stood one word per line. Stacked, the label gets
 * the whole width and the tiers share the line beneath it in equal columns —
 * three, four or five fit at 320 px, because a cell holds only a mark and a
 * short name.
 *
 * The tier names head the columns once and repeat small under each mark, so
 * a row reads on its own after a scroll. The tenant's own tier and the
 * offered tier are worded in a legend line ABOVE the columns (text, never
 * colour alone): a badge over a column a fifth of 260 px wide would have to
 * break "Recomendado" mid-word.
 */
import type { JSX, ReactNode } from 'react';

import { Box, type BoxProps } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { ComparisonTier } from '../plan-wire';
import { CellValue, CurrentTierLine, SectionTitle, type TierBadges } from './comparison-matrix';
import type { MatrixRow, MatrixSection } from './comparison-rows';
import type { ComparisonTableCopy } from './copy';

/**
 * Equal shares of the row, but never narrower than a column's longest word:
 * a tier name wraps between words and is never broken inside one. Five tiers
 * with real names fit 320 px this way; past that, the frame scrolls.
 */
function tierTracks(count: number): NonNullable<BoxProps['columns']> {
  return Array.from({ length: count }, () => ({ min: 'min-content', max: '1fr' }) as const);
}

/** The tenant's own tier is shaded where its badge is worded. */
function shade(tier: ComparisonTier, badges: TierBadges): 'hover' | 'transparent' {
  return tier.current && badges.currentLabel !== null ? 'hover' : 'transparent';
}

/**
 * A line of words no wider than the frame's visible part. Where many tiers make
 * the rows wider than the frame, the words still wrap in view, before any
 * scroll; a frame that holds its rows is that wide already.
 */
function InView({ width, children }: { width: number | null; children: ReactNode }): JSX.Element {
  return <Box {...(width === null ? {} : { maxWidth: `px(${width})` })}>{children}</Box>;
}

/** One legend entry: the badge's word, then the tier's name. */
function LegendItem({
  text,
  tier,
  testId,
}: {
  text: string;
  tier: ComparisonTier;
  testId: string;
}): JSX.Element {
  return (
    // One text, so a long name wraps inside the frame on a device too.
    <Box shrink={1} minWidth={0}>
      <Text size="xs" wrapAnywhere>
        <Text size="xs" weight="bold" dataTestId={testId}>
          {text}
        </Text>
        {`: ${tier.name}`}
      </Text>
    </Box>
  );
}

function StackedLegend({
  tiers,
  badges,
}: {
  tiers: ComparisonTier[];
  badges: TierBadges;
}): JSX.Element | null {
  const current = tiers.find((tier) => tier.current);
  const offered = tiers.find((tier) => !tier.current && tier.key === badges.offeredKey);
  const items = [
    { text: badges.currentLabel, tier: current, testId: 'plan-matrix-current' },
    { text: badges.offeredLabel, tier: offered, testId: 'plan-matrix-offered' },
  ].filter(
    (item): item is { text: string; tier: ComparisonTier; testId: string } =>
      item.text !== null && item.tier !== undefined,
  );
  if (items.length === 0) return null;
  return (
    // One sentence, not two labels: two words spaced like headers read as the
    // columns below them, one off ("Seu plano Pro" over Gratuito, FUT-5062).
    <Box direction="row" wrap columnGap={1} rowGap={0.5} px={1} pt={1} pb={0.5}>
      {items.map((item, index) => (
        // The dot travels with the entry it introduces, so a wrap never leaves it hanging.
        <Box key={item.testId} direction="row" columnGap={1} align="baseline" shrink={1} minWidth={0}>
          {index > 0 ? (
            <Text size="xs" aria-hidden>
              ·
            </Text>
          ) : null}
          <LegendItem {...item} />
        </Box>
      ))}
    </Box>
  );
}

function StackedHead({
  tiers,
  badges,
}: {
  tiers: ComparisonTier[];
  badges: TierBadges;
}): JSX.Element {
  return (
    <Box columns={tierTracks(tiers.length)} bordered="bottom" borderWidth={2}>
      {tiers.map((tier) => (
        <Box
          key={tier.key}
          position="relative"
          py={1.25}
          px={0.25}
          bg={shade(tier, badges)}
          data-current={tier.current ? 'true' : undefined}
          dataTestId={`plan-matrix-tier-${tier.key}`}
        >
          <Text align="center" size="xs" weight="bold">
            {tier.name}
          </Text>
          {tier.current ? <CurrentTierLine /> : null}
        </Box>
      ))}
    </Box>
  );
}

function StackedRow({
  row,
  tiers,
  copy,
  badges,
  visibleWidth,
}: {
  row: MatrixRow;
  tiers: ComparisonTier[];
  copy: ComparisonTableCopy;
  badges: TierBadges;
  visibleWidth: number | null;
}): JSX.Element {
  return (
    <Box bordered="bottom" dataTestId="plan-matrix-row">
      <InView width={visibleWidth}>
        <Box px={1} pt={1} pb={0.5}>
          <Text align="start" size="sm" wrapAnywhere dataTestId="plan-matrix-label">
            {row.label}
          </Text>
        </Box>
      </InView>
      <Box columns={tierTracks(tiers.length)}>
        {tiers.map((tier) => (
          <Box key={tier.key} py={0.75} px={0.25} bg={shade(tier, badges)}>
            <CellValue line={row.cells.get(tier.key)} copy={copy} size="xs" />
            <Text align="center" size="xs" color="secondary">
              {tier.name}
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export function StackedMatrix({
  tiers,
  sections,
  copy,
  badges,
  sectionTitles,
  visibleWidth,
}: {
  tiers: ComparisonTier[];
  sections: MatrixSection[];
  copy: ComparisonTableCopy;
  badges: TierBadges;
  sectionTitles: boolean;
  /** How much of the rows the frame shows at once, in px; null while unmeasured. */
  visibleWidth: number | null;
}): JSX.Element {
  return (
    <Box dataTestId="plan-compare-stacked">
      <InView width={visibleWidth}>
        <StackedLegend tiers={tiers} badges={badges} />
      </InView>
      <StackedHead tiers={tiers} badges={badges} />
      {sections.map((section) => (
        <Box key={section.title}>
          {sectionTitles ? (
            <Box bg="hover">
              <InView width={visibleWidth}>
                <Box px={1} py={1}>
                  <SectionTitle title={section.title} />
                </Box>
              </InView>
            </Box>
          ) : null}
          {section.rows.map((row) => (
            <StackedRow
              key={row.id}
              row={row}
              tiers={tiers}
              copy={copy}
              badges={badges}
              visibleWidth={visibleWidth}
            />
          ))}
        </Box>
      ))}
    </Box>
  );
}
