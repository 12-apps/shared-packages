import { EN_US_DAY_RULER_LABELS } from './DayRuler.en-US';
import type { DayRulerLabels as SharedLabels } from './DayRuler.labels';
import { PT_BR_DAY_RULER_LABELS } from './DayRuler.pt-BR';
import { EN_US_RULER_ACTIONS } from './day-ruler-actions.en-US';
import { PT_BR_RULER_ACTIONS } from './day-ruler-actions.pt-BR';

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

export const EN_US_RULER_WORDS: DayRulerLabels = { ...EN_US_DAY_RULER_LABELS, ...EN_US_RULER_ACTIONS };

/** Both packs, under the web's name: a pt-BR host passes `DAY_RULER_LABELS['pt-BR']` to `labels`. */
export const DAY_RULER_LABELS: { readonly 'pt-BR': DayRulerLabels; readonly 'en-US': DayRulerLabels } = {
  'pt-BR': { ...PT_BR_DAY_RULER_LABELS, ...PT_BR_RULER_ACTIONS },
  'en-US': EN_US_RULER_WORDS,
};
