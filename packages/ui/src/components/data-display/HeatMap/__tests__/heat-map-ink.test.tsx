/** A heat map reads at the contrast the theme declares, on the web (FUT-8239). */
import { heatMapInkCases } from './heat-map-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { HeatMap } from '../HeatMap';
import { UiProvider } from '../../../../provider/UiProvider';

heatMapInkCases({
  HeatMap,
  Box,
  ringOf: (marked) => getComputedStyle(marked).outlineColor,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
});
