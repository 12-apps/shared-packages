"use client";

import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import CircularProgress from "@mui/material/CircularProgress/index.js";
import Popover from "@mui/material/Popover/index.js";
import { useTheme, type Theme } from "@mui/material/styles/index.js";
import { useRef, useState } from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import { Button } from "../../form/Button";
import { Box } from "../../../mui/Box";
import { Text } from "../../typography/Text";

import {
  ALL_FORMATS,
  exportRequest,
  runExport,
  type DataViewExport,
  type DataViewExportFormat,
} from "./data-views-export.core";
import type { DataViewQuery } from "./data-views-types";
import { rem, sxRem } from "../../../tokens/relative";
import { OnPage } from '../../../platform/on-page';

/**
 * EXPORT — the current QUERY, never the rendered page.
 *
 * Exporting what happens to be on screen is the single most common bug in an
 * admin table: the operator filtered 214 records, sees 25, exports, and gets
 * 25 — with nothing anywhere saying so. So this control does not touch the
 * loaded rows at all. It hands the host the same `DataViewQuery` the grid is
 * showing, unpaginated, and the HOST re-queries the backend — the same
 * division as everywhere else here: the component emits, the host fetches.
 *
 * The menu states the number it is about to export before the click, so the
 * two possible answers (the selection, or the whole filtered set) are never a
 * guess.
 */

export type { DataViewExport, DataViewExportFormat, DataViewExportRequest } from "./data-views-export.core";

interface ExportMenuProps {
  config: DataViewExport;
  /** The live query — copied and unpaginated before it reaches the host. */
  query: DataViewQuery;
  /** The unpaginated total, so the label can state what "tudo" means. */
  totalCount: number;
  selectedIds: Array<string | number>;
  columns: { id: string; label: string }[];
  testIdPrefix: string;
  /** Render icon-only (measured upstream). */
  compact?: boolean;
}

/** The trigger. Shows a spinner while the host's export is still running. */
function ExportTrigger({
  busy,
  onOpen,
  testIdPrefix,
  compact,
}: {
  busy: boolean;
  onOpen: (anchor: HTMLElement) => void;
  testIdPrefix: string;
  /** Icon only — step 2 of the toolbar's degradation ladder. */
  compact?: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const theme = useTheme();
  return (
    <Button
      variant="outline"
      size="sm"
      color="neutral"
      disabled={busy}
      onClick={(event) => onOpen(event.currentTarget as HTMLElement)}
      dataTestId={`${testIdPrefix}-export-trigger`}
      aria-label={copy.export.trigger}
      // The label is gone, so the tooltip is the only thing naming the control.
      title={compact ? copy.export.trigger : undefined}
    >
      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
        {busy ? <CircularProgress size={rem(theme, 14)} /> : <DownloadRoundedIcon fontSize="small" />}
        {!compact && (
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            {copy.export.triggerLabel}
          </Box>
        )}
        {/* Dropped with the label — see the note on the Exibir trigger. */}
        {!compact && <KeyboardArrowDownRoundedIcon fontSize="small" />}
      </Box>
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
    <Box
      component="button"
      type="button"
      onClick={onPick}
      data-testid={`${testIdPrefix}-export-${format}`}
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        width: "100%",
        px: 1.5,
        py: 1,
        border: 0,
        background: "none",
        cursor: "pointer",
        font: "inherit",
        textAlign: "left",
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <Box component="span" sx={{ fontSize: sxRem(13) }}>
        {copy.export.formats[format]?.label ?? format}
      </Box>
      <Box component="span" sx={{ fontSize: sxRem(11), color: "text.disabled" }}>
        {copy.export.formats[format]?.hint ?? ""}
      </Box>
    </Box>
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
    <Box data-testid={`${testIdPrefix}-export-panel`}>
      <Box sx={{ px: 1.5, pt: 1, pb: 1, borderBottom: 1, borderColor: "divider" }}>
        <Text variant="caption" as="p">
          <Box component="span" data-testid={`${testIdPrefix}-export-scope`}>
            {copy.export.scopeLine(selectedCount, totalCount)}
          </Box>
        </Text>
        <Text variant="caption" as="p">
          <Box component="span" sx={{ color: "text.disabled" }}>
            {copy.export.visibleColumns(columnCount)}
          </Box>
        </Text>
        {failed && (
          <Text
            variant="caption"
            as="p"
            color="danger"
            ink="onTint"
            role="alert"
            data-testid={`${testIdPrefix}-export-error`}
          >
            {copy.export.failed}
          </Text>
        )}
      </Box>
      {formats.map((format) => (
        <FormatRow key={format} format={format} onPick={() => onPick(format)} testIdPrefix={testIdPrefix} />
      ))}
    </Box>
  );
}

/** The toolbar's Exportar control. Renders nothing when no host wired it. */
export function DataViewsExportMenu({
  config,
  query,
  totalCount,
  selectedIds,
  columns,
  testIdPrefix,
  compact,
}: ExportMenuProps): React.JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The trigger the panel last opened from, so a failed export can reopen it there.
  const lastAnchor = useRef<HTMLElement | null>(null);

  const open = (el: HTMLElement | null): void => {
    lastAnchor.current = el;
    setAnchor(el);
  };
  const close = (): void => {
    setAnchor(null);
    setFailed(false);
  };
  const run = async (format: DataViewExportFormat): Promise<void> => {
    close();
    try {
      await runExport(config.onExport, exportRequest(format, query, totalCount, selectedIds, columns), setBusy);
    } catch (error) {
      // The menu reopens on its error line, and the rejection still reaches the host's unhandled-rejection handler.
      setFailed(true);
      setAnchor(lastAnchor.current);
      throw error;
    }
  };

  return (
    <>
      <ExportTrigger busy={busy} onOpen={open} testIdPrefix={testIdPrefix} compact={compact} />
      <OnPage>
        <Popover
          open={Boolean(anchor)}
          anchorEl={anchor}
          onClose={close}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              sx: {
                width: sxRem(260),
                maxWidth: (theme: Theme) => `calc(100vw - ${rem(theme, 32)})`,
              },
            },
          }}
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
      </OnPage>
    </>
  );
}
