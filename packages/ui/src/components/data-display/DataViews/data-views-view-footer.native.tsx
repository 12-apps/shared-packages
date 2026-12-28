/**
 * The save actions pinned at the bottom of the "Exibir" panel, on the native renderer (the web's is `ViewFooter` in
 * `data-views-view-nav.tsx`): Redefinir, Salvar como nova and Salvar/Atualizar, on every tab.
 */
import * as React from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { DisplayPanelView } from "./data-views-display-panel.types";
import { Icon } from "../../../icons/Icon.native";
import RestartAltRounded from "../../../icons/glyphs/RestartAltRounded";
import SaveOutlined from "../../../icons/glyphs/SaveOutlined";
import type { InlineLevel } from "../../../platform/inline-level";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";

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
    >
      {/* No `hover` band: the quiet labels on it are 3.7:1 at night; on the bare panel 4.7:1. */}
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
      {/* Capped and wrapping: at 320 "Salvar como nova" beside "Atualizar visão" is wider than the panel. */}
      <Box direction="row" align="center" justify="end" wrap gap={1} ml="auto" maxWidth="100%">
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
