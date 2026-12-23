import { describe, expect, it } from 'vitest';

import { placeTutorialCard } from '../TutorialOverlay.placement';

const PHONE = { width: 320, height: 640 };
const CARD = { width: 200, height: 100 };

describe('placeTutorialCard', () => {
  it('takes the side with the most room on auto, and keeps the first of top, bottom, left, right on a tie', () => {
    expect(placeTutorialCard({ top: 40, left: 100, width: 120, height: 40 }, CARD, 'auto', 16, PHONE).placement).toBe('bottom');
    expect(placeTutorialCard({ top: 560, left: 100, width: 120, height: 40 }, CARD, 'auto', 16, PHONE).placement).toBe('top');
    expect(placeTutorialCard({ top: 300, left: 0, width: 20, height: 40 }, CARD, 'auto', 16, PHONE).placement).toBe('top');
    expect(placeTutorialCard({ top: 0, left: 0, width: 320, height: 640 }, CARD, 'auto', 16, PHONE).placement).toBe('top');
  });

  it('sets the card beside the target on the side asked for, by the clearance', () => {
    const target = { top: 300, left: 110, width: 100, height: 40 };
    expect(placeTutorialCard(target, CARD, 'top', 16, PHONE).position).toEqual({ top: 184, left: 60 });
    expect(placeTutorialCard(target, CARD, 'bottom', 16, PHONE).position).toEqual({ top: 356, left: 60 });
    expect(placeTutorialCard(target, { width: 50, height: 100 }, 'left', 16, PHONE).position).toEqual({ top: 270, left: 44 });
    expect(placeTutorialCard(target, { width: 50, height: 100 }, 'right', 16, PHONE).position).toEqual({ top: 270, left: 226 });
  });

  it('holds the card inside the viewport by the clearance, whatever the side works out to', () => {
    expect(placeTutorialCard({ top: 10, left: 0, width: 20, height: 20 }, CARD, 'top', 16, PHONE).position).toEqual({ top: 16, left: 16 });
    expect(placeTutorialCard({ top: 620, left: 300, width: 20, height: 20 }, CARD, 'bottom', 16, PHONE).position).toEqual({ top: 524, left: 104 });
  });

  it('puts an unknown side at the top-left edge', () => {
    expect(placeTutorialCard({ top: 300, left: 110, width: 100, height: 40 }, CARD, 'center', 16, PHONE)).toEqual({
      position: { top: 16, left: 16 },
      placement: 'center',
    });
  });
});
