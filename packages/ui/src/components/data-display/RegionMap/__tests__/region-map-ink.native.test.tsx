/** A region map's list and legend read at the contrast the theme declares, on native (FUT-8239). */
import { regionMapInkCases, regionMapWashCases } from './region-map-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { RegionMap } from '../RegionMap.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

regionMapInkCases({ RegionMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
regionMapWashCases();
