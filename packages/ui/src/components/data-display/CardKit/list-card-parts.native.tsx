import type { JSX, ReactNode } from 'react';

import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import type { CardFactProps, CardLedgerLine } from './CardKit.types';

/**
 * THE SHARED FURNITURE OF AN EXPANDED LIST-CARD BODY, on native (see
 * `./list-card-parts.tsx` for why these shapes live here). The same five parts,
 * on `Box` and `Text`: no colour is written by hand, each ink is a `Text` role.
 * Where the web reads `text.disabled` (a body heading, an empty run) native
 * draws the secondary ink (a faded caption for the empty run; NATIVE-NOTES).
 */

/** The container the detail split folds by: two columns from `md` (900) up, one under it. */
const DETAIL_COLUMNS_FOLD = 900;

/**
 * A value drawn as the web draws it: a string or a number in the given `Text`,
 * an element as given, never nested inside a `Text` (where it would take the
 * text's size and alignment). The `FactList` precedent (`FactList.native.tsx`).
 */
function textOrAsGiven(value: ReactNode, asText: (text: string | number) => JSX.Element): ReactNode {
  return typeof value === 'string' || typeof value === 'number' ? asText(value) : value;
}

/**
 * The expanded body's two-column split: detail on the left, a ledger right; one column on a phone.
 * A slot is a `ReactNode`, as on the web: its bare strings and numbers are grouped into a body
 * `Text` (`renderTextChildren`), because React Native throws on text outside one.
 */
export function DetailColumns({ left, right }: { left: ReactNode; right: ReactNode }): JSX.Element {
  const theme = useUiTheme();
  const body = { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary };
  return (
    <Box container="card-detail-columns">
      <Box columns={2} gap={3} below={{ width: DETAIL_COLUMNS_FOLD, container: 'card-detail-columns', columns: 1 }}>
        <Box minWidth={0}>{renderTextChildren(left, body)}</Box>
        <Box minWidth={0}>{renderTextChildren(right, body)}</Box>
      </Box>
    </Box>
  );
}
(DetailColumns as InlineLevel).inlineLevel = false;

/** One labelled fact inside an expanded body: the label left, its value right. */
export function Fact({ label, value }: CardFactProps): JSX.Element {
  return (
    <Box direction="row" justify="between" gap={2} py={0.25}>
      <Box shrink={0}>
        <Text size={13} color="secondary">
          {label}
        </Text>
      </Box>
      <Box shrink={1} minWidth={0} align="end">
        {textOrAsGiven(value, (text) => (
          <Text size={13} align="end" wrapAnywhere>
            {text}
          </Text>
        ))}
      </Box>
    </Box>
  );
}
(Fact as InlineLevel).inlineLevel = false;

/** A money ledger: rows of label/amount, then a ruled total. The figures arrive formatted. */
export function Ledger({
  lines,
  total,
}: {
  lines: CardLedgerLine[];
  total: { label: string; value: ReactNode };
}): JSX.Element {
  return (
    <Box gap={0.25}>
      {lines.map((line) => {
        const color = line.tone === 'info' ? 'info' : 'secondary';
        return (
          <Box key={line.label} direction="row" justify="between" gap={2}>
            <Text size={13} color={color}>
              {line.label}
            </Text>
            {textOrAsGiven(line.value, (text) => (
              <Text size={13} color={color} tabularNums>
                {text}
              </Text>
            ))}
          </Box>
        );
      })}
      <Box direction="row" justify="between" gap={2} bordered="top" borderColor="divider" pt={0.5} mt={0.5}>
        <Text weight="bold">{total.label}</Text>
        {textOrAsGiven(total.value, (text) => (
          <Text weight="bold" tabularNums>
            {text}
          </Text>
        ))}
      </Box>
    </Box>
  );
}
(Ledger as InlineLevel).inlineLevel = false;

/** A heading inside the expanded body, for a section that needs naming. */
export function BodyHeading({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Box mb={0.5}>
      <Text variant="overline" size={11} weight="bold" tracking={0.4} color="secondary">
        {children}
      </Text>
    </Box>
  );
}
(BodyHeading as InlineLevel).inlineLevel = false;

/** A wrapping run of small items: permission names, role names, target ids. */
export function TagList({
  items,
  empty,
}: {
  items: readonly string[];
  /** What to show for an empty run: the consumer's sentence, no default. */
  empty: string;
}): JSX.Element {
  if (items.length === 0) {
    return (
      <Text variant="caption" size={13} color="secondary">
        {empty}
      </Text>
    );
  }
  return (
    <Box direction="row" wrap gap={0.5}>
      {items.map((item) => (
        <Box key={item} px={0.75} py={0.25} radius="sm" bg="hover">
          <Text size={12} family="mono" color="secondary">
            {item}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
(TagList as InlineLevel).inlineLevel = false;
