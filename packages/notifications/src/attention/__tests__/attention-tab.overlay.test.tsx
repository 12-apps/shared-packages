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

  it('sets the fold "−" box against the open button, never over it', () => {
    host([bell('12', 2)]);
    fireEvent.click(screen.getByTestId('attention-tab'));

    // `calc(100% - 1px)` put the 40px box one pixel over the button's own edge.
    const style = window.getComputedStyle(screen.getByTestId('attention-collapse-spot'));
    expect(style.top === '100%' || style.bottom === '100%').toBe(true);
  });
});
