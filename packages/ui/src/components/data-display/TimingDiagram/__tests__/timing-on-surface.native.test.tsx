import { timingOnASurface } from './timing-on-surface.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { Card } from '../../../layout/Card/Card.native';
import { TimingDiagram } from '../TimingDiagram.native';

timingOnASurface({ Diagram: TimingDiagram, Card, Provider: UiProvider, useTheme: useUiTheme });
