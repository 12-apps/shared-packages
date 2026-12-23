import { EN_US_DAY_RULER_LABELS } from './DayRuler.en-US';
import type { DayRulerLabels as SharedLabels } from './DayRuler.labels';
import { PT_BR_DAY_RULER_LABELS } from './DayRuler.pt-BR';

/** The web's words, and the names of what a screen reader can do to a block: a browser has keys for it. */
export interface DayRulerLabels extends SharedLabels {
  moveEarlier: string;
  moveLater: string;
  startEarlier: string;
  startLater: string;
  endEarlier: string;
  endLater: string;
  /** While a finger holds a block: let go of it where it was. */
  cancelDrag: string;
  /** Said after {@link cancelDrag}. */
  dragCancelled: string;
}

export const EN_US_RULER_WORDS: DayRulerLabels = {
  ...EN_US_DAY_RULER_LABELS,
  moveEarlier: 'Move earlier',
  moveLater: 'Move later',
  startEarlier: 'Start earlier',
  startLater: 'Start later',
  endEarlier: 'End earlier',
  endLater: 'End later',
  cancelDrag: 'Cancel the drag',
  dragCancelled: 'Drag cancelled',
};

/** Both packs, under the web's name: a pt-BR host passes `DAY_RULER_LABELS['pt-BR']` to `labels`. */
export const DAY_RULER_LABELS: { readonly 'pt-BR': DayRulerLabels; readonly 'en-US': DayRulerLabels } = {
  'pt-BR': {
    ...PT_BR_DAY_RULER_LABELS,
    moveEarlier: 'Mover para mais cedo',
    moveLater: 'Mover para mais tarde',
    startEarlier: 'Começar mais cedo',
    startLater: 'Começar mais tarde',
    endEarlier: 'Terminar mais cedo',
    endLater: 'Terminar mais tarde',
    cancelDrag: 'Cancelar o arraste',
    dragCancelled: 'Arraste cancelado',
  },
  'en-US': EN_US_RULER_WORDS,
};
