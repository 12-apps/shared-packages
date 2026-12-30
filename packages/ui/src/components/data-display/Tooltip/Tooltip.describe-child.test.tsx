/** The title as the child's description on the web, not its name. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Tooltip } from './Tooltip';

afterEach(cleanup);

const HINT = 'Entrega em até 40 minutos';
const child = (): HTMLElement => screen.getByRole('button');

describe('Tooltip (web): describeChild', () => {
  it('leaves the child its own name and gives it the title as a description', () => {
    render(
      <Tooltip title={HINT} describeChild>
        <button type="button">Pedir agora</button>
      </Tooltip>,
    );
    expect(child().getAttribute('aria-label')).toBeNull();
    expect(child().getAttribute('title')).toBe(HINT);
  });

  it('points the child at the open bubble as its description', () => {
    render(
      <Tooltip title={HINT} describeChild open>
        <button type="button">Pedir agora</button>
      </Tooltip>,
    );
    const bubble = document.getElementById(child().getAttribute('aria-describedby') ?? '');
    expect(bubble?.textContent).toBe(HINT);
    expect(child().getAttribute('aria-labelledby')).toBeNull();
  });

  it('unset, a text title still names the child', () => {
    render(
      <Tooltip title={HINT}>
        <button type="button">Pedir agora</button>
      </Tooltip>,
    );
    expect(child().getAttribute('aria-label')).toBe(HINT);
  });
});
