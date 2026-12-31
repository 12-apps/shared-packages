import { useState } from 'react';

import { heldPillFace, type PillFace } from './MultiSelectDropdown.base';

interface HeldPillFace {
  /** What the pill draws now. */
  pillFace: PillFace;
  /** Call as the menu opens. */
  holdFace: () => void;
  /** Call as the menu closes. */
  releaseFace: () => void;
}

/** The face of a filter pill; one that `holdsStill` keeps, until its menu closes, the face it opened with. */
export function useHeldPillFace(label: string, holdsStill: boolean, now: PillFace): HeldPillFace {
  const [opened, setOpened] = useState<PillFace | null>(null);
  return {
    pillFace: heldPillFace(label, opened, now),
    holdFace: () => {
      if (holdsStill) setOpened(now);
    },
    releaseFace: () => setOpened(null),
  };
}
