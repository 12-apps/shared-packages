import { drawsUnreadableColours } from './unreadable-brand.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Chart } from '../Chart/Chart.native';
import { RegionMap } from '../RegionMap/RegionMap.native';
import { Timeline } from '../Timeline/Timeline.native';

drawsUnreadableColours({ Chart, Timeline, RegionMap }, (theme, scene) => <UiProvider theme={theme}>{scene}</UiProvider>);
