import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Collapsible } from './Collapsible';

describe('Collapsible onToggle', () => {
  it('reports a change once, to the newest handler, however often the handler is replaced', () => {
    const calls: [number, boolean][] = [];
    const inline = (open: boolean, pass: number) => (
      <Collapsible open={open} onToggle={(value) => calls.push([pass, value])}>
        body
      </Collapsible>
    );

    const view = render(inline(false, 1));
    view.rerender(inline(false, 2));
    view.rerender(inline(false, 3));
    expect(calls).toEqual([[1, false]]);

    view.rerender(inline(true, 4));
    expect(calls).toEqual([[1, false], [4, true]]);
  });
});
