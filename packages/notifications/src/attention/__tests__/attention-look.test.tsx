// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Named here too: the mutation check finds a file's tests by their own imports, not through the shared cases.
import '../react/attention-others-list';
import { AttentionPreferencesPanel } from '../react/attention-preferences';
import { AttentionQuickSettings } from '../react/attention-quick-settings';
import { createAttentionPreferences } from '../react/preferences';
import type { AttentionPushState } from '../react/preferences-parts';

import { MESSAGES, views } from './attention-fixture';
import { entry, Listed } from './settings-and-list.cases';

/**
 * What the list and the settings look like in a browser, in the numbers the web has always drawn (FUT-9324): a port to
 * neutral props may move none of them. In MUI's own theme, so a colour here is the theme's and not a host's.
 */
const WORDS = MESSAGES.preferences;
const INK = 'rgba(0, 0, 0, 0.87)';
const DIVIDER = 'rgba(0, 0, 0, 0.12)';
const WINDOW = { width: 400, height: 600 };
const PAPER = { width: 200, height: 100 };
const PUSH_OFF: AttentionPushState = { available: true, enabled: false, enable: vi.fn() };
const PUSH_ON: AttentionPushState = { available: true, enabled: true, enable: vi.fn(), test: vi.fn() };

const css = (element: Element): CSSStyleDeclaration => getComputedStyle(element);
const first = (element: Element): Element => element.firstElementChild ?? element;

/** Of `style`, the keys `said` names: a plain object, so a mismatch prints. */
const same = (style: CSSStyleDeclaration, said: Partial<CSSStyleDeclaration>): void => {
  const read = Object.fromEntries(Object.keys(said).map((key) => [key, style[key as keyof CSSStyleDeclaration]]));
  expect(read).toEqual(said);
};

/** The outline `element` draws under the keyboard: jsdom computes no `:focus-visible`, so its rule is read. */
function focusRing(element: Element): string[] {
  const rules = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  const ring = [...element.classList].map((name) => rules.split(`.${name}:focus-visible{`)[1]?.split('}')[0]).find(Boolean);
  return ['width', 'color', 'offset'].map((part) => ring?.split(`outline-${part}:`)[1]?.split(';')[0] ?? '');
}

/** jsdom lays nothing out: the window, the papers and every anchor are given their sizes here; the page stands elsewhere. */
const anchorBox = { left: 0, top: 0, width: 0, height: 0 };
beforeEach(() => {
  vi.stubGlobal('innerWidth', WINDOW.width);
  vi.stubGlobal('innerHeight', WINDOW.height);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(PAPER.width);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(PAPER.height);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
    return (this === document.body ? { left: 0, top: 0, width: 1, height: 1 } : anchorBox) as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const paperOf = (testId: string): HTMLElement => {
  const paper = screen.getByTestId(testId).querySelector<HTMLElement>('.MuiPopover-paper');
  if (paper === null) throw new Error(`${testId} has no paper`);
  return paper;
};
const placeOf = (paper: HTMLElement): string[] => [paper.style.left, paper.style.top];

describe('the others list in a browser', () => {
  const late = async (): Promise<HTMLElement> => {
    render(<Listed entries={[entry('calm', 1, 'calm'), entry('late', 12, 'late')]} />);
    return screen.findByTestId('attention-others-late');
  };

  it('draws a row 48px tall, its marker, words and minutes on one line', async () => {
    const row = await late();
    same(css(row), {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: '10px',
      minHeight: '48px',
      width: '100%',
      padding: '6px 8px',
      borderWidth: '0px',
      borderStyle: 'solid',
      borderRadius: '4px',
      cursor: 'pointer',
      backgroundColor: 'rgb(254, 243, 235)',
    });
    expect(focusRing(row)).toEqual(['2px', '#1976d2', '0px']);
  });

  it('marks a late row with a square and a calm one with a dot', async () => {
    const square = css(first(await late()));
    same(square, { width: '12px', height: '12px', flexShrink: '0', borderRadius: '2px', backgroundColor: 'rgb(237, 108, 2)' });
    same(css(first(screen.getByTestId('attention-others-calm'))), { borderRadius: '50%', backgroundColor: 'rgb(46, 125, 50)' });
  });

  it('stacks a row over its own actions, 4px apart, as an item of the list', async () => {
    const acting = { ...views, sample: { ...views.sample, renderActions: () => 'call' } };
    render(<Listed entries={[entry('own', 1, 'late')]} views={acting} />);
    const item = (await screen.findByTestId('attention-others-own')).parentElement;
    if (item === null) throw new Error('the row stands in no item');
    expect([item.tagName, item.getAttribute('role')]).toEqual(['LI', 'listitem']);
    same(css(item), { display: 'flex', flexDirection: 'column', gap: '4px' });
  });

  it('stands over a dock in the lower half, 10px clear of it, its outer edges in line, and keeps to the room there', async () => {
    Object.assign(anchorBox, { left: 300, top: 500, width: 56, height: 56 });
    await late();
    const paper = paperOf('attention-others-list');
    expect(placeOf(paper)).toEqual([`${356 - PAPER.width}px`, `${500 - 10 - PAPER.height}px`]);
    expect(css(paper).maxHeight).toContain(`${500 - 10 - 8 + 2}px`);
    expect(css(paper).borderRadius).toBe('0.75rem');
  });
});

describe('the quick settings in a browser', () => {
  const store = (sound: 'off' | 'late') => {
    const made = createAttentionPreferences({ storageKey: `look-${sound}` });
    made.write({ sound });
    return made;
  };
  const opened = (sound: 'off' | 'late' = 'late'): HTMLElement => {
    Object.assign(anchorBox, { left: 340, top: 10, width: 44, height: 44 });
    render(<AttentionQuickSettings store={store(sound)} messages={WORDS} push={PUSH_OFF} />);
    const bell = screen.getByTestId('attention-quick-settings');
    fireEvent.click(bell);
    return bell;
  };

  it('draws the bell as a round 44px button on the paper', () => {
    const bell = opened();
    same(css(bell), {
      width: '44px',
      height: '44px',
      padding: '0px',
      flexShrink: '0',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: '1px',
      borderColor: DIVIDER,
      borderRadius: '50%',
      backgroundColor: 'rgb(255, 255, 255)',
      cursor: 'pointer',
    });
    expect(focusRing(bell)).toEqual(['2px', '#1976d2', '2px']);
  });

  it.each([
    ['late', 'alerts-on'],
    ['off', 'alerts-off'],
  ] as const)('with the sound %s draws the bell %s, two strokes of 2 in the body ink', (sound, glyph) => {
    const drawing = first(opened(sound));
    expect(drawing.getAttribute('data-icon')).toBe(glyph);
    expect([...drawing.children].map((stroke) => stroke.getAttribute('stroke-width'))).toEqual(['2', '2']);
    expect(css(drawing).color).toBe(INK);
  });

  it('drops the choices 8px under the bell, its right edges in line, and keeps them to the room there', () => {
    opened();
    const paper = paperOf('attention-quick-settings-panel');
    expect(placeOf(paper)).toEqual([`${384 - PAPER.width}px`, `${54 + 8}px`]);
    expect(css(paper).maxHeight).toContain(`${WINDOW.height - 8 - 62 + 2}px`);
    expect(css(paper).borderRadius).toBe('0.75rem');
  });

  it('draws the three parts as one track, the chosen one inverted and an absent one faded', () => {
    opened();
    const track = screen.getByTestId('attention-quick-sound');
    same(css(track), { flexDirection: 'row', gap: '2px', padding: '2px', borderWidth: '1px', borderColor: DIVIDER, borderRadius: '8px' });
    const [off, chosen] = within(track).getAllByRole('button');
    if (off === undefined || chosen === undefined) throw new Error('the track has no parts');
    same(css(chosen), {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      minHeight: '36px',
      minWidth: '0rem',
      paddingLeft: '4px',
      paddingRight: '4px',
      borderWidth: '0px',
      borderStyle: 'solid',
      borderRadius: '6px',
      cursor: 'pointer',
      backgroundColor: INK,
    });
    expect(focusRing(chosen)).toEqual(['2px', '#1976d2', '1px']);
    expect(css(off).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect([chosen.getAttribute('type'), chosen.title, css(first(chosen)).color]).toEqual(['button', WORDS.sound.levels.late, 'rgb(255, 255, 255)']);
    const absent = within(screen.getByTestId('attention-quick-push')).getByRole('button', { name: WORDS.push.levels.all });
    expect([css(absent).cursor, css(first(absent)).color]).toEqual(['default', 'rgba(0, 0, 0, 0.38)']);
  });
});

describe('the settings panel in a browser', () => {
  const draw = (push: AttentionPushState): void => {
    render(<AttentionPreferencesPanel store={createAttentionPreferences({ storageKey: 'look-panel' })} messages={WORDS} push={push} />);
  };

  it('writes a hint at 13px in the quiet ink, and a warning in the amber of words', () => {
    draw(PUSH_ON);
    const warning = css(screen.getByText(WORDS.vibration.unavailable));
    same(warning, { fontSize: '0.8125rem', lineHeight: '1.4', color: 'rgb(185, 84, 2)' });
    expect(Number.parseFloat(warning.letterSpacing)).toBeCloseTo(0.01154, 4);
    expect(css(screen.getByText(WORDS.position.resting)).color).toBe('rgba(0, 0, 0, 0.6)');
  });

  it('draws each level as a tile, its three radios one choice by name', () => {
    draw(PUSH_ON);
    const radios = within(screen.getByRole('radiogroup', { name: WORDS.sound.title })).getAllByRole<HTMLInputElement>('radio');
    expect(radios.map((radio) => radio.name)).toEqual(Array.from({ length: 3 }, () => 'attention-sound'));
    const tile = radios[0]?.closest('label');
    expect(tile && css(tile).minHeight).toBe('3rem');
  });

  it('stacks its sections 16px apart, and lays an action in a row', () => {
    draw(PUSH_ON);
    same(css(screen.getByTestId('attention-preferences')), { display: 'flex', flexDirection: 'column', gap: '16px' });
    const line = screen.getByRole('button', { name: WORDS.push.test }).parentElement;
    if (line === null) throw new Error('the action stands on no line');
    same(css(line), { display: 'flex', flexDirection: 'row' });
  });

  it('draws the two actions 44px to a thumb: a quiet outline, and a fill to ask for permission', () => {
    draw(PUSH_ON);
    const quiet = css(screen.getByRole('button', { name: WORDS.push.test }));
    same(quiet, { fontSize: '0.8125rem', paddingLeft: '0.5625rem', borderColor: DIVIDER });
    expect(quiet.minHeight).toBe('44px');
    cleanup();
    draw(PUSH_OFF);
    same(css(screen.getByRole('button', { name: WORDS.push.enable })), { paddingLeft: '0.625rem', minHeight: '44px' });
  });
});
