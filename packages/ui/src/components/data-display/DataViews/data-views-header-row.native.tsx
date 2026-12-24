/**
 * The grid's own header row on the native renderer, as the web's
 * (`data-views-header-row.tsx`): the page title on the left, the primary page
 * actions on the right, wrapping when they do not fit. Nothing when neither is
 * given, so no table gains a row.
 */
import type React from "react";

import type { InlineLevel } from "../../../platform/inline-level";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

export interface GridHeaderRowProps {
  title?: string;
  headerActions?: React.ReactNode;
  testIdPrefix: string;
}

export function GridHeaderRow({ title, headerActions, testIdPrefix }: GridHeaderRowProps): React.JSX.Element | null {
  if (!title && !headerActions) return null;
  return (
    <Box testID={`${testIdPrefix}-header`} direction="row" align="center" justify="between" gap={2} wrap pb={1.5}>
      {title ? (
        <Text variant="heading" size="lg" accessibilityRole="header" testID={`${testIdPrefix}-title`}>
          {title}
        </Text>
      ) : (
        <Box />
      )}
      {headerActions ? (
        <Box direction="row" align="center" gap={1}>
          {headerActions}
        </Box>
      ) : null}
    </Box>
  );
}
(GridHeaderRow as InlineLevel).inlineLevel = false;
