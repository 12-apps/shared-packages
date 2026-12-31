"use client";

import { useId, useRef, useState, type JSX } from "react";

import { Chip } from "@12-apps/ui/data-display/Chip";
import { Button } from "@12-apps/ui/form/Button";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { useMeasure } from "@12-apps/ui/layout/WidthQuery";

import { fill, type CompleteDiscountsWebCopy } from "./copy";
import { IssuesPanel, StatusStrip, TextAction } from "./form-pieces";
import type { StripCarry } from "./form-pieces.types";
import type { FrameNode } from "./scroll-area";
import type { Pendencia, StripChip } from "./step-keys";

/**
 * The block over the steps (FUT-4478, Story "Chrome"), copied from the product
 * editor: the state pill, the "N pendências" button and its panel, and — when
 * editing — the status strip. It sits inside the form body, sticky at the top
 * of the dialog's scroll area, so `UsableModal` needs no header slot and the
 * standalone form shows the same chrome.
 */

/** "Não salvo" while creating; "Salvo" / "Alterações não salvas" while editing. */
function StatePill({ copy, editing, dirty }: { copy: CompleteDiscountsWebCopy; editing: boolean; dirty: boolean }): JSX.Element {
  const { chrome } = copy.steps;
  const saved = editing && !dirty;
  return (
    <Chip
      size="sm"
      variant="soft"
      color={saved ? "success" : "warning"}
      label={saved ? chrome.saved : editing ? chrome.dirty : chrome.unsaved}
      dataTestId="discount-state-pill"
    />
  );
}

/** "Ver tudo numa página" / "Voltar ao passo a passo" while creating: a text link on the chrome's row. */
interface SeeAll {
  all: boolean;
  onToggle: () => void;
}

/**
 * The least room, in px, the status strip is drawn in beside the pill and the
 * pendências button: about a chip and a half. With less (a phone, the pill
 * reading "Alterações não salvas" and a pendência) the strip takes its own
 * line under them instead of shrinking to a sliver (ADR 0074 U6).
 */
const STRIP_MIN_ROOM_PX = 120;

/**
 * Whether the strip leaves the row; only an existing discount has one. The room is what the row has left for it,
 * measured on a holder that is drawn either way, so moving the strip never
 * changes the measure. Before the first measure it stays in the row.
 */
function stripIsBelow(editing: boolean, row: number | null, room: number | null): boolean {
  if (!editing || row === null || row <= 0 || room === null) return false;
  return room < STRIP_MIN_ROOM_PX;
}

export function FormChrome({
  copy,
  editing,
  dirty,
  issues,
  strip,
  seeAll,
  onIssue,
  onChip,
}: {
  copy: CompleteDiscountsWebCopy;
  editing: boolean;
  dirty: boolean;
  issues: readonly Pendencia[];
  strip: readonly StripChip[];
  seeAll: SeeAll | null;
  onIssue: (issue: Pendencia) => void;
  onChip: (chip: StripChip) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { measureProps: frame, width: frameWidth } = useMeasure<FrameNode>();
  const { measureProps: room, width: roomWidth } = useMeasure<FrameNode>();
  const below = stripIsBelow(editing, frameWidth, roomWidth);
  // The strip is drawn anew when it changes place; this hands its chip on.
  const carry = useRef<StripCarry["current"]>(null);
  const statusStrip = <StatusStrip copy={copy} chips={strip} onChip={onChip} carry={carry} />;
  const { chrome } = copy.steps;
  const count = fill(issues.length === 1 ? chrome.issuesOne : chrome.issuesOther, { count: issues.length });
  return (
    <Stack {...frame} gap={1} dataTestId="discount-form-chrome">
      {/* ONE row (the prototype's header): the pill, then Ver tudo while creating
          or the status strip while editing, and the pendências at its end. A
          strip with no room in the row is drawn on its own line under it. */}
      <Box direction="row" wrap={!editing} align="center" columnGap={1} rowGap={0.5} minHeight="px(40)">
        <StatePill copy={copy} editing={editing} dirty={dirty} />
        {seeAll && (
          <TextAction label={seeAll.all ? copy.steps.backToSteps : copy.steps.seeAll} onPress={seeAll.onToggle} dataTestId="discount-see-all" />
        )}
        {editing && (
          <Box {...room} grow={1} shrink={1} basis={0} minWidth={0} dataTestId="discount-chips-room">
            {below ? null : statusStrip}
          </Box>
        )}
        {issues.length > 0 && (
          <Box ml="auto" shrink={0}>
            <Button
              noWrap
              variant="outline"
              size="sm"
              color="warning"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen(!open)}
              dataTestId="discount-issues-button"
            >
              {count}
            </Button>
          </Box>
        )}
      </Box>
      {below && statusStrip}
      {open && issues.length > 0 && (
        <IssuesPanel
          id={panelId}
          copy={copy}
          issues={issues}
          onIssue={(issue) => {
            setOpen(false);
            onIssue(issue);
          }}
        />
      )}
    </Stack>
  );
}
