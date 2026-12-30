/** An outlined Chip read where other components put it, on the web (FUT-8232). */
import { placesCases } from './chip-places.cases';
import { Box } from '../../../layout/Box/Box';
import { ScheduleGrid } from '../../ScheduleGrid/ScheduleGrid';
import { Tooltip } from '../../Tooltip/Tooltip';
import { Chip } from '../Chip';
import { UiProvider } from '../../../../provider/UiProvider';

placesCases({ Chip, Box, Tooltip, ScheduleGrid, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
