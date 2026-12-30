// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { ResearchForm } from '../research-form';
import { fakeClient } from './fake-client';

afterEach(cleanup);

describe('sending the research form', () => {
  it('starts one research and never leaves the page', async () => {
    const startResearch = vi.fn(() => Promise.resolve({ requestId: 'req-1' }));
    const onStarted = vi.fn();
    render(
      <ResearchForm
        messages={PT_BR_RESEARCH_MESSAGES}
        client={fakeClient({ startResearch })}
        onStarted={onStarted}
        defaultTerm="Guaraná 1L"
      />,
    );
    const form = screen.getByTestId('research-form');
    expect(form.tagName).toBe('FORM');
    const send = createEvent.submit(form);
    fireEvent(form, send);
    expect(send.defaultPrevented).toBe(true);
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('req-1'));
    expect(startResearch).toHaveBeenCalledTimes(1);
  });
});
