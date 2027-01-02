import type { JSX, ReactNode } from 'react';
import type { TextStyle } from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { ownWords } from '../../../platform/words-around';
import type { UiTheme } from '../../../tokens/theme';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { mutedHere, roleWordHere, statedWord } from '../../../tokens/words-on-fill';
import { Box } from '../../layout/Box/Box.native';
import { Text, textStyle } from '../../typography/Text/Text.native';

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

type RunArgs = Partial<Parameters<typeof textStyle>[1]>;

/**
 * The style a `Text` with these props draws, for the text runs of a mixed value: the runs
 * take it from the same resolver, so they never drift from the part's plain-text `Text`.
 */
const runStyleOf = (theme: UiTheme, args: RunArgs): TextStyle =>
  textStyle(theme, {
    variant: 'body',
    color: 'neutral',
    size: 'md',
    weight: 'normal',
    italic: false,
    underline: false,
    strikethrough: false,
    ...args,
  });

/**
 * A fact or ledger value drawn as the web draws it. Text and nothing else (a string, a
 * number, `<>{3} itens</>`, `['R$ ', '10']`) reads as one sentence in the part's own `Text`
 * (`plainText`). Anything holding an element flows in a wrapping row at the end edge, its
 * text runs grouped into a `Text` (`renderTextChildren`), so two chips sit side by side as
 * inline elements do on the web, and no element is ever nested inside a `Text`.
 */
function ValueCell({
  value,
  asText,
  runStyle,
}: {
  value: ReactNode;
  asText: (text: string) => JSX.Element;
  runStyle: TextStyle;
}): JSX.Element {
  const text = plainText(value);
  if (text !== null) return asText(text);
  return (
    <Box direction="row" wrap justify="end" align="center" gap={0.5} shrink={1} minWidth={0}>
      {renderTextChildren(value, runStyle)}
    </Box>
  );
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
  const theme = useUiTheme();
  return ownWords(
    <Box direction="row" justify="between" gap={2} py={0.25}>
      <Box shrink={0}>
        <Text size={13} color="secondary">
          {label}
        </Text>
      </Box>
      <Box shrink={1} minWidth={0}>
        <ValueCell
          value={value}
          runStyle={runStyleOf(theme, { size: 13 })}
          asText={(text) => (
            <Text size={13} align="end" wrapAnywhere>
              {text}
            </Text>
          )}
        />
      </Box>
    </Box>,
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
  const theme = useUiTheme();
  return ownWords(
    <Box gap={0.25}>
      {lines.map((line) => {
        // Written straight on what lies around the card, a filled `Box` included: a `Text` holds no role's word there.
        const color = line.tone === 'info' ? roleWordHere(theme, theme.palette.info) : mutedHere(theme);
        return (
          <Box key={line.label} direction="row" justify="between" gap={2}>
            <Text size={13} style={{ color }}>
              {line.label}
            </Text>
            <ValueCell
              value={line.value}
              runStyle={{ ...runStyleOf(theme, { size: 13, tabularNums: true }), color }}
              asText={(text) => (
                <Text size={13} style={{ color }} tabularNums>
                  {text}
                </Text>
              )}
            />
          </Box>
        );
      })}
      <Box direction="row" justify="between" gap={2} bordered="top" borderColor="divider" pt={0.5} mt={0.5}>
        <Text weight="bold">{total.label}</Text>
        <ValueCell
          value={total.value}
          runStyle={runStyleOf(theme, { weight: 'bold', tabularNums: true })}
          asText={(text) => (
            <Text weight="bold" tabularNums>
              {text}
            </Text>
          )}
        />
      </Box>
    </Box>,
  );
}
(Ledger as InlineLevel).inlineLevel = false;

/** A heading inside the expanded body, for a section that needs naming. */
export function BodyHeading({ children }: { children: ReactNode }): JSX.Element {
  return ownWords(
    <Box mb={0.5}>
      <Text variant="overline" size={11} weight="bold" tracking={0.4} color="secondary">
        {children}
      </Text>
    </Box>,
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
  const theme = useUiTheme();
  if (items.length === 0) {
    const faded = runStyleOf(theme, { variant: 'caption', size: 13, color: 'secondary' }).color as string;
    return ownWords(
      <Text variant="caption" size={13} style={{ color: statedWord(theme, faded) }}>
        {empty}
      </Text>,
    );
  }
  return ownWords(
    <Box direction="row" wrap gap={0.5}>
      {items.map((item) => (
        <Box key={item} px={0.75} py={0.25} radius="sm" bg="hover">
          <Text size={12} family="mono" color="secondary">
            {item}
          </Text>
        </Box>
      ))}
    </Box>,
  );
}
(TagList as InlineLevel).inlineLevel = false;
