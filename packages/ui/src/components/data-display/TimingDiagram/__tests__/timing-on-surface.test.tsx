import { timingOnASurface } from './timing-on-surface.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import { useUiTheme } from '../../../../provider/use-ui-theme';
import { Card } from '../../../layout/Card/Card';
import { TimingDiagram } from '../TimingDiagram';

timingOnASurface({ Diagram: TimingDiagram, Card, Provider: UiProvider, useTheme: useUiTheme, barEnd: 0.8 });
