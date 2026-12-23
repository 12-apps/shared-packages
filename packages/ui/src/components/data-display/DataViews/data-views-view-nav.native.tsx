/**
 * The saved views INSIDE the "Exibir" panel, on the native renderer (the
 * web's is `data-views-view-nav.tsx`): the list of views and one view's
 * actions, each replacing the panel's body, never a menu of their own. The
 * back row returns to the list inside the panel; it does not dismiss it, so
 * it carries no `data-panel-dismiss` (NATIVE-NOTES.md).
 */
import * as React from "react";
import { Pressable } from "react-native";

import { useDataViewsCopy } from "./data-views-copy-context";
import type {
  DisplayPanelView,
  ViewNavHandlers,
} from "./data-views-display-panel.types";
import { Dot } from "./data-views-display-tabs.native";
import type { SavedViewSummary } from "./data-views-types";
import { Icon } from "../../../icons/Icon.native";
import CheckRounded from "../../../icons/glyphs/CheckRounded";
import ChevronLeftRounded from "../../../icons/glyphs/ChevronLeftRounded";
import DeleteOutlineRounded from "../../../icons/glyphs/DeleteOutlineRounded";
import EditOutlined from "../../../icons/glyphs/EditOutlined";
import GroupOutlined from "../../../icons/glyphs/GroupOutlined";
import KeyboardArrowDownRounded from "../../../icons/glyphs/KeyboardArrowDownRounded";
import KeyboardArrowUpRounded from "../../../icons/glyphs/KeyboardArrowUpRounded";
import MoreVertRounded from "../../../icons/glyphs/MoreVertRounded";
import PushPinOutlined from "../../../icons/glyphs/PushPinOutlined";
import RestartAltRounded from "../../../icons/glyphs/RestartAltRounded";
import SaveOutlined from "../../../icons/glyphs/SaveOutlined";
import StarOutlineRounded from "../../../icons/glyphs/StarOutlineRounded";
import StarOutlined from "../../../icons/glyphs/StarOutlined";
import type { IconGlyph } from "../../../icons/Icon.types";
import type { InlineLevel } from "../../../platform/inline-level";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

/** A full-width pressable row of the views body. */
function Row({
  onPress,
  testID,
  label,
  danger,
  children,
}: {
  onPress: () => void;
  testID: string;
  label?: string;
  danger?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Box
          direction="row"
          align="center"
          gap={1}
          px={1.25}
          py={1}
          radius="md"
          {...(pressed
            ? danger
              ? { tint: { color: "danger" as const, alpha: 0.08 } }
              : { bg: "hover" as const }
            : {})}
        >
          {children}
        </Box>
      )}
    </Pressable>
  );
}

/** The list: the built-in view, then each saved one with its own "⋮". */
export function ViewsList({
  handlers,
  onOpenActions,
  testIdPrefix,
}: {
  handlers: ViewNavHandlers;
  onOpenActions: (view: SavedViewSummary) => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { views, activeViewId, onSelectView } = handlers;
  const onMain = !activeViewId;
  return (
    <Box p={0.75} testID={`${testIdPrefix}-views-list`}>
      <Row
        onPress={() => onSelectView(null)}
        testID={`${testIdPrefix}-view-main`}
      >
        <Box flex={1}>
          <Text
            size={13}
            weight={onMain ? "semibold" : "normal"}
            color={onMain ? "primary" : "neutral"}
          >
            {copy.nav.mainView}
          </Text>
        </Box>
        {onMain ? (
          <Icon glyph={CheckRounded} size="sm" color="primary" />
        ) : null}
      </Row>
      {views.map((view) => {
        const active = view.id === activeViewId;
        return (
          <Box key={view.id} direction="row" align="center">
            <Box flex={1} minWidth={0}>
              <Row
                onPress={() => onSelectView(view.id)}
                testID={`${testIdPrefix}-view-${view.id}`}
              >
                <Box flex={1} minWidth={0}>
                  <Text
                    size={13}
                    noWrap
                    weight={active ? "semibold" : "normal"}
                    color={active ? "primary" : "neutral"}
                  >
                    {view.name}
                  </Text>
                </Box>
                {/* What the row-menu toggles DID, readable without opening it. */}
                {view.isDefault ? (
                  <Icon
                    glyph={StarOutlined}
                    size="sm"
                    color="warning"
                    label={copy.nav.defaultTag}
                  />
                ) : null}
                {view.pinned ? (
                  <Icon
                    glyph={PushPinOutlined}
                    size="sm"
                    color="secondary"
                    label={copy.nav.pinnedTag}
                  />
                ) : null}
                {view.shared ? (
                  <Icon
                    glyph={GroupOutlined}
                    size="sm"
                    color="secondary"
                    label={copy.nav.sharedTag}
                  />
                ) : null}
                {active ? (
                  <Icon glyph={CheckRounded} size="sm" color="primary" />
                ) : null}
              </Row>
            </Box>
            <Pressable
              role="button"
              aria-label={copy.nav.viewOptions(view.name)}
              testID={`${testIdPrefix}-view-${view.id}-menu`}
              onPress={() => onOpenActions(view)}
            >
              {({ pressed }) => (
                <Box p={1} radius="full" bg={pressed ? "hover" : "transparent"}>
                  <Icon glyph={MoreVertRounded} size="sm" color="secondary" />
                </Box>
              )}
            </Pressable>
          </Box>
        );
      })}
      {views.length === 0 ? (
        <Box px={1.25} py={1.5}>
          <Text variant="caption" color="secondary" fade={false}>
            {copy.nav.emptyHint}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
(ViewsList as InlineLevel).inlineLevel = false;

/** One action row: its glyph, its label, and a check when it is a toggle that is on. */
function ActionRow({
  id,
  glyph,
  label,
  onPress,
  on,
  danger,
  testIdPrefix,
}: {
  id: string;
  glyph: IconGlyph;
  label: string;
  onPress: () => void;
  on?: boolean;
  danger?: boolean;
  testIdPrefix: string;
}): React.JSX.Element {
  return (
    <Row
      onPress={onPress}
      testID={`${testIdPrefix}-view-action-${id}`}
      danger={danger}
    >
      <Icon glyph={glyph} size="sm" color={danger ? "danger" : "secondary"} />
      <Box flex={1}>
        <Text size={13} color={danger ? "danger" : "neutral"}>
          {label}
        </Text>
      </Box>
      {on ? <Icon glyph={CheckRounded} size="sm" color="primary" /> : null}
    </Row>
  );
}

/** A hairline between groups of rows. */
function Rule(): React.JSX.Element {
  return <Box my={0.5} bordered="top" borderColor="divider" />;
}

/** One view's actions, reached from its "⋮" and left by the back row. */
export function ViewActions({
  view,
  handlers,
  onBack,
  testIdPrefix,
}: {
  view: SavedViewSummary;
  handlers: ViewNavHandlers;
  onBack: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { onEditView, onPatchView, onDeleteView } = handlers;
  return (
    <Box p={0.75} testID={`${testIdPrefix}-view-actions`}>
      <Row
        onPress={onBack}
        testID={`${testIdPrefix}-view-actions-back`}
        label={`${copy.nav.goBack}: ${view.name}`}
      >
        <Icon glyph={ChevronLeftRounded} size="sm" color="secondary" />
        <Box flex={1} minWidth={0}>
          <Text size={12} weight="semibold" color="neutral" noWrap>
            {view.name}
          </Text>
        </Box>
      </Row>
      <Rule />
      <ActionRow
        testIdPrefix={testIdPrefix}
        id="edit"
        glyph={EditOutlined}
        label={copy.nav.editView}
        onPress={() => onEditView(view)}
      />
      <ActionRow
        testIdPrefix={testIdPrefix}
        id="default"
        glyph={StarOutlineRounded}
        label={copy.nav.setDefault}
        on={view.isDefault}
        onPress={() => onPatchView(view, { isDefault: !view.isDefault })}
      />
      <ActionRow
        testIdPrefix={testIdPrefix}
        id="pin"
        glyph={PushPinOutlined}
        label={copy.nav.pinToSidebar}
        on={view.pinned}
        onPress={() => onPatchView(view, { pinned: !view.pinned })}
      />
      <ActionRow
        testIdPrefix={testIdPrefix}
        id="share"
        glyph={GroupOutlined}
        label={copy.nav.shareWithTeam}
        on={view.shared}
        onPress={() => onPatchView(view, { shared: !view.shared })}
      />
      <Rule />
      <ActionRow
        testIdPrefix={testIdPrefix}
        id="delete"
        glyph={DeleteOutlineRounded}
        label={copy.nav.deleteView}
        onPress={() => onDeleteView(view)}
        danger
      />
    </Box>
  );
}
(ViewActions as InlineLevel).inlineLevel = false;

/** The name, the unsaved dot and, when there are views to open, the chevron. */
function ToggleContents({
  view,
  open,
  interactive,
  testIdPrefix,
}: {
  view: DisplayPanelView;
  open: boolean;
  interactive: boolean;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <>
      <Box shrink={1} minWidth={0}>
        <Text
          size={12}
          weight="semibold"
          color="neutral"
          noWrap
          testID={`${testIdPrefix}-display-view-name`}
        >
          {view.activeViewName ?? copy.nav.mainView}
        </Text>
      </Box>
      {view.dirty ? (
        <Dot
          on
          testID={`${testIdPrefix}-display-dirty`}
          label={copy.nav.unsavedChanges}
        />
      ) : null}
      {interactive ? (
        <Icon
          glyph={open ? KeyboardArrowUpRounded : KeyboardArrowDownRounded}
          size="sm"
          color="secondary"
        />
      ) : null}
    </>
  );
}

/** The VISÃO row above the tabs: the name and unsaved dot, a button only when there are views to open. */
export function ViewHeader({
  view,
  open,
  onToggle,
  testIdPrefix,
}: {
  view: DisplayPanelView;
  open: boolean;
  onToggle: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const contents = (
    <ToggleContents
      view={view}
      open={open}
      interactive={Boolean(view.nav)}
      testIdPrefix={testIdPrefix}
    />
  );
  return (
    <Box
      direction="row"
      align="center"
      gap={1}
      px={1.5}
      py={1}
      bordered="bottom"
      borderColor="divider"
    >
      <Text variant="overline" color="secondary">
        {copy.nav.label}
      </Text>
      <Box ml="auto" shrink={1} minWidth={0}>
        {view.nav ? (
          <Pressable
            role="button"
            aria-expanded={open}
            testID={`${testIdPrefix}-display-view-toggle`}
            onPress={onToggle}
          >
            {({ pressed }) => (
              <Box
                direction="row"
                align="center"
                gap={0.75}
                px={0.75}
                py={0.25}
                radius="md"
                bg={pressed ? "hover" : open ? "selected" : "transparent"}
              >
                {contents}
              </Box>
            )}
          </Pressable>
        ) : (
          <Box
            direction="row"
            align="center"
            gap={0.75}
            testID={`${testIdPrefix}-display-view-toggle`}
          >
            {contents}
          </Box>
        )}
      </Box>
    </Box>
  );
}
(ViewHeader as InlineLevel).inlineLevel = false;

/** Redefinir / Salvar como nova / Atualizar, pinned below the tabs; saving closes the panel. */
export function ViewFooter({
  view,
  onDone,
  testIdPrefix,
}: {
  view: DisplayPanelView;
  onDone: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box
      direction="row"
      align="center"
      justify="between"
      wrap
      gap={1}
      px={1.5}
      py={1}
      bordered="top"
      borderColor="divider"
      bg="hover"
    >
      <Button
        variant="text"
        size="sm"
        color="neutral"
        disabled={!view.dirty}
        icon={<Icon glyph={RestartAltRounded} size="sm" color="inherit" />}
        onClick={view.onReset}
        dataTestId={`${testIdPrefix}-display-reset`}
      >
        {copy.nav.reset}
      </Button>
      <Box direction="row" align="center" gap={1} ml="auto">
        {/* Only meaningful with a view APPLIED: on the main view "Salvar" already is "save as new". */}
        {view.onUpdate ? (
          <Button
            variant="text"
            size="sm"
            color="neutral"
            onClick={() => {
              view.onSaveAs();
              onDone();
            }}
            dataTestId={`${testIdPrefix}-display-save-as`}
          >
            {copy.nav.saveAs}
          </Button>
        ) : null}
        <Button
          size="sm"
          disabled={!view.dirty}
          icon={<Icon glyph={SaveOutlined} size="sm" color="inherit" />}
          onClick={() => {
            (view.onUpdate ?? view.onSaveAs)();
            onDone();
          }}
          dataTestId={`${testIdPrefix}-display-save`}
        >
          {view.onUpdate ? copy.nav.update : copy.nav.save}
        </Button>
      </Box>
    </Box>
  );
}
(ViewFooter as InlineLevel).inlineLevel = false;
