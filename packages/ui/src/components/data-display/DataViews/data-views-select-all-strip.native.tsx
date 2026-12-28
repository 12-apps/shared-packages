/**
 * The select-all for the layouts with no header row (cards, list, board) on the
 * native renderer, as the web's (`data-views-select-all-strip.tsx`): a strip
 * right above the content it selects, with the box (indeterminate when some of
 * the page is selected), a text button and the page's count. The state and the
 * toggle are `pageSelection` (`data-views-select-all.ts`), shared with the web.
 * Nothing for an empty page.
 */
import type React from "react";

import type { InlineLevel } from "../../../platform/inline-level";
import { tapReach } from "../../../platform/tap-reach";
import { Button } from "../../form/Button/index.native";
import { Checkbox } from "../../form/Checkbox/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

import { useDataViewsCopy } from "./data-views-copy-context";
import { pageSelection } from "./data-views-select-all";

/**
 * The small box is 38 px (a 20 px glyph in 9 px of padding), under the shared
 * tap floor (40 px); the box's reach to that floor on each side (1 px today)
 * makes the target the floor without growing the box the strip draws, which
 * stays the web's.
 */
export const SELECT_ALL_BOX_HIT_SLOP = tapReach(20 + 2 * 9);

export interface SelectAllStripProps<T> {
  rows: T[];
  getRowId: (row: T) => string | number;
  selectedIds: Set<string | number>;
  onChange: (next: Set<string | number>) => void;
  testIdPrefix: string;
}

export function SelectAllStrip<T>({
  rows,
  getRowId,
  selectedIds,
  onChange,
  testIdPrefix,
}: SelectAllStripProps<T>): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (rows.length === 0) return null;
  const { all, some, toggled } = pageSelection(rows, getRowId, selectedIds);
  const toggle = (): void => onChange(toggled());
  return (
    <Box
      testID={`${testIdPrefix}-select-all-strip`}
      direction="row"
      align="center"
      // A 320 phone cannot hold the box, the toggle and the count on one line: the count
      // drops below, still to the right, instead of running past the edge.
      wrap
      gap={1}
      mt={1.5}
      px={1}
      py={0.75}
      radius="md"
      bg="hover"
      bordered="bottom"
    >
      <Checkbox
        size="small"
        hitSlop={SELECT_ALL_BOX_HIT_SLOP}
        checked={all}
        indeterminate={some}
        onChange={toggle}
        testID={`${testIdPrefix}-select-all-box`}
        aria-label={copy.selection.selectAllOnPage}
      />
      <Button variant="text" size="sm" color="secondary" onClick={toggle} dataTestId={`${testIdPrefix}-select-all-toggle`}>
        {all ? copy.selection.clearSelection : copy.selection.selectAll}
      </Button>
      {/* "nesta página" is load-bearing: the scope tabs above show whole-query
          totals, so an unqualified count here would read as one. `secondary`,
          not the web's disabled ink, which fails AA on the hover ground. */}
      <Box ml="auto">
        <Text variant="caption" color="secondary" fade={false} noWrap testID={`${testIdPrefix}-select-all-count`}>
          {copy.selection.onThisPage(rows.length)}
        </Text>
      </Box>
    </Box>
  );
}
(SelectAllStrip as InlineLevel).inlineLevel = false;
