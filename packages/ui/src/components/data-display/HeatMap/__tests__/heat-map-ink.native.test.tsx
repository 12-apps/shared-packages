/** A heat map reads at the contrast the theme declares, on native (FUT-8239). */
import { heatMapInkCases } from './heat-map-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { HeatMap } from '../HeatMap.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

heatMapInkCases({
  HeatMap,
  Box,
  ringOf: (marked) => getComputedStyle(marked.lastElementChild!).borderTopColor,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
});
