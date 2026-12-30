/**
 * The comparison matrix — tiers across, rows down — as ONE renderer shared by
 * the plan page's full table (`ComparisonTable`) and a screen's own plan
 * comparison (`PlanCompareDialog`). Two surfaces, one matrix: the moment they
 * drew their own, they would start disagreeing about what a cell means.
 *
 * ## Every word here is the host's, including the cells
 *
 * Rows and labels come from the payload. The two MARKS do not — a card's tick
 * sits beside a label that carries the meaning, but a matrix cell has no text
 * of its own, so ✓ and − are the cell's only reading and each needs a word.
 * They are required copy (`comparisonTable.included` / `.excluded`) rather
 * than a glyph this package words itself.
 *
 * ## The row set is built from the union, not from the first tier
 *
 * The host's builder emits the same sections in the same order for every tier
 * — that shape is what makes the comparison legible in the first place — but
 * this reads the union anyway and renders a missing cell as excluded. A host
 * whose tiers disagree gets a table with a hole in it, which is honest; the
 * alternative silently drops whatever the first tier happens not to have.
 *
 * ## Two densities
 *
 * `full` is the plan page's: a label column held at the edge and roomy tier
 * columns that scroll sideways under it on a phone. `compact` is a dialog's
 * table: a 160 px label floor and 88 px tier columns, used only where the
 * dialog MEASURED room for them (`matrixLayoutFor`); narrower than that, the
 * dialog stacks instead (`StackedMatrix`). Tier names wrap at word breaks and
 * a long label word breaks anywhere rather than widening its column.
 *
 * `@12-apps/ui`'s `Table` draws it, on the web and on a device: the row and
 * column headers a screen reader names a cell by, the sections, the shaded
 * column and the held label column are the library's.
 *
 * Above the tier names, two optional words: the tenant's own tier
 * (`currentLabel`) and the tier the caller is offering (`offeredLabel`) —
 * text, never colour alone.
 */
import type { JSX } from 'react';

import { Table, type ColumnConfig } from '@12-apps/ui/data-display/Table';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { ComparisonLine, ComparisonTier } from '../plan-wire';
import type { MatrixRow, MatrixSection } from './comparison-rows';
import type { ComparisonTableCopy } from './copy';
import { IncludedMark } from './marks';

type MatrixDensity = 'full' | 'compact';

interface MatrixStyle {
  /** The room beside a tier's name, in the theme's spacing unit. */
  headPx: number;
  labelMinWidth: number;
  tierMinWidth: number;
  /**
   * Whether the `Table` holds the floors itself. Its floors grow with the
   * text, which a table that scrolls has room for and a dialog's does not.
   */
  scrolls: boolean;
  detailSize: 'xs' | 'sm';
}

/** The compact table's floors — what `matrixLayoutFor` budgets against. */
export const COMPACT_LABEL_MIN_PX = 160;
export const COMPACT_TIER_MIN_PX = 88;

/** The full table's label floor, what `fullMatrixLayoutFor` asks the held column to have. */
export const FULL_LABEL_MIN_PX = 220;

const STYLES: Record<MatrixDensity, MatrixStyle> = {
  // Held so the row label survives the horizontal scroll a five-column
  // table needs on anything narrower than a laptop.
  full: {
    headPx: 1.5,
    labelMinWidth: FULL_LABEL_MIN_PX,
    tierMinWidth: 110,
    scrolls: true,
    detailSize: 'sm',
  },
  compact: {
    headPx: 1,
    labelMinWidth: COMPACT_LABEL_MIN_PX,
    tierMinWidth: COMPACT_TIER_MIN_PX,
    scrolls: false,
    detailSize: 'xs',
  },
};

/** What a cell says: its mark, or the ceiling it prints. Shared with the stacked layout. */
export function CellValue({
  line,
  copy,
  size,
}: {
  line: ComparisonLine | undefined;
  copy: ComparisonTableCopy;
  size: 'xs' | 'sm';
}): JSX.Element {
  const included = line?.included ?? false;
  const detail = included ? line?.detail ?? null : null;
  // A ceiling PRINTS rather than ticking: "até 100" against "até 20" is the
  // whole reason a row exists, and two identical ✓ marks would hide it.
  if (detail !== null) {
    return (
      <Text size={size} align="center">
        {detail}
      </Text>
    );
  }
  return (
    <Box direction="row" justify="center">
      <IncludedMark included={included} label={included ? copy.included : copy.excluded} />
    </Box>
  );
}

/** The words over the tier names: whose tier it is, and which one is offered. */
export interface TierBadges {
  currentLabel: string | null;
  offeredKey: string | null;
  offeredLabel: string | null;
}

export const NO_BADGES: TierBadges = { currentLabel: null, offeredKey: null, offeredLabel: null };

/** The badge a tier wears, if any — its own tier wins over being offered. */
function badgeFor(tier: ComparisonTier, badges: TierBadges): string | null {
  if (tier.current) return badges.currentLabel;
  return tier.key === badges.offeredKey ? badges.offeredLabel : null;
}

/**
 * The brand's line under the tenant's own tier. It lies ON the head's 2 px
 * rule, just below the box it is placed in, at any text size: both are px.
 * Its parent is `position="relative"` and ends where the rule begins.
 */
export function CurrentTierLine(): JSX.Element {
  return (
    <Box
      position="absolute"
      left={0}
      right={0}
      bottom="px(-2)"
      bordered="bottom"
      borderWidth={2}
      borderColor="primary"
    />
  );
}

/** The compact `Table`'s own cell padding, which the head covers so its line spans the column. */
const CELL_PX = 1.5;
const CELL_PY = 0.75;
const SPACING_PX = 8;

/** The floor a dialog's column hands the `Table`: none, since its header box holds it in px. */
const NO_FLOOR = 1;

/** What a row's content is at least, so a one-line row is 41 px tall and not the `Table`'s 36. */
const ROW_MIN_HEIGHT = 28;

function TierHead({
  tier,
  style,
  badge,
}: {
  tier: ComparisonTier;
  style: MatrixStyle;
  badge: string | null;
}): JSX.Element {
  return (
    <Box
      position="relative"
      mx={-CELL_PX}
      px={style.headPx}
      minWidth={`px(${style.tierMinWidth})`}
      gap={0.25}
      pt={0.5}
      mb={-CELL_PY}
      pb={CELL_PY + 0.25}
      data-current={tier.current ? 'true' : undefined}
      dataTestId={`plan-matrix-tier-${tier.key}`}
    >
      {/* Default (body) ink, not the brand colour: the brand primary on the
          shaded column measured 4.49:1, under AA, and a brand colour is the
          host's to pick, so it cannot be what the reading depends on. */}
      {badge === null ? null : (
        <Text
          align="center"
          size="xs"
          weight="bold"
          dataTestId={tier.current ? 'plan-matrix-current' : 'plan-matrix-offered'}
        >
          {badge}
        </Text>
      )}
      <Text align="center" size="sm" weight="bold">
        {tier.name}
      </Text>
      {tier.current ? <CurrentTierLine /> : null}
    </Box>
  );
}

/** A tier's column. Its key is prefixed, so no tier the host names can pose as the label's column. */
const tierColumnKey = (tierKey: string): string => `tier:${tierKey}`;

function tierColumn(
  tier: ComparisonTier,
  style: MatrixStyle,
  copy: ComparisonTableCopy,
  badges: TierBadges,
): ColumnConfig {
  const badge = badgeFor(tier, badges);
  return {
    key: tierColumnKey(tier.key),
    // A drawn header is read by its column's label, so the badge is in it.
    label: badge === null ? tier.name : `${badge} ${tier.name}`,
    header: <TierHead tier={tier} style={style} badge={badge} />,
    headerVerticalAlign: 'bottom',
    verticalAlign: 'middle',
    align: 'center',
    minWidth: style.scrolls ? style.tierMinWidth : NO_FLOOR,
    shaded: tier.current && badges.currentLabel !== null,
    render: (line) => (
      <CellValue
        line={line as ComparisonLine | undefined}
        copy={copy}
        size={style.detailSize}
      />
    ),
  };
}

function labelColumn(style: MatrixStyle, copy: ComparisonTableCopy): ColumnConfig {
  // The label sits as far in as a tier's name does.
  const inset = style.headPx - CELL_PX;
  return {
    key: 'feature',
    label: copy.featureColumn,
    rowHeader: true,
    header: (
      <Box
        mx={inset}
        pb={0.25}
        {...(style.scrolls
          ? {}
          : { minWidth: `px(${style.labelMinWidth - 2 * style.headPx * SPACING_PX})` })}
      >
        <Text align="start" size="xs" weight="bold" color="secondary">
          {copy.featureColumn}
        </Text>
      </Box>
    ),
    headerVerticalAlign: 'bottom',
    verticalAlign: 'middle',
    minWidth: style.scrolls ? style.labelMinWidth : NO_FLOOR,
    // In a dialog one long word breaks rather than widen the label column; a
    // table that scrolls keeps its words whole.
    render: (label) => (
      <Box mx={inset} minHeight={ROW_MIN_HEIGHT} justify="center">
        <Text align="start" size="sm" wrapAnywhere={!style.scrolls}>
          {String(label)}
        </Text>
      </Box>
    ),
  };
}

function rowData(row: MatrixRow): Record<string, unknown> {
  const cells = [...row.cells].map(([tierKey, line]) => [tierColumnKey(tierKey), line]);
  return { ...Object.fromEntries(cells), id: row.id, feature: row.label };
}

interface ComparisonMatrixProps {
  tiers: ComparisonTier[];
  /** Built by the caller (`buildMatrix`) so it can decide on emptiness first. */
  sections: MatrixSection[];
  copy: ComparisonTableCopy;
  density?: MatrixDensity;
  /**
   * The words over the tenant's own tier and the offered tier. With a
   * `currentLabel`, the tenant's column is also shaded down its length.
   */
  badges?: TierBadges;
  /** Section heading rows. A dialog showing one section drops them. */
  sectionTitles?: boolean;
  dataTestId?: string;
}

/** The table itself, which scrolls sideways in its own frame; the border round it is the caller's. */
export function ComparisonMatrix({
  tiers,
  sections,
  copy,
  density = 'full',
  badges = NO_BADGES,
  sectionTitles = true,
  dataTestId,
}: ComparisonMatrixProps): JSX.Element {
  const style = STYLES[density];
  return (
    <Table
      variant="plain"
      density="compact"
      // Never drawn: every caller holds back a matrix with no rows.
      emptyText=""
      columns={[
        labelColumn(style, copy),
        ...tiers.map((tier) => tierColumn(tier, style, copy, badges)),
      ]}
      sections={sections.map((section) => ({
        key: section.title,
        ...(sectionTitles ? { title: <TableSectionTitle title={section.title} /> } : {}),
        data: section.rows.map(rowData),
      }))}
      rowTestId={() => 'plan-matrix-row'}
      {...(style.scrolls ? { fixedColumns: { left: 1 } } : {})}
      {...(dataTestId === undefined ? {} : { 'data-testid': dataTestId })}
    />
  );
}

/** A section's heading, over the rows it names. */
export function SectionTitle({ title }: { title: string }): JSX.Element {
  return (
    <Text align="start" size="xs" weight="bold" color="secondary">
      {title.toUpperCase()}
    </Text>
  );
}

/** The same heading at the height of the table's own rows. */
function TableSectionTitle({ title }: { title: string }): JSX.Element {
  return (
    <Box minHeight={ROW_MIN_HEIGHT} justify="center">
      <SectionTitle title={title} />
    </Box>
  );
}
