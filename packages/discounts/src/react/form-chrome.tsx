"use client";

import { useId, useState, type JSX } from "react";

import { Chip } from "@12-apps/ui/data-display/Chip";
import { Button } from "@12-apps/ui/form/Button";
import { Icon } from "@12-apps/ui/icons";
import Warning from "@12-apps/ui/icons/glyphs/Warning";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { useMeasure } from "@12-apps/ui/layout/WidthQuery";

import { fill, type CompleteDiscountsWebCopy } from "./copy";
import { IssuesPanel, StatusStrip, TextAction } from "./form-pieces";
import { type FrameNode } from "./scroll-area";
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

/**
 * The narrowest chrome, in px, whose row still holds the pendências in words.
 * The widest row is an edit's: the pill "Alterações não salvas" (156), a gap
 * (8), room to read a chip of the strip (120), a gap (8) and "100 pendências"
 * (132). A new discount's row is narrower in both locales: 413 in English,
 * with "See everything on one page".
 */
const WORDS_MIN_PX = 156 + 8 + 120 + 8 + 132;

/** The pendências button: the words, or the warning sign and the number where the row has no room for them. */
function IssuesButton({ count, words, compact, open, panelId, onPress }: {
  count: number;
  words: string;
  compact: boolean;
  open: boolean;
  panelId: string;
  onPress: () => void;
}): JSX.Element {
  return (
    <Button
      noWrap
      variant="outline"
      size="sm"
      color="warning"
      icon={compact ? <Icon glyph={Warning} size="sm" color="warning" ink="onWash" /> : undefined}
      aria-label={words}
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onPress}
      dataTestId="discount-issues-button"
    >
      {compact ? count : words}
    </Button>
  );
}

/** "Ver tudo numa página" / "Voltar ao passo a passo" while creating: a text link on the chrome's row. */
interface SeeAll {
  all: boolean;
  onToggle: () => void;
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
  const { chrome } = copy.steps;
  // The chrome's own width, never the window's: a dialog is narrower than its screen.
  const { measureProps, width } = useMeasure<FrameNode>();
  const compact = width !== null && width > 0 && width < WORDS_MIN_PX;
  const words = fill(issues.length === 1 ? chrome.issuesOne : chrome.issuesOther, { count: issues.length });
  return (
    <Stack {...measureProps} gap={1} dataTestId="discount-form-chrome">
      {/* ONE row (the prototype's header): the pill, then Ver tudo while creating
          or the status strip while editing, and the pendências at its end. */}
      <Box direction="row" align="center" columnGap={1} minHeight="px(40)">
        <Box shrink={0}>
          <StatePill copy={copy} editing={editing} dirty={dirty} />
        </Box>
        {seeAll && (
          <TextAction label={seeAll.all ? copy.steps.backToSteps : copy.steps.seeAll} onPress={seeAll.onToggle} dataTestId="discount-see-all" />
        )}
        {editing && (
          <Box grow={1} shrink={1} basis={0} minWidth={0}>
            <StatusStrip copy={copy} chips={strip} onChip={onChip} />
          </Box>
        )}
        {issues.length > 0 && (
          <Box ml="auto" shrink={0}>
            <IssuesButton count={issues.length} words={words} compact={compact} open={open} panelId={panelId} onPress={() => setOpen(!open)} />
          </Box>
        )}
      </Box>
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
