/**
 * One list of what Tab stops on for every native focus walker (FUT-9017):
 * the Modal panel's Shift+Tab wrap and SettingCard's focus handoff read the
 * same `tabStops`, so neither can miss a control the other one reaches.
 */
import { describe, expect, it } from 'vitest';

import { tabStops, type PageElement } from './page-focus.native';

/**
 * jsdom gives audio and video with controls `tabIndex` -1, where a browser
 * gives them 0; each one is set to what a browser reads. An editor with no
 * tabindex reads -1 in jsdom and in Chrome alike, so it is left as it is.
 */
function drawBox(html: string): HTMLElement {
  const box = document.createElement('div');
  box.innerHTML = html;
  for (const stop of box.querySelectorAll<HTMLElement>('audio[controls],video[controls]')) {
    if (!stop.hasAttribute('tabindex')) Object.defineProperty(stop, 'tabIndex', { value: 0 });
  }
  return box;
}

const names = (box: HTMLElement): (string | null)[] =>
  tabStops(box as unknown as PageElement).map((stop) => (stop as unknown as HTMLElement).getAttribute('data-name'));

describe('tabStops (native)', () => {
  it('lists every control Tab stops on, in page order, as the web Dialog does', () => {
    const box = drawBox(`
      <button data-name="button">Salvar</button>
      <a href="#" data-name="link">Ajuda</a>
      <input data-name="input" />
      <div contenteditable="true" data-name="editor"></div>
      <audio controls data-name="audio"></audio>
      <video controls data-name="video"></video>
    `);
    expect(names(box)).toEqual(['button', 'link', 'input', 'editor', 'audio', 'video']);
  });

  it('leaves out what Tab skips: disabled, hidden inputs, code-only focus, non-editable', () => {
    const box = drawBox(`
      <button disabled data-name="disabled">Salvar</button>
      <input type="hidden" data-name="hidden" />
      <div tabindex="-1" data-name="code-only"></div>
      <div contenteditable="false" data-name="read-only"></div>
      <span tabindex="0" data-name="kept"></span>
    `);
    expect(names(box)).toEqual(['kept']);
  });
});
