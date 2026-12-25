import { describe, expect, it } from 'vitest';

import { tabStopsIn, type PageElement } from './page-focus.native';

describe('tabStopsIn', () => {
  it('lists the controls Tab stops on, in the page’s order, and leaves out what is off or taken out of the order', () => {
    const box = document.createElement('div');
    box.innerHTML = `
      <button id="first">Primeiro</button>
      <button id="off" disabled>Desligado</button>
      <div id="out" tabindex="-1">Fora da ordem</div>
      <input id="hidden" type="hidden" />
      <span>Texto</span>
      <a id="link" href="#x">Link</a>
      <div id="in" tabindex="0">Na ordem</div>
      <input id="field" />`;
    const ids = tabStopsIn(box as unknown as PageElement).map((control) => (control as unknown as HTMLElement).id);
    expect(ids).toEqual(['first', 'link', 'in', 'field']);
  });
});
