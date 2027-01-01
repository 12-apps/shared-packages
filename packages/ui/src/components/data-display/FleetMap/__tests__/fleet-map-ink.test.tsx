/** A roster reads at the contrast the theme declares, on the web (FUT-8239). */
import { fleetMapInkCases } from './fleet-map-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { FleetMap } from '../FleetMap';
import { UiProvider } from '../../../../provider/UiProvider';

fleetMapInkCases({ FleetMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
