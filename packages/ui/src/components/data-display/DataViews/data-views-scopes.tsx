"use client";

import { useEffect, useRef } from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import { Box } from "../../../mui/Box";
import type { Theme } from "@mui/material/styles/index.js";

import { rem, sxRem } from "../../../tokens/relative";

import { bandEndBleed } from "./data-views-band-end-bleed";
import { TOOLBAR_BAND_INSET } from "./data-views-toolbar-band";
import { activeTabIndex, arrowTarget, tabLabel, type ScopeConfig } from "./data-views-scopes.core";
import { ownWords } from "../../../platform/words-around";

export {
  assertNoScopePillOverlap,
  resolveScope,
  useScopeConfigChecks,
  warnScopesNeedServer,
  type ScopeConfig,
} from "./data-views-scopes.core";

/** Everything the tab strip needs; `counts` is absent when the server omits it. */
interface DataViewsScopeTabsProps {
  scopes: ScopeConfig[];
  /** The RESOLVED active scope id (see {@link resolveScope}); `null` lights no tab. */
  value: string | null | undefined;
  onChange: (id: string) => void;
  /** Server-supplied per-scope totals. Absent ⇒ tabs render WITHOUT numbers. */
  counts?: Record<string, number>;
  testIdPrefix: string;
}

/** The active tab's own scroll-into-view, so a deep link to a late scope lands visible. */
function useScrollActiveIntoView(value: string | null | undefined): React.RefObject<HTMLDivElement | null> {
  const stripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || value === undefined || value === null) return;
    const active = strip.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    // jsdom implements neither, so guard rather than assume the DOM is a browser's.
    active?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);
  return stripRef;
}

/** One tab's visual + a11y state, kept out of the strip's map for readability. */
const scopeTabSx = (active: boolean): Record<string, unknown> => {
  return {
    // A 44px min target: the strip is the first thing a thumb reaches on a phone.
    minHeight: sxRem(44),
    px: 1.5,
    py: 1,
    border: 0,
    borderBottom: (theme: Theme) => `${rem(theme, 2)} solid`,
    borderStyle: "solid",
    borderColor: active ? "primary.main" : "transparent",
    background: "none",
    cursor: "pointer",
    whiteSpace: "nowrap",
    font: "inherit",
    fontSize: sxRem(13),
    fontWeight: active ? 600 : 400,
    color: active ? "primary.main" : "text.secondary",
    "&:hover": { color: active ? "primary.main" : "text.primary" },
    "&:focus-visible": {
      outline: (theme: Theme) => `${rem(theme, 2)} solid`,
      outlineColor: "primary.main",
      outlineOffset: sxRem(-2),
    },
  };
};

/** The count badge. Rendered only when the server actually supplied a number. */
function ScopeCount({
  count,
  active,
  testId,
}: {
  count: number;
  active: boolean;
  testId: string;
}): React.JSX.Element {
  return (
    <Box
      component="span"
      // The number is already in the tab's `aria-label`; announcing it twice
      // would read "Recusados 2, 2".
      aria-hidden="true"
      data-testid={testId}
      sx={{
        ml: 0.75,
        px: 0.75,
        borderRadius: 5,
        fontSize: sxRem(11),
        fontWeight: 600,
        bgcolor: active ? "primary.main" : "action.selected",
        color: active ? "primary.contrastText" : "text.secondary",
      }}
    >
      {count}
    </Box>
  );
}

interface ScopeTabProps {
  scope: ScopeConfig;
  index: number;
  total: number;
  active: boolean;
  /** The strip's one tab stop: the lit tab, or the first when none is lit. */
  tabStop: boolean;
  count: number | undefined;
  onChange: (id: string) => void;
  /**
   * Move to the tab at `index`: focus it AND select it. Only the strip knows
   * the other scopes and owns the DOM, so the move belongs to it.
   */
  moveTo: (index: number) => void;
  testIdPrefix: string;
}

/** One tab: a real `<button role="tab">` with a roving tabindex and arrow keys. */
function ScopeTab({
  scope,
  index,
  total,
  active,
  tabStop,
  count,
  onChange,
  moveTo,
  testIdPrefix,
}: ScopeTabProps): React.JSX.Element {
  return (
    <Box
      component="button"
      type="button"
      role="tab"
      id={`${testIdPrefix}-scope-tab-${scope.id}`}
      aria-selected={active}
      // Roving tabindex: one tab stop for the whole strip, arrows move within it.
      tabIndex={tabStop ? 0 : -1}
      aria-label={tabLabel(scope.label, count)}
      data-testid={`${testIdPrefix}-scope-${scope.id}`}
      onClick={() => onChange(scope.id)}
      onKeyDown={(event: React.KeyboardEvent<HTMLButtonElement>) => {
        const target = arrowTarget(event.key, index, total);
        if (target === null) return;
        event.preventDefault();
        moveTo(target);
      }}
      sx={scopeTabSx(active)}
    >
      {scope.label}
      {count !== undefined && (
        <ScopeCount
          count={count}
          active={active}
          testId={`${testIdPrefix}-scope-count-${scope.id}`}
        />
      )}
    </Box>
  );
}

/** The strip's own layout: one non-wrapping row that scrolls horizontally. */
const STRIP_SX = {
  display: "flex",
  alignItems: "stretch",
  gap: 0.5,
  // One row that scrolls — never wraps, never collapses into a select.
  flexWrap: "nowrap",
  overflowX: "auto",
  overflowY: "hidden",
  scrollbarWidth: "thin",
  borderBottom: 1,
  borderColor: "divider",
  ml: { xs: -TOOLBAR_BAND_INSET.compact, md: -TOOLBAR_BAND_INSET.wide },
  pl: { xs: TOOLBAR_BAND_INSET.compact, md: TOOLBAR_BAND_INSET.wide },
} as const;

/**
 * The scope strip: a horizontally scrolling tab list under the toolbar.
 *
 * It SCROLLS rather than collapsing into a select on a narrow screen, which is
 * the opposite of what the filter pills do — and deliberately. The counts are
 * the reason the tabs exist at all; burying them behind a menu costs a tap per
 * glance, exactly on the device where glancing is the point.
 *
 * Counts render verbatim from `counts` — never derived from the loaded page, and
 * never invented when the key is missing. A missing count means "the server did
 * not say", which reads honestly as no badge at all.
 */
export function DataViewsScopeTabs({
  scopes,
  value,
  onChange,
  counts,
  testIdPrefix,
}: DataViewsScopeTabsProps): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  const stripRef = useScrollActiveIntoView(value);
  const moveTo = (index: number): void => {
    // Focus FIRST, then select: the roving tabindex follows the selection, so
    // focusing afterwards would land on a tab that has given up its tab stop.
    stripRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')?.[index]?.focus();
    const next = scopes[index];
    if (next) onChange(next.id);
  };
  // Reserve NO vertical space when there is nothing to show: a page that
  // declares no scopes must not gain an empty row.
  if (scopes.length === 0) return null;
  const activeIndex = activeTabIndex(scopes, value);

  return ownWords(
    <Box ref={stripRef} role="tablist" aria-label={copy.filters.scopesLabel} data-testid={`${testIdPrefix}-scopes`} sx={[STRIP_SX, bandEndBleed]}>
      {scopes.map((scope, index) => (
        <ScopeTab
          key={scope.id}
          scope={scope}
          index={index}
          total={scopes.length}
          active={index === activeIndex}
          tabStop={index === Math.max(0, activeIndex)}
          count={counts?.[scope.id]}
          onChange={onChange}
          moveTo={moveTo}
          testIdPrefix={testIdPrefix}
        />
      ))}
    </Box>
  );
}
