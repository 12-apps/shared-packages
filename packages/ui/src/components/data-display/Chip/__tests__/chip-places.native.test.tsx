/** An outlined Chip read where other components put it, on native (FUT-8232). */
import { placesCases } from './chip-places.cases';
import { Box } from '../../../layout/Box/Box.native';
import { ScheduleGrid } from '../../ScheduleGrid/ScheduleGrid.native';
import { Tooltip } from '../../Tooltip/Tooltip.native';
import { Chip } from '../Chip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

placesCases({ Chip, Box, Tooltip, ScheduleGrid, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
