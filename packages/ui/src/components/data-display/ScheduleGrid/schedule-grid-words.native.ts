import type { ScheduleGridLabels as SharedLabels } from './ScheduleGrid.labels';
import { EN_US_SCHEDULE_GRID_LABELS } from './ScheduleGrid.en-US';
import { PT_BR_SCHEDULE_GRID_LABELS } from './ScheduleGrid.pt-BR';

/** The web's words, and the names of what a screen reader can do to a block: a browser has keys for it. */
export interface ScheduleGridLabels extends SharedLabels {
  moveBack: string;
  moveOn: string;
  copyBack: string;
  copyOn: string;
  /** While a finger holds a block: let go of it where it was. */
  cancelDrag: string;
  /** Said after {@link cancelDrag}. */
  dragCancelled: string;
}

export const EN_US_GRID_WORDS: ScheduleGridLabels = {
  ...EN_US_SCHEDULE_GRID_LABELS,
  moveBack: 'Move to the previous day',
  moveOn: 'Move to the next day',
  copyBack: 'Copy to the previous day',
  copyOn: 'Copy to the next day',
  cancelDrag: 'Cancel the drag',
  dragCancelled: 'Drag cancelled',
};

/** Both packs, under the web's name: a pt-BR host passes `SCHEDULE_GRID_LABELS['pt-BR']` to `labels`. */
export const SCHEDULE_GRID_LABELS: { readonly 'pt-BR': ScheduleGridLabels; readonly 'en-US': ScheduleGridLabels } = {
  'pt-BR': {
    ...PT_BR_SCHEDULE_GRID_LABELS,
    moveBack: 'Mover para o dia anterior',
    moveOn: 'Mover para o dia seguinte',
    copyBack: 'Copiar para o dia anterior',
    copyOn: 'Copiar para o dia seguinte',
    cancelDrag: 'Cancelar o arraste',
    dragCancelled: 'Arraste cancelado',
  },
  'en-US': EN_US_GRID_WORDS,
};
