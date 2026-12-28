"use client";

import GridViewOutlinedIcon from "@mui/icons-material/GridViewOutlined";

import { Slider } from "../../form/Slider";
import { Box } from "../../../mui/Box";
import { sxRem } from "../../../tokens/relative";
import { guardStorage } from "../../utility/Storage/Storage.base";

import { useDataViewsCopy } from "./data-views-copy-context";
import {
  LayoutStateProvider,
  ZOOM_SLIDER,
  useDataViewsLayout,
  zoomApplies,
  type LayoutProviderProps,
} from "./data-views-layout.core";

/**
 * The web half of the DataViews layout state: the state itself, what is
 * remembered and how a layout is pinned live in `data-views-layout.core.tsx`,
 * shared with the native build. The web remembers the choice in
 * `localStorage`; the native build in `utility/Storage`.
 */
export {
  DENSITY_BOARD_SCALE,
  DENSITY_CARD_SCALE,
  DENSITY_ROW_PADDING,
  cardMinWidthForZoom,
  cardScaleForZoom,
  cardTargetWidthFor,
  useDataViewsLayout,
  type DataViewsDensity,
  type DataViewsLayout,
} from "./data-views-layout.core";

/**
 * The browser's `localStorage`, guarded rather than assumed: this module is
 * also imported in Node (tests, any SSR host), and a `localStorage` access can
 * throw outright under a restrictive privacy setting — a thrown read must not
 * take the grid with it, and a failed write (private mode, quota, disabled
 * storage) only means the preference does not survive the session.
 */
const browserStorage = guardStorage(() => (typeof window === "undefined" ? null : window.localStorage));

/**
 * Provides the view-type state, seeded from (in order) the applied saved view's
 * layout, the user's remembered cross-screen preference, then `defaultLayout` —
 * each pinned to what this table can actually render.
 */
export function DataViewsLayoutProvider(props: LayoutProviderProps): React.JSX.Element {
  return <LayoutStateProvider {...props} store={browserStorage} />;
}

/**
 * Card-size slider for the toolbar — shown in the CARD-BASED layouts ("Grade"
 * and "Quadro"), mirroring the tabwoah view-selector's zoom. The board reuses
 * the same `renderCard`, so the same knob scales both.
 *
 * Deliberately ABSENT in "Lista" and "Tabela" (FUT-733): a list row is
 * full-width and sized by its content, so a card-size multiplier has nothing to
 * act on — a slider that moved and changed nothing would be worse than none.
 */
export function DataViewsZoomSlider({ testIdPrefix }: { testIdPrefix: string }): React.JSX.Element | null {
  const { layout, zoom, setZoom } = useDataViewsLayout();
  const copy = useDataViewsCopy();
  if (!zoomApplies(layout)) return null;
  return (
    <Box
      sx={{
        display: { xs: "none", sm: "flex" },
        alignItems: "center",
        gap: 1,
        color: "text.secondary",
      }}
    >
      <GridViewOutlinedIcon sx={{ fontSize: sxRem(14) }} />
      <Box sx={{ width: sxRem(88), display: "flex", alignItems: "center" }}>
        <Slider
          size="sm"
          showValue={false}
          value={zoom}
          min={ZOOM_SLIDER.min}
          max={ZOOM_SLIDER.max}
          step={ZOOM_SLIDER.step}
          onChange={(_event, next) => setZoom(Array.isArray(next) ? (next[0] ?? 0) : next)}
          aria-label={copy.display.cardZoom}
          data-testid={`${testIdPrefix}-card-zoom`}
        />
      </Box>
      <GridViewOutlinedIcon sx={{ fontSize: sxRem(20) }} />
    </Box>
  );
}
