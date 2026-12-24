import { describeScheduleOnAGround, type ScheduleParts } from './schedule-on-a-ground.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box.native';
import { nativeGradient } from '../../../layout/Card/Card.look.native';
import { Card } from '../../../layout/Card/Card.native';
import { Chip } from '../../Chip/Chip.native';
import { DayRuler } from '../../DayRuler/DayRuler.native';
import { ScheduleGrid } from '../ScheduleGrid.native';

const hatch = (band: HTMLElement): string =>
  Array.from(band.querySelectorAll('pattern rect'), (stripe) => stripe.getAttribute('fill') ?? '').join();

describeScheduleOnAGround('native', { hatch, painted: (theme: UiTheme) => nativeGradient(theme, true).grounds, Box, Card, Chip, DayRuler, ScheduleGrid, Provider: UiProvider } as unknown as ScheduleParts);
