import { drawsUnreadableColours } from './unreadable-brand.cases';
import { UiProvider } from '../../../provider/UiProvider';
import { Chart } from '../Chart/Chart';
import { RegionMap } from '../RegionMap/RegionMap';
import { Timeline } from '../Timeline/Timeline';

drawsUnreadableColours({ Chart, Timeline, RegionMap }, (theme, scene) => <UiProvider theme={theme}>{scene}</UiProvider>);
