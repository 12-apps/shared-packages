/**
 * EXPORTAR on the native renderer (the web's is `data-views-export.tsx`): the
 * current QUERY, never the rendered page. The menu states the number it is
 * about to export before the tap, and hands the host the same query the grid
 * shows, unpaginated (`exportRequest`, shared with the web).
 */
import * as React from "react";
import { Pressable, View } from "react-native";

import { useDataViewsCopy } from "./data-views-copy-context";
import {
  ALL_FORMATS,
  exportRequest,
  runExport,
  type DataViewExport,
  type DataViewExportFormat,
} from "./data-views-export.core";
import { useStillAnchor } from "./data-views-still-anchor.native";
import type { DataViewQuery } from "./data-views-types";
import { Icon } from "../../../icons/Icon.native";
import DownloadRounded from "../../../icons/glyphs/DownloadRounded";
import KeyboardArrowDownRounded from "../../../icons/glyphs/KeyboardArrowDownRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import { useBreakpointDown } from "../../../provider/use-breakpoint.native";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { MENU_ITEM_MIN_HEIGHT } from "../../navigation/DropdownMenu/DropdownMenu.metrics";
import { Text } from "../../typography/Text/Text.native";
import { Popover } from "../Popover/index.native";

export type { DataViewExport, DataViewExportFormat, DataViewExportRequest } from "./data-views-export.core";

/** The menu's width, in design px; the popover never passes the window. */
const MENU_WIDTH = 260;

export interface DataViewsExportMenuProps {
  config: DataViewExport;
  /** The live query — copied and unpaginated before it reaches the host. */
  query: DataViewQuery;
  /** The unpaginated total, so the label can state what "tudo" means. */
  totalCount: number;
  selectedIds: Array<string | number>;
  columns: { id: string; label: string }[];
  testIdPrefix: string;
  /** Icon only — step 2 of the toolbar's degradation ladder. */
  compact?: boolean;
}

/** The trigger; the Button's own spinner shows while the host's export runs. */
function ExportTrigger({
  busy,
  onOpen,
  testIdPrefix,
  compact,
}: {
  busy: boolean;
  onOpen: () => void;
  testIdPrefix: string;
  compact?: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const narrow = useBreakpointDown("sm");
  return (
    <Button
      variant="outline"
      size="sm"
      color="neutral"
      disabled={busy}
      loading={busy}
      icon={<Icon glyph={DownloadRounded} size="sm" color="inherit" />}
      onClick={onOpen}
      dataTestId={`${testIdPrefix}-export-trigger`}
      aria-label={copy.export.trigger}
    >
      {compact || narrow ? null : copy.export.triggerLabel}
      {compact ? null : <Icon glyph={KeyboardArrowDownRounded} size="sm" color="inherit" />}
    </Button>
  );
}

/** One format row: what it produces, and when to reach for it. */
function FormatRow({
  format,
  onPick,
  testIdPrefix,
}: {
  format: DataViewExportFormat;
  onPick: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Pressable role="button" testID={`${testIdPrefix}-export-${format}`} onPress={onPick}>
      {({ pressed }) => (
        <Box
          px={1.5}
          py={0.5}
          minHeight={MENU_ITEM_MIN_HEIGHT.md}
          justify="center"
          bg={pressed ? "hover" : "transparent"}
        >
          <Text size={13}>{copy.export.formats[format]?.label ?? format}</Text>
          <Text variant="caption" color="secondary" size={11}>
            {copy.export.formats[format]?.hint ?? ""}
          </Text>
        </Box>
      )}
    </Pressable>
  );
}

/** The panel: what is about to be exported, then the formats. */
function ExportPanel({
  formats,
  selectedCount,
  totalCount,
  columnCount,
  onPick,
  failed,
  testIdPrefix,
}: {
  formats: DataViewExportFormat[];
  selectedCount: number;
  totalCount: number;
  columnCount: number;
  onPick: (format: DataViewExportFormat) => void;
  /** The host's last export failed: the panel reopened on its error line. */
  failed: boolean;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box width={MENU_WIDTH} maxWidth="100%" testID={`${testIdPrefix}-export-panel`}>
      <Box px={1.5} py={1} bordered="bottom" borderColor="divider">
        <Text variant="caption" fade={false} testID={`${testIdPrefix}-export-scope`}>
          {copy.export.scopeLine(selectedCount, totalCount)}
        </Text>
        <Text variant="caption" color="secondary">
          {copy.export.visibleColumns(columnCount)}
        </Text>
        {failed ? (
          <Text
            variant="caption"
            color="danger"
            ink="onTint"
            fade={false}
            role="alert"
            testID={`${testIdPrefix}-export-error`}
          >
            {copy.export.failed}
          </Text>
        ) : null}
      </Box>
      {formats.map((format) => (
        <FormatRow key={format} format={format} onPick={() => onPick(format)} testIdPrefix={testIdPrefix} />
      ))}
    </Box>
  );
}

/** The toolbar's Exportar control on the native renderer. */
export function DataViewsExportMenu({
  config,
  query,
  totalCount,
  selectedIds,
  columns,
  testIdPrefix,
  compact,
}: DataViewsExportMenuProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const anchorRef = React.useRef<View>(null);
  const { open, close, popoverProps } = useStillAnchor();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const dismiss = (): void => {
    close();
    setFailed(false);
  };
  const run = async (format: DataViewExportFormat): Promise<void> => {
    dismiss();
    try {
      await runExport(config.onExport, exportRequest(format, query, totalCount, selectedIds, columns), setBusy);
    } catch (error) {
      // The menu reopens on its error line, and the rejection still reaches the host's unhandled-rejection handler.
      setFailed(true);
      if (anchorRef.current) open(anchorRef.current);
      throw error;
    }
  };

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <ExportTrigger
          busy={busy}
          onOpen={() => {
            if (anchorRef.current) open(anchorRef.current);
          }}
          testIdPrefix={testIdPrefix}
          compact={compact}
        />
      </View>
      <Popover
        {...popoverProps}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        onClose={dismiss}
        maxWidth={MENU_WIDTH}
        aria-label={copy.export.trigger}
      >
        <ExportPanel
          formats={config.formats ?? ALL_FORMATS}
          selectedCount={selectedIds.length}
          totalCount={totalCount}
          columnCount={columns.length}
          onPick={(format) => void run(format)}
          failed={failed}
          testIdPrefix={testIdPrefix}
        />
      </Popover>
    </>
  );
}
(DataViewsExportMenu as InlineLevel).inlineLevel = true;
