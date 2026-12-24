/**
 * The DataViews empty state on the native renderer, as the web's
 * (`data-views-empty.tsx`). Two different situations: a search or filter that
 * matched nothing (the table's own copy and a "clear filters" action, so the
 * person is never left at a dead end), and a table that is truly empty (the
 * host's `emptyState`, which knows what the entity is and how to create one).
 */
import type React from "react";

import { Icon } from "../../../icons/Icon.native";
import FilterAltOffRounded from "../../../icons/glyphs/FilterAltOffRounded";
import InboxRounded from "../../../icons/glyphs/InboxRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { DataViewsController } from "./use-data-views-state.core";

export interface DataViewsEmptyProps {
  filtered: boolean;
  onClearFilters: () => void;
  emptyState?: React.ReactNode;
  testIdPrefix: string;
}

export function DataViewsEmpty({
  filtered,
  onClearFilters,
  emptyState,
  testIdPrefix,
}: DataViewsEmptyProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box testID={`${testIdPrefix}-empty${filtered ? "-filtered" : ""}`} align="center" py={8} px={2}>
      <Box p={2} mb={1.5} radius="full" bg="hover">
        <Icon
          glyph={filtered ? FilterAltOffRounded : InboxRounded}
          color="neutral"
          testID={`${testIdPrefix}-empty-icon-${filtered ? "filtered" : "inbox"}`}
        />
      </Box>
      {filtered ? (
        <>
          <Text variant="body" weight="semibold" align="center">
            {copy.grid.emptyFilteredTitle}
          </Text>
          <Box mt={0.5} mb={2} maxWidth={380}>
            <Text variant="caption" color="secondary" fade={false} align="center">
              {copy.grid.emptyFilteredHint}
            </Text>
          </Box>
          {/* The native Button fills its row; its own Box keeps it centred under the hint. */}
          <Box testID={`${testIdPrefix}-empty-clear-slot`}>
            <Button
              variant="outline"
              size="sm"
              color="secondary"
              onClick={onClearFilters}
              dataTestId={`${testIdPrefix}-empty-clear`}
            >
              {copy.grid.emptyFilteredAction}
            </Button>
          </Box>
        </>
      ) : (
        emptyState
      )}
    </Box>
  );
}
(DataViewsEmpty as InlineLevel).inlineLevel = false;

/** The empty state with "filtered" read off the controller: a filter or a search is active. */
export function ShellEmpty<T extends Record<string, unknown>>({
  c,
  emptyState,
  testIdPrefix,
}: {
  c: Pick<DataViewsController<T>, "activeFilterCount" | "state" | "clearFilters">;
  emptyState?: React.ReactNode;
  testIdPrefix: string;
}): React.JSX.Element {
  return (
    <DataViewsEmpty
      filtered={c.activeFilterCount > 0 || c.state.search !== ""}
      onClearFilters={c.clearFilters}
      emptyState={emptyState}
      testIdPrefix={testIdPrefix}
    />
  );
}
(ShellEmpty as InlineLevel).inlineLevel = false;
