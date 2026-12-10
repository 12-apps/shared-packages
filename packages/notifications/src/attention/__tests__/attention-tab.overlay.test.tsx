// @vitest-environment jsdom
/**
 * The folded tab floats over the page, flush with the right edge, so it is an
 * overlay that takes no room (ADR "an overlay takes no room"): it says so with
 * `data-ui-overlay`, and it is drawn OPAQUE — the quiet fill is a see-through
 * token, which used to let the page's own text show through the tab.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { AttentionItem } from '../core';
import { AttentionHost, createAttentionPreferences } from '../react';

import { MESSAGES, NOW, bell, registry, sample, views } from './attention-fixture';

function host(items: readonly AttentionItem[]): void {
  render(
    <AttentionHost
      registry={registry}
      views={views}
      items={items}
      now={NOW}
      messages={MESSAGES}
      preferences={createAttentionPreferences({ storageKey: `attention-overlay:${expect.getState().currentTestName ?? ''}` })}
      collapsed={{ tab: () => 'Abrir', collapse: 'Recolher', empty: 'Nada' }}
    />,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('the folded tab as an overlay', () => {
  it('says it is an overlay with nothing waiting', () => {
    host([]);

    expect(screen.getByTestId('attention-tab').hasAttribute('data-ui-overlay')).toBe(true);
  });

  it('says it is an overlay with something late', () => {
    host([bell('12', 2), sample('7', 12)]);

    expect(screen.getByTestId('attention-tab').hasAttribute('data-ui-overlay')).toBe(true);
  });

  it('lays its quiet fill over an opaque paper', () => {
    host([]);

    const style = window.getComputedStyle(screen.getByTestId('attention-tab'));
    expect(style.backgroundImage).toContain('linear-gradient');
    expect(style.backgroundColor).not.toBe('');
    expect(style.backgroundColor).not.toBe('transparent');
  });

  it('is at least 40px wide and tall, the touch floor', () => {
    host([bell('12', 2)]);

    const style = window.getComputedStyle(screen.getByTestId('attention-tab'));
    expect(parseFloat(style.width)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(style.height)).toBeGreaterThanOrEqual(40);
  });

  it('has a fold "−" at least 40px wide and tall beside the open button', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const style = window.getComputedStyle(screen.getByTestId('attention-collapse'));
    expect(parseFloat(style.width)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(style.height)).toBeGreaterThanOrEqual(40);
  });

  it('has a fold "−" at least 40px wide and tall beside "nothing to see"', () => {
    host([]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const style = window.getComputedStyle(screen.getByTestId('attention-collapse'));
    expect(parseFloat(style.width)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(style.height)).toBeGreaterThanOrEqual(40);
  });

  it('draws the fold "−" as one opaque disc, so no transparent hit area lies over the page', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const style = window.getComputedStyle(screen.getByTestId('attention-collapse'));
    expect(style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(style.borderRadius).toBe('50%');
  });

  it('sets the fold "−" a few pixels clear of the open button, never over it', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    // Its disc is its whole box now (it was a 26px disc in a 40px transparent box), so the gap main drew stays.
    const style = window.getComputedStyle(screen.getByTestId('attention-collapse-spot'));
    expect(style.top === 'calc(100% + 6px)' || style.bottom === 'calc(100% + 6px)').toBe(true);
  });

  it('takes no tap in the box between its drawn parts, only on its buttons', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    // The dock's own box, and the wrapper that sets the "−" against the button, are transparent: a tap on
    // them would be lost to the page under them (ADR 0121).
    expect(window.getComputedStyle(screen.getByTestId('attention-dock')).pointerEvents).toBe('none');
    expect(window.getComputedStyle(screen.getByTestId('attention-collapse')).pointerEvents).toBe('auto');
    expect(window.getComputedStyle(screen.getByTestId('attention-button')).pointerEvents).toBe('auto');
  });

  it('draws the open button\'s ring in a box that takes no tap, so its square corners never cover the page', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const button = screen.getByTestId('attention-button');
    const ring = button.querySelector(':scope > span > svg');
    expect(ring).not.toBeNull();
    // The ring's box is the button's whole square; only the round button under it may take the tap.
    expect(window.getComputedStyle(ring as Element).pointerEvents).toBe('none');
    expect(window.getComputedStyle(button).borderRadius).toBe('50%');
  });
});

describe('the open dock as an overlay (FUT-6400)', () => {
  const opaque = (testId: string): string => window.getComputedStyle(screen.getByTestId(testId)).backgroundColor;

  it('declares the open button, the "+N" ball and the fold "−" as overlays drawn opaque', () => {
    host([bell('12', 2), sample('7', 12)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    ['attention-button', 'attention-others', 'attention-collapse'].forEach((testId) => {
      expect(screen.getByTestId(testId).hasAttribute('data-ui-overlay')).toBe(true);
      expect(opaque(testId)).not.toBe('transparent');
      expect(opaque(testId)).not.toBe('');
    });
  });

  it('declares the "nothing to see" note an opaque overlay too', () => {
    host([]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    expect(screen.getByTestId('attention-empty').hasAttribute('data-ui-overlay')).toBe(true);
    expect(opaque('attention-empty')).toBe('rgb(255, 255, 255)');
  });

  it('writes the wait on the open button at 12px or more', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const age = screen.getByTestId('attention-button').querySelector('strong');
    expect(age).not.toBeNull();
    expect(parseFloat(window.getComputedStyle(age as Element).fontSize)).toBeGreaterThanOrEqual(12);
  });

  it('keeps the 12px wait inside the ring: at its foot the ring\'s inner chord is wider than "59 min" at 12px', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const circle = screen.getByTestId('attention-button').querySelector('svg circle');
    const outer = Number(circle?.getAttribute('r')) + Number(circle?.getAttribute('stroke-width')) / 2;
    const inner = Number(circle?.getAttribute('r')) - Number(circle?.getAttribute('stroke-width')) / 2;
    // The disc is 64px; the ring hugs its rim, and nothing of it crosses the rim.
    expect(outer).toBeLessThanOrEqual(32);
    // The block (22px glyph, 1px gap, 12px line) centred: the line's foot sits 17.5px under the centre. "59 min" at
    // 12px / 600 is about 40px wide, so the ring's inner edge must leave a chord of at least that there.
    const chord = 2 * Math.sqrt(inner * inner - 17.5 * 17.5);
    expect(chord).toBeGreaterThanOrEqual(40);
  });

  it('fits the wait at every disc a host uses: 64px fits, the 52px a host once drew does not', () => {
    host([bell('12', 2), sample('7', 12)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const circle = screen.getByTestId('attention-button').querySelector('svg circle');
    const inner = Number(circle?.getAttribute('r')) - Number(circle?.getAttribute('stroke-width')) / 2;
    // The ring is a 64-unit viewBox, so it scales with the disc; the 12px wait does not. The block is the glyph
    // (22px, or 18px on a host's small disc), a 1px gap and the 12px line, centred: its foot is half of it down.
    const chordAt = (disc: number, glyph: number): number => {
      const foot = (glyph + 1 + 12) / 2;
      const ring = (inner * disc) / 64;
      return 2 * Math.sqrt(Math.max(0, ring * ring - foot * foot));
    };
    expect(chordAt(64, 22)).toBeGreaterThanOrEqual(40);
    expect(chordAt(52, 18)).toBeLessThan(40);
  });

  it('draws the "+N" ball at least 40px wide and tall', () => {
    host([bell('12', 2), sample('7', 12)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    const style = window.getComputedStyle(screen.getByTestId('attention-others'));
    expect(parseFloat(style.minWidth)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(style.height)).toBeGreaterThanOrEqual(40);
    expect(style.borderRadius).toBe('20px');
  });
});
