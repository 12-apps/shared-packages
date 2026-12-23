import * as React from "react";

import { Box } from "../../layout/Box/index.native";
import { Stack } from "../../layout/Stack/index.native";
import { Text } from "../../typography/Text/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { PreviewBoxProps } from "./save-view-preview.base";

export type { PreviewBoxProps } from "./save-view-preview.base";

/** The width of a summary row's label, as the web's 116px column. */
const LABEL_WIDTH = 116;

/** One "label — value" line of the summary. */
function SummaryRow({
  label,
  items,
  testId,
}: {
  label: string;
  items: string[];
  testId: string;
}): React.JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <Box direction="row" gap={1.5} testID={testId}>
      <Box width={LABEL_WIDTH} shrink={0}>
        <Text variant="caption" color="secondary">
          {label}
        </Text>
      </Box>
      <Box flex={1} minWidth={0}>
        <Text variant="caption">{items.join(", ")}</Text>
      </Box>
    </Box>
  );
}

/**
 * The native "what this view guards" summary (FUT-7936): the web's
 * `PreviewBox` on the native `Box`, its ground and border drawn with the
 * colour props (`bg="hover"`, `borderColor="divider"`).
 */
export function PreviewBox({ preview, testIdPrefix }: PreviewBoxProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const empty =
    preview.filters.length === 0 && preview.columns.length === 0 && preview.sort.length === 0;
  return (
    <Box p={1.5} radius="md" bg="hover" bordered borderColor="divider" testID={`${testIdPrefix}-preview`}>
      <Box mb={1}>
        <Text variant="overline" color="secondary" weight="semibold">
          {copy.saveView.previewHeading}
        </Text>
      </Box>
      {empty ? (
        // Saving is still allowed (an operator may be naming the default on
        // purpose), but it should not be a surprise afterwards.
        <Text variant="caption" color="warning" fade={false} testID={`${testIdPrefix}-preview-empty`}>
          {copy.saveView.previewUnchanged}
        </Text>
      ) : (
        <Stack gap={0.75}>
          <SummaryRow label={copy.saveView.previewFilters} items={preview.filters} testId={`${testIdPrefix}-preview-filters`} />
          <SummaryRow label={copy.saveView.previewHiddenColumns} items={preview.columns} testId={`${testIdPrefix}-preview-columns`} />
          <SummaryRow label={copy.saveView.sortRowLabel} items={preview.sort} testId={`${testIdPrefix}-preview-sort`} />
        </Stack>
      )}
    </Box>
  );
}

(PreviewBox as InlineLevel).inlineLevel = false;
