import { rawWordsCases } from './raw-words.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Ledger, TagList } from '../../data-display/CardKit/list-card-parts.native';
import { Stepper } from '../../data-display/Stepper/Stepper.native';
import { Box } from '../Box/Box.native';
import { Dashboard } from '../Dashboard/Dashboard.native';
import { Drawer } from '../Drawer/Drawer.native';

rawWordsCases(
  'native',
  { Box, Stepper, Ledger, TagList, Dashboard, DashboardHeader: Dashboard.Header, Drawer },
  (around, children) => <Box {...around} testID="around">{children}</Box>,
  (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
);
