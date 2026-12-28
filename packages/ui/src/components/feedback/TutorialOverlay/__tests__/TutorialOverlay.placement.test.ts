import { describe, expect, it } from 'vitest';

import { coversTarget, placeTutorialCard } from '../TutorialOverlay.placement';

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
      // 610px below the target less both clearances.
      maxHeight: 578,
    });
    expect(placeTutorialCard({ top: 620, left: 300, width: 20, height: 20 }, CARD, 'bottom', 16, PHONE)).toEqual({
      position: { top: 504, left: 104 },
      placement: 'top',
      arrow: 200,
      maxHeight: 588,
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
      maxHeight: 608,
    });
  });

  describe('the arrow', () => {
    it('sits at the card’s centre while the card is centred on the target', () => {
      const target = { top: 300, left: 110, width: 100, height: 40 };
      expect(placeTutorialCard(target, CARD, 'bottom', 16, PHONE, { arrowInset: 12 }).arrow).toBe(100);
      expect(placeTutorialCard(target, { width: 50, height: 100 }, 'right', 16, PHONE, { arrowInset: 12 }).arrow).toBe(50);
    });

    it('follows the target’s centre once the card is clamped sideways, as the ticket’s target near the left edge', () => {
      // The card is held 16px from the left edge; the target's centre is 40px in: 24px along the card.
      expect(placeTutorialCard({ top: 40, left: 20, width: 40, height: 40 }, CARD, 'bottom', 16, PHONE, { arrowInset: 12 })).toEqual({
        position: { top: 96, left: 16 },
        placement: 'bottom',
        arrow: 24,
        maxHeight: 528,
      });
      // Near the right edge, above: the target's centre is 290px in, and the card starts at 104.
      expect(placeTutorialCard({ top: 300, left: 270, width: 40, height: 40 }, CARD, 'top', 16, PHONE, { arrowInset: 12 }).arrow).toBe(186);
    });

    it('follows the target’s centre down the card’s side once the card is clamped up or down', () => {
      // A card to the right of a target near the top: held 16px down, the target's centre is at 30.
      const placed = placeTutorialCard({ top: 10, left: 20, width: 40, height: 40 }, { width: 50, height: 100 }, 'right', 16, PHONE, { arrowInset: 12 });
      expect(placed.position.top).toBe(16);
      expect(placed.arrow).toBe(14);
    });

    it('stays the inset inside the card’s corners when the target’s centre is past them', () => {
      expect(placeTutorialCard({ top: 40, left: 0, width: 8, height: 40 }, CARD, 'bottom', 16, PHONE, { arrowInset: 12 }).arrow).toBe(12);
      expect(placeTutorialCard({ top: 300, left: 312, width: 8, height: 40 }, CARD, 'top', 16, PHONE, { arrowInset: 12 }).arrow).toBe(188);
    });

    it('keeps to the card’s middle when the card is shorter than both insets', () => {
      expect(placeTutorialCard({ top: 0, left: 20, width: 40, height: 40 }, { width: 50, height: 20 }, 'right', 16, PHONE, { arrowInset: 12 }).arrow).toBe(10);
      const low = { top: PHONE.height - 40, left: 20, width: 40, height: 40 };
      expect(placeTutorialCard(low, { width: 50, height: 20 }, 'right', 16, PHONE, { arrowInset: 12 }).arrow).toBe(10);
    });
  });

  describe('the room on its side', () => {
    // A 320×480 phone with the ticket's tall target: 200px above it, 180px below, too little for a 200px card on either.
    const SHORT = { width: 320, height: 480 };
    const tall = { top: 200, left: 16, width: 120, height: 100 };
    const card = { width: 288, height: 200 };

    it('caps the card on top or bottom at the room between the target and the edge, and on a side or none at the viewport', () => {
      const short = { width: 288, height: 100 };
      expect(placeTutorialCard(tall, short, 'top', 16, SHORT).maxHeight).toBe(168);
      expect(placeTutorialCard(tall, short, 'bottom', 16, SHORT).maxHeight).toBe(148);
      expect(placeTutorialCard({ top: 300, left: 20, width: 40, height: 40 }, { width: 50, height: 100 }, 'right', 16, PHONE).maxHeight).toBe(608);
      expect(placeTutorialCard(tall, card, 'center', 16, SHORT).maxHeight).toBe(448);
      // A target that fills the screen leaves no room, never a negative one.
      expect(placeTutorialCard({ top: 0, left: 0, width: 320, height: 480 }, card, 'top', 16, SHORT).maxHeight).toBe(0);
    });

    it('sets a card that fits to its room at that height, beside its target rather than over it', () => {
      // The most room is above: the card, 168px there, ends 16px above the target's top.
      expect(placeTutorialCard(tall, card, 'auto', 16, SHORT, { fitsToRoom: true })).toEqual({
        position: { top: 16, left: 16 },
        placement: 'top',
        arrow: 60,
        maxHeight: 168,
      });
      // Asked for below, with no room for its whole height on any side: the side with the most room, above, takes it.
      const below = placeTutorialCard(tall, card, 'bottom', 16, SHORT, { fitsToRoom: true });
      expect(below.placement).toBe('top');
      expect(below.position.top + below.maxHeight).toBe(tall.top - 16);
      // More room below: the card, 168px there, starts 16 under the target rather than being pushed up over it.
      const lower = { top: 180, left: 16, width: 120, height: 100 };
      expect(placeTutorialCard(lower, card, 'auto', 16, SHORT, { fitsToRoom: true }).position.top).toBe(296);
      expect(placeTutorialCard(lower, card, 'auto', 16, SHORT).position.top).toBe(264);
      // Beside a target near the bottom, a card taller than the screen is capped at 608: the arrow stays inside that height.
      const beside = placeTutorialCard({ top: 620, left: 20, width: 40, height: 20 }, { width: 50, height: 700 }, 'right', 16, PHONE, { arrowInset: 12, fitsToRoom: true });
      expect(beside.maxHeight).toBe(608);
      expect(beside.arrow).toBe(596);
      // Once capped, the card measures at its room, fits there, and stays put.
      expect(placeTutorialCard(tall, { width: 288, height: 168 }, 'bottom', 16, SHORT, { fitsToRoom: true })).toEqual(below);
    });

    describe('on a phone too short for the card’s header and footer beside its target', () => {
      // The ShortScreen story: the target "Caixa" across the screen at y 90–148. The card is 360px tall, and 300 of
      // it (its title, its controls and a line of its body) has to stay in reach.
      const caixa = { top: 90, left: 16, width: 288, height: 58 };
      const tallCard = { width: 288, height: 360 };
      const least = { fitsToRoom: true, leastHeight: 300 };
      /** Every control in the card inside the layer: the card's top and its capped height inside both clearances. */
      const inReach = (viewport: { width: number; height: number }) => {
        const placed = placeTutorialCard(caixa, tallCard, 'auto', 16, viewport, least);
        const height = Math.min(tallCard.height, placed.maxHeight);
        expect(placed.maxHeight).toBeGreaterThanOrEqual(least.leastHeight);
        expect(placed.position.top).toBeGreaterThanOrEqual(16);
        expect(placed.position.top + height).toBeLessThanOrEqual(viewport.height - 16);
        return placed;
      };

      it('at 320×420, with 240px below and 58 above, caps it at the layer less both clearances, over its target, with no arrow', () => {
        expect(inReach({ width: 320, height: 420 })).toEqual({ position: { top: 44, left: 16 }, placement: 'bottom', arrow: null, maxHeight: 388 });
      });

      it('at 320×380, with 200px below, caps it at 348 from the top clearance, so its controls stay on the screen', () => {
        expect(inReach({ width: 320, height: 380 })).toEqual({ position: { top: 16, left: 16 }, placement: 'bottom', arrow: null, maxHeight: 348 });
        // Measured again at that cap, it stays put.
        expect(placeTutorialCard(caixa, { width: 288, height: 348 }, 'auto', 16, { width: 320, height: 380 }, least).position).toEqual({ top: 16, left: 16 });
      });

      it('keeps it beside its target when a side holds its least height, below or beside', () => {
        // 320×480: 300px below, just its least: below the target at that height.
        expect(placeTutorialCard(caixa, tallCard, 'auto', 16, { width: 320, height: 480 }, least)).toMatchObject({ position: { top: 164 }, placement: 'bottom', maxHeight: 300 });
        // 460×400: the most room is below (228), short of 300; the right of a 214px target holds the 190px card at 368.
        const wide = placeTutorialCard({ top: 100, left: 16, width: 214, height: 40 }, { width: 190, height: 360 }, 'auto', 16, { width: 460, height: 400 }, least);
        expect(wide).toMatchObject({ position: { top: 16, left: 246 }, placement: 'right', maxHeight: 368 });
        expect(wide.arrow).not.toBeNull();
      });

      it('leaves a caller that names no least height, and the web, as before', () => {
        expect(placeTutorialCard(caixa, tallCard, 'auto', 16, { width: 320, height: 380 }, { fitsToRoom: true }).maxHeight).toBe(200);
        expect(placeTutorialCard(caixa, tallCard, 'auto', 16, { width: 320, height: 380 })).toEqual(placeTutorialCard(caixa, tallCard, 'auto', 16, { width: 320, height: 380 }, { leastHeight: 300 }));
      });
    });

    it('keeps a card that fits where it was, and leaves a caller that does not cap it as before', () => {
      const target = { top: 300, left: 110, width: 100, height: 40 };
      expect(placeTutorialCard(target, CARD, 'top', 16, PHONE, { fitsToRoom: true }).position).toEqual({ top: 184, left: 60 });
      expect(placeTutorialCard(target, CARD, 'bottom', 16, PHONE, { fitsToRoom: true }).position).toEqual({ top: 356, left: 60 });
      // The web keeps its whole height: clamped inside the screen, as it always was.
      expect(placeTutorialCard(tall, card, 'top', 16, SHORT).position).toEqual({ top: 16, left: 16 });
      expect(placeTutorialCard(tall, card, 'bottom', 16, SHORT).position).toEqual({ top: 16, left: 16 });
    });
  });
});

describe('coversTarget', () => {
  // A 100×100 card at (100, 100), capped at 80 where it went: it spans x 100–200 and y 100–180.
  const placed = { position: { top: 100, left: 100 }, placement: 'left', arrow: 50, maxHeight: 80 };
  const card = { width: 100, height: 100 };
  const box = (left: number, top: number, width = 10, height = 10) => ({ left, top, width, height });

  it('covers a target inside the card, or any part of one', () => {
    expect(coversTarget(placed, card, box(140, 140))).toBe(true);
    expect(coversTarget(placed, card, box(95, 95))).toBe(true);
    expect(coversTarget(placed, card, box(195, 175))).toBe(true);
  });

  it('leaves a target that only touches an edge, on each of the four', () => {
    expect(coversTarget(placed, card, box(90, 140))).toBe(false);
    expect(coversTarget(placed, card, box(200, 140))).toBe(false);
    expect(coversTarget(placed, card, box(140, 90))).toBe(false);
    expect(coversTarget(placed, card, box(140, 180))).toBe(false);
  });

  it('measures the card at its cap, or at its own height when that is shorter', () => {
    // Under the 80px cap but inside the card's 100px: not covered.
    expect(coversTarget(placed, card, box(140, 185))).toBe(false);
    // A 60px card under an 80px cap ends at 160.
    expect(coversTarget(placed, { width: 100, height: 60 }, box(140, 165))).toBe(false);
    expect(coversTarget(placed, { width: 100, height: 60 }, box(140, 155))).toBe(true);
  });

  it('never finds a card placed on a side with room over its target', () => {
    const target = box(100, 300, 120, 40);
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const at = placeTutorialCard(target, { width: 100, height: 100 }, side, 16, { width: 800, height: 800 });
      expect(coversTarget(at, { width: 100, height: 100 }, target)).toBe(false);
    }
  });
});
