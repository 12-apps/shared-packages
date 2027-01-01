/** A roster reads at the contrast the theme declares, on native (FUT-8239). */
import { fleetMapInkCases } from './fleet-map-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { FleetMap } from '../FleetMap.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

fleetMapInkCases({ FleetMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
