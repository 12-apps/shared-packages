/**
 * The DataViews layout state on the native renderer. The state, what is
 * remembered and how a layout is pinned are the web's, from
 * `data-views-layout.core.tsx`; the choice is remembered in the library's
 * `utility/Storage` (the host's `StorageProvider`, memory without one) where
 * the web uses `localStorage`.
 */
import type React from 'react';

import GridViewOutlined from '../../../icons/glyphs/GridViewOutlined';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { seenThrough } from '../../../platform/inline-level';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Slider } from '../../form/Slider/Slider.native';
import { Box } from '../../layout/Box/Box.native';
import { useStorage } from '../../utility/Storage/Storage.native';

import { useDataViewsCopy } from './data-views-copy-context';
import {
  LayoutStateProvider,
  ZOOM_SLIDER,
  useDataViewsLayout,
  zoomApplies,
  type LayoutProviderProps,
} from './data-views-layout.core';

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
  type DataViewsLayoutValue,
} from './data-views-layout.core';

/**
 * Provides the view-type state, seeded as on the web: the applied saved view's
 * layout, then the remembered cross-screen choice, then `defaultLayout`, each
 * pinned to what this table can draw.
 */
export function DataViewsLayoutProvider(props: LayoutProviderProps): React.JSX.Element {
  return <LayoutStateProvider {...props} store={useStorage()} />;
}
(DataViewsLayoutProvider as InlineLevel).inlineLevel = seenThrough;

/** The slider's track, in design px, as the web's. */
const ZOOM_TRACK_WIDTH = 88;

/**
 * The card-size slider for the toolbar, in the card-based layouts ("Grade" and
 * "Quadro") only: a list row is sized by its content, so in "Lista" and
 * "Tabela" a slider would move and change nothing. Hidden below `sm`, where the
 * cards are a single column whatever their size, as the web's is.
 */
export function DataViewsZoomSlider({ testIdPrefix }: { testIdPrefix: string }): React.JSX.Element | null {
  const { layout, zoom, setZoom } = useDataViewsLayout();
  const copy = useDataViewsCopy();
  const theme = useUiTheme();
  const narrow = useBreakpointDown('sm');
  if (!zoomApplies(layout) || narrow) return null;
  const factor = theme.density.factor;
  return (
    <Box direction="row" align="center" gap={1} testID={`${testIdPrefix}-card-zoom-row`}>
      <Icon glyph={GridViewOutlined} size={14 * factor} color="neutral" />
      <Box width={ZOOM_TRACK_WIDTH * factor} direction="row" align="center">
        <Box flex={1}>
          <Slider
            size="sm"
            showValue={false}
            value={zoom}
            min={ZOOM_SLIDER.min}
            max={ZOOM_SLIDER.max}
            step={ZOOM_SLIDER.step}
            onChange={(_event, value) => setZoom(value as number)}
            aria-label={copy.display.cardZoom}
            dataTestId={`${testIdPrefix}-card-zoom`}
          />
        </Box>
      </Box>
      <Icon glyph={GridViewOutlined} size={20 * factor} color="neutral" />
    </Box>
  );
}
(DataViewsZoomSlider as InlineLevel).inlineLevel = true;
