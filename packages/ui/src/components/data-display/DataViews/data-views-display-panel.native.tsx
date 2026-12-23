/**
 * "EXIBIR" on the native renderer (the web's is `data-views-display-panel.tsx`):
 * one button, one popover, three tabs, and the view bracketing all of it — its
 * name pinned at the top, the save actions pinned at the bottom, on every tab.
 */
import * as React from "react";
import { Pressable, View } from "react-native";

import { ColumnsTab } from "./data-views-columns-tab.native";
import { useDataViewsCopy } from "./data-views-copy-context";
import type {
  DisplayPanelView,
  ViewNavHandlers,
} from "./data-views-display-panel.types";
import { displayTabs, type DisplayTabKey } from "./data-views-display.core";
import { DisplayTab, Dot, SortTab } from "./data-views-display-tabs.native";
import { useStillAnchor } from "./data-views-still-anchor.native";
import type { SavedViewSummary } from "./data-views-types";
import {
  ViewActions,
  ViewFooter,
  ViewHeader,
  ViewsList,
} from "./data-views-view-nav.native";
import type { DataViewsController } from "./use-data-views-state.core";
import { Icon } from "../../../icons/Icon.native";
import DisplaySettingsRounded from "../../../icons/glyphs/DisplaySettingsRounded";
import KeyboardArrowDownRounded from "../../../icons/glyphs/KeyboardArrowDownRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import { useBreakpointDown } from "../../../provider/use-breakpoint.native";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";
import { Popover } from "../Popover/index.native";

export type { DisplayPanelView } from "./data-views-display-panel.types";

/** The panel's width, in design px; the popover never passes the window. */
const PANEL_WIDTH = 320;

export interface DataViewsDisplayPanelProps<T extends Record<string, unknown>> {
  c: DataViewsController<T>;
  testIdPrefix: string;
  /** Per-sort-field value kind, so directions read in the column's own terms. */
  sortKinds?: Record<string, string>;
  view?: DisplayPanelView;
  /** Icon only — step 2 of the toolbar's degradation ladder. */
  compact?: boolean;
}

/** The tab strip inside the panel. */
function PanelTabs({
  tab,
  onChange,
  muted,
  testIdPrefix,
}: {
  tab: DisplayTabKey;
  onChange: (tab: DisplayTabKey) => void;
  /** The views own the body — no tab is showing, so none reads as selected. */
  muted?: boolean;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box
      direction="row"
      gap={0.5}
      p={0.75}
      bg="hover"
      bordered="bottom"
      borderColor="divider"
    >
      {displayTabs(copy).map((entry) => {
        const active = tab === entry.key && !muted;
        return (
          <Box key={entry.key} flex={1}>
            <Pressable
              role="tab"
              aria-selected={active}
              aria-current={active}
              testID={`${testIdPrefix}-display-tab-${entry.key}`}
              onPress={() => onChange(entry.key)}
            >
              <Box
                px={1}
                py={0.75}
                radius="md"
                align="center"
                bg={active ? "paper" : "transparent"}
              >
                <Text
                  size={13}
                  weight={active ? "semibold" : "normal"}
                  color={active ? "neutral" : "secondary"}
                  noWrap
                >
                  {entry.label}
                </Text>
              </Box>
            </Pressable>
          </Box>
        );
      })}
    </Box>
  );
}

/** The active tab's body. */
function PanelBody<T extends Record<string, unknown>>({
  tab,
  c,
  sortKinds,
  testIdPrefix,
}: {
  tab: DisplayTabKey;
  c: DataViewsController<T>;
  sortKinds?: Record<string, string>;
  testIdPrefix: string;
}): React.JSX.Element {
  if (tab === "sort") {
    return (
      <SortTab
        fields={c.resolvedSortFields}
        activeField={c.activeSortField}
        activeOrder={c.activeSortOrder}
        onChange={(field, order) =>
          c.patch({ sortBy: [{ id: field, dir: order }] })
        }
        sortKinds={sortKinds}
        testIdPrefix={testIdPrefix}
      />
    );
  }
  if (tab === "columns") {
    return (
      <ColumnsTab
        columns={c.hideableColumns}
        order={c.columnOrder}
        visibleColumns={c.state.visibleColumns}
        onToggle={c.toggleColumn}
        onReorder={(order) => c.patch({ order })}
        onShowAll={() => c.patch({ visibleColumns: c.columnOrder })}
        // "Padrão" restores BOTH: the declared order and every column visible.
        onReset={() =>
          c.patch({ visibleColumns: c.columnOrder, order: undefined })
        }
        testIdPrefix={testIdPrefix}
      />
    );
  }
  return <DisplayTab testIdPrefix={testIdPrefix} />;
}

/** The views as the panel's body: the list, or one view's actions. */
function ViewsBody({
  nav,
  actionsFor,
  onOpenActions,
  onBack,
  testIdPrefix,
}: {
  nav: ViewNavHandlers;
  actionsFor: SavedViewSummary | null;
  onOpenActions: (view: SavedViewSummary) => void;
  onBack: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  // Resolve against the LIVE list: toggling "Fixar" replaces the view in
  // `views`, and a held snapshot would show the state from before the tap.
  const live = actionsFor
    ? nav.views.find((view) => view.id === actionsFor.id)
    : undefined;
  if (live)
    return (
      <ViewActions
        view={live}
        handlers={nav}
        onBack={onBack}
        testIdPrefix={testIdPrefix}
      />
    );
  return (
    <ViewsList
      handlers={nav}
      onOpenActions={onOpenActions}
      testIdPrefix={testIdPrefix}
    />
  );
}

/** The "Exibir" button, with the dot that says the view has unsaved changes. */
function DisplayTrigger({
  dirty,
  compact,
  onOpen,
  testIdPrefix,
}: {
  dirty: boolean;
  compact: boolean;
  onOpen: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  // The web hides the word below `sm` with a breakpoint class; here it is read.
  const narrow = useBreakpointDown("sm");
  return (
    <Button
      variant="outline"
      size="sm"
      color="neutral"
      icon={<Icon glyph={DisplaySettingsRounded} size="sm" color="inherit" />}
      onClick={onOpen}
      dataTestId={`${testIdPrefix}-display-trigger`}
      aria-label={copy.display.trigger}
    >
      {compact || narrow ? null : copy.display.trigger}
      {dirty ? <Dot on /> : null}
      {/* The chevron goes with the label: a bare icon is already a button. */}
      {compact ? null : (
        <Icon glyph={KeyboardArrowDownRounded} size="sm" color="inherit" />
      )}
    </Button>
  );
}

/** The panel's three levels of state: the tab, the views and one view's actions. */
function usePanelState(view: DisplayPanelView | undefined): {
  tab: DisplayTabKey;
  onTab: (tab: DisplayTabKey) => void;
  viewsOpen: boolean;
  onToggleViews: () => void;
  actionsFor: SavedViewSummary | null;
  setActionsFor: (view: SavedViewSummary | null) => void;
  nav: ViewNavHandlers | undefined;
} {
  const [tab, setTab] = React.useState<DisplayTabKey>("columns");
  // The views REPLACE the tab body rather than opening over it.
  const [viewsOpen, setViewsOpen] = React.useState(false);
  const [actionsFor, setActionsFor] = React.useState<SavedViewSummary | null>(
    null,
  );
  return {
    tab,
    onTab: (next) => {
      setTab(next);
      setViewsOpen(false);
      setActionsFor(null);
    },
    viewsOpen,
    onToggleViews: () => {
      setViewsOpen((prev) => !prev);
      setActionsFor(null);
    },
    actionsFor,
    setActionsFor,
    // Non-null only while the views are the body.
    nav: viewsOpen ? view?.nav : undefined,
  };
}

/**
 * The toolbar's "Exibir" control on the native renderer: the trigger and the
 * popover that holds the view header, the tabs, the body and the save footer.
 */
export function DataViewsDisplayPanel<T extends Record<string, unknown>>({
  c,
  testIdPrefix,
  sortKinds,
  view,
  compact,
}: DataViewsDisplayPanelProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const anchorRef = React.useRef<View>(null);
  const { open, close, popoverProps } = useStillAnchor();
  const state = usePanelState(view);
  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <DisplayTrigger
          dirty={Boolean(view?.dirty)}
          compact={Boolean(compact)}
          onOpen={() => {
            if (anchorRef.current) open(anchorRef.current);
          }}
          testIdPrefix={testIdPrefix}
        />
      </View>
      <Popover
        {...popoverProps}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        onClose={close}
        maxWidth={PANEL_WIDTH}
        aria-label={copy.display.trigger}
      >
        <Box width={PANEL_WIDTH} testID={`${testIdPrefix}-display-panel`}>
          {view ? (
            <ViewHeader
              view={view}
              open={state.viewsOpen}
              onToggle={state.onToggleViews}
              testIdPrefix={testIdPrefix}
            />
          ) : null}
          <PanelTabs
            tab={state.tab}
            onChange={state.onTab}
            muted={Boolean(state.nav)}
            testIdPrefix={testIdPrefix}
          />
          {/* Bounded and scrolled: the columns list is unbounded, and a taller
              panel would put its own save button off screen. */}
          <Box maxHeight={320} minHeight={220} scroll>
            {state.nav ? (
              <ViewsBody
                nav={state.nav}
                actionsFor={state.actionsFor}
                onOpenActions={state.setActionsFor}
                onBack={() => state.setActionsFor(null)}
                testIdPrefix={testIdPrefix}
              />
            ) : (
              <PanelBody
                tab={state.tab}
                c={c}
                sortKinds={sortKinds}
                testIdPrefix={testIdPrefix}
              />
            )}
          </Box>
          {view ? (
            <ViewFooter
              view={view}
              onDone={close}
              testIdPrefix={testIdPrefix}
            />
          ) : null}
        </Box>
      </Popover>
    </>
  );
}
(DataViewsDisplayPanel as InlineLevel).inlineLevel = true;
