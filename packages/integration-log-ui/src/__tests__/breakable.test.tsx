// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Breakable } from '../breakable';

afterEach(cleanup);

describe('Breakable', () => {
  it('offers a line break after each dot of an id, and keeps its text whole', () => {
    const { container } = render(<Breakable text="webhook.charge.refunded.partial" />);

    expect(container.textContent).toBe('webhook.charge.refunded.partial');
    expect(container.innerHTML).toBe('webhook.<wbr>charge.<wbr>refunded.<wbr>partial');
  });

  it('adds nothing to an id with no dot', () => {
    const { container } = render(<Breakable text="pagbank" />);

    expect(container.innerHTML).toBe('pagbank');
  });
});
