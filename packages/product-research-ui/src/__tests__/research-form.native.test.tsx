import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { ResearchForm } from '../research-form';
import { fakeClient } from './fake-client';

afterEach(cleanup);

/** The search form through the native renderer: typed, sent, refused. */
describe('the native research form', () => {
  it('sends what was typed, trimmed, once', async () => {
    const startResearch = vi.fn(() => Promise.resolve({ requestId: 'req-9' }));
    const onStarted = vi.fn();
    render(<ResearchForm messages={PT_BR_RESEARCH_MESSAGES} client={fakeClient({ startResearch })} onStarted={onStarted} />);

    fireEvent.change(screen.getByTestId('research-term'), { target: { value: '  Guaraná 1L ' } });
    fireEvent.change(screen.getByTestId('research-quantity'), { target: { value: '6' } });
    fireEvent.click(screen.getByTestId('research-submit'));

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('req-9'));
    expect(startResearch).toHaveBeenCalledTimes(1);
    expect(startResearch).toHaveBeenCalledWith({ term: 'Guaraná 1L', brand: undefined, quantity: 6, region: undefined });
  });

  it('asks for a longer term before it reaches the client', async () => {
    const startResearch = vi.fn(() => Promise.resolve({ requestId: 'req-9' }));
    render(<ResearchForm messages={PT_BR_RESEARCH_MESSAGES} client={fakeClient({ startResearch })} onStarted={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(PT_BR_RESEARCH_MESSAGES.formTitle);
    fireEvent.click(screen.getByTestId('research-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('research-form-error').textContent).toContain(PT_BR_RESEARCH_MESSAGES.formTermRequired),
    );
    expect(startResearch).not.toHaveBeenCalled();
  });
});
