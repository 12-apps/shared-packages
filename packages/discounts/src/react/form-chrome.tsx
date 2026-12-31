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
 * The narrowest chrome, in px, that keeps the status strip in its row. Under it
 * the strip has its own line beneath the pill and the pendências button, in
 * every state, so nothing under the chrome moves when the pill grows or a
 * pendência appears while a field is being typed in (ADR 0074 U6).
 *
 * 416 = the widest the row's other pieces get, plus the 120 px (about a chip
 * and a half) the strip is never drawn under: the pill reading "Alterações não
 * salvas" (155.7) + the gap (8) + the button reading "10 pendências" (122.3) +
 * the gap (8) + 120 = 414, rounded up to the 8 px grid.
 */
const STRIP_ROW_MIN_FRAME_PX = 416;

/**
 * Whether the strip leaves the row; only an existing discount has one. The
 * chrome's own width alone decides it, never what the row holds. Before the
 * first measure it stays in the row.
 */
function stripIsBelow(editing: boolean, frame: number | null): boolean {
  if (!editing || frame === null || frame <= 0) return false;
  return frame < STRIP_ROW_MIN_FRAME_PX;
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
  const below = stripIsBelow(editing, frameWidth);
  // The strip is drawn anew when it changes place; this hands its chip on.
  const carry = useRef<StripCarry["current"]>(null);
  const statusStrip = <StatusStrip copy={copy} chips={strip} onChip={onChip} carry={carry} />;
  const { chrome } = copy.steps;
  const count = fill(issues.length === 1 ? chrome.issuesOne : chrome.issuesOther, { count: issues.length });
  return (
    <Stack {...frame} gap={1} dataTestId="discount-form-chrome">
      {/* ONE row (the prototype's header): the pill, then Ver tudo while creating
          or the status strip while editing, and the pendências at its end. A
          chrome too narrow for the strip draws it on its own line under the row. */}
      <Box direction="row" wrap={!editing} align="center" columnGap={1} rowGap={0.5} minHeight="px(40)">
        <StatePill copy={copy} editing={editing} dirty={dirty} />
        {seeAll && (
          <TextAction label={seeAll.all ? copy.steps.backToSteps : copy.steps.seeAll} onPress={seeAll.onToggle} dataTestId="discount-see-all" />
        )}
        {editing && (
          <Box grow={1} shrink={1} basis={0} minWidth={0} dataTestId="discount-chips-room">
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
