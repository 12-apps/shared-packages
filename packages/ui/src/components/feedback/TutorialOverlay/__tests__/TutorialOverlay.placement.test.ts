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

  it('turns to the opposite side when the side asked for has no room, rather than covering the target', () => {
    expect(placeTutorialCard({ top: 10, left: 0, width: 20, height: 20 }, CARD, 'top', 16, PHONE)).toEqual({
      position: { top: 46, left: 16 },
      placement: 'bottom',
      arrow: 0,
    });
    expect(placeTutorialCard({ top: 620, left: 300, width: 20, height: 20 }, CARD, 'bottom', 16, PHONE)).toEqual({
      position: { top: 504, left: 104 },
      placement: 'top',
      arrow: 200,
    });
    expect(placeTutorialCard({ top: 300, left: 20, width: 40, height: 40 }, { width: 50, height: 100 }, 'left', 16, PHONE).placement).toBe('right');
    expect(placeTutorialCard({ top: 300, left: 260, width: 40, height: 40 }, { width: 50, height: 100 }, 'right', 16, PHONE).placement).toBe('left');
  });

  it('keeps the side asked for while the card fits there, to the clearance', () => {
    expect(placeTutorialCard({ top: 132, left: 110, width: 100, height: 40 }, CARD, 'top', 16, PHONE).placement).toBe('top');
    expect(placeTutorialCard({ top: 131, left: 110, width: 100, height: 40 }, CARD, 'top', 16, PHONE).placement).toBe('bottom');
  });

  it('takes another side the card fits on when neither the side asked for nor its opposite has room, else the roomiest', () => {
    const tall = { width: 120, height: 314 };
    const sell = { top: 133, left: 16, width: 105, height: 48 };
    const short = { width: 390, height: 480 };
    expect(placeTutorialCard(sell, tall, 'top', 16, short).placement).toBe('right');
    // Wider than the room on either flank too: the most room wins, below.
    expect(placeTutorialCard(sell, { width: 288, height: 314 }, 'top', 16, short).placement).toBe('bottom');
  });

  it('sets the review’s "Vender" card (top asked for, at y133) below its button on a phone, off the button above it', () => {
    const placed = placeTutorialCard({ top: 133, left: 16, width: 105, height: 48 }, { width: 288, height: 314 }, 'top', 16, { width: 390, height: 844 });
    expect(placed.placement).toBe('bottom');
    expect(placed.position.top).toBe(197);
  });

  it('holds the card inside the viewport by the clearance, whatever the side works out to', () => {
    expect(placeTutorialCard({ top: 300, left: 0, width: 20, height: 20 }, CARD, 'bottom', 16, PHONE).position).toEqual({ top: 336, left: 16 });
    expect(placeTutorialCard({ top: 300, left: 300, width: 20, height: 20 }, CARD, 'top', 16, PHONE).position).toEqual({ top: 184, left: 104 });
  });

  it('puts an unknown side at the top-left edge', () => {
    expect(placeTutorialCard({ top: 300, left: 110, width: 100, height: 40 }, CARD, 'center', 16, PHONE)).toEqual({
      position: { top: 16, left: 16 },
      placement: 'center',
      arrow: null,
    });
  });

  describe('the arrow', () => {
    it('sits at the card’s centre while the card is centred on the target', () => {
      const target = { top: 300, left: 110, width: 100, height: 40 };
      expect(placeTutorialCard(target, CARD, 'bottom', 16, PHONE, 12).arrow).toBe(100);
      expect(placeTutorialCard(target, { width: 50, height: 100 }, 'right', 16, PHONE, 12).arrow).toBe(50);
    });

    it('follows the target’s centre once the card is clamped sideways, as the ticket’s target near the left edge', () => {
      // The card is held 16px from the left edge; the target's centre is 40px in: 24px along the card.
      expect(placeTutorialCard({ top: 40, left: 20, width: 40, height: 40 }, CARD, 'bottom', 16, PHONE, 12)).toEqual({
        position: { top: 96, left: 16 },
        placement: 'bottom',
        arrow: 24,
      });
      // Near the right edge, above: the target's centre is 290px in, and the card starts at 104.
      expect(placeTutorialCard({ top: 300, left: 270, width: 40, height: 40 }, CARD, 'top', 16, PHONE, 12).arrow).toBe(186);
    });

    it('follows the target’s centre down the card’s side once the card is clamped up or down', () => {
      // A card to the right of a target near the top: held 16px down, the target's centre is at 30.
      const placed = placeTutorialCard({ top: 10, left: 20, width: 40, height: 40 }, { width: 50, height: 100 }, 'right', 16, PHONE, 12);
      expect(placed.position.top).toBe(16);
      expect(placed.arrow).toBe(14);
    });

    it('stays the inset inside the card’s corners when the target’s centre is past them', () => {
      expect(placeTutorialCard({ top: 40, left: 0, width: 8, height: 40 }, CARD, 'bottom', 16, PHONE, 12).arrow).toBe(12);
      expect(placeTutorialCard({ top: 300, left: 312, width: 8, height: 40 }, CARD, 'top', 16, PHONE, 12).arrow).toBe(188);
    });

    it('keeps to the card’s middle when the card is shorter than both insets', () => {
      expect(placeTutorialCard({ top: 0, left: 20, width: 40, height: 40 }, { width: 50, height: 20 }, 'right', 16, PHONE, 12).arrow).toBe(10);
      const low = { top: PHONE.height - 40, left: 20, width: 40, height: 40 };
      expect(placeTutorialCard(low, { width: 50, height: 20 }, 'right', 16, PHONE, 12).arrow).toBe(10);
    });
  });
});
