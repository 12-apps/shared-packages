import { drawsUnreadableColours } from './unreadable-brand.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Chart } from '../Chart/Chart.native';
import { MapPreview } from '../MapPreview/MapPreview.native';
import { RegionMap } from '../RegionMap/RegionMap.native';
import { Timeline } from '../Timeline/Timeline.native';

drawsUnreadableColours(
  { Chart, MapPreview, RegionMap, Timeline },
  () => 'shown',
  (theme, scene) => <UiProvider theme={theme}>{scene}</UiProvider>,
  (glyph) => glyph.getAttribute('fill') ?? getComputedStyle(glyph).backgroundColor,
);
