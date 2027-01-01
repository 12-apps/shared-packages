/** A region map's list and legend read at the contrast the theme declares, on the web (FUT-8239). */
import { regionMapInkCases, regionMapWashCases } from './region-map-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { RegionMap } from '../RegionMap';
import { UiProvider } from '../../../../provider/UiProvider';

regionMapInkCases({ RegionMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
regionMapWashCases();
