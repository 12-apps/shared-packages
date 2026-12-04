// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, fakeClient, group, now } from './fake-client';

/**
 * FUT-571 review round 1: a host whose scrolling element is a CONTAINER, not
 * the window (B1), the header pinned at every width (N5) at the host's offset
 * (N6), and select values that end in an ellipsis (N3).
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const latest = () => Promise.resolve({ items: [attempt()], nextCursor: null });
const IFOOD = group({ integration: 'ifood', operation: 'orders.poll', errorClass: 'timeout' });
const client = () => fakeClient({ failureSummary: () => Promise.resolve([group(), IFOOD]), list: latest });

/* eslint-disable test-flakiness/no-viewport-dependent --
   jsdom has no layout: this `scrollTop` is a plain value the test sets and reads, no viewport. */
/** jsdom has no layout: a container that scrolls, as the host shell's `main` does, and a mount in it. */
function scrollingContainer() {
  const main = document.createElement('main');
  main.style.overflowY = 'auto';
  Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 2000 });
  Object.defineProperty(main, 'clientHeight', { configurable: true, value: 600 });
  const mount = main.appendChild(document.createElement('div'));
  document.body.appendChild(main);
  return {
    mount,
    scrollTop: (): number => main.scrollTop,
    scrollTo: (top: number): void => {
      main.scrollTop = top;
    },
    remove: (): void => main.remove(),
  };
}
/* eslint-enable test-flakiness/no-viewport-dependent */

async function openSecondRowAndGoBack(onOpened: () => void): Promise<void> {
  await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));
  fireEvent.click(screen.getAllByTestId('integration-failure-group')[1] as HTMLElement);
  await screen.findByTestId('integration-detail-back');
  onOpened();
  fireEvent.click(screen.getByTestId('integration-detail-back'));
  await screen.findByTestId('integration-failures-list');
}

describe('back from the detail on a phone', () => {
  it('restores the scroll of the host container the screen scrolls in, not the window', async () => {
    const host = scrollingContainer();
    render(<IntegrationDiagnosticsScreen client={client()} messages={PT} layout="stacked" now={now} />, {
      container: host.mount,
    });
    host.scrollTo(1030);

    // The list is replaced by the shorter detail: the browser clamps the container's scroll.
    await openSecondRowAndGoBack(() => host.scrollTo(0));

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- a stubbed value, jsdom has no viewport
    await waitFor(() => expect(host.scrollTop()).toBe(1030));
    expect(window.scrollTo).not.toHaveBeenCalled();
    host.remove();
  });

  it('restores the window scroll when no ancestor scrolls', async () => {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640);
    render(<IntegrationDiagnosticsScreen client={client()} messages={PT} layout="stacked" now={now} />);

    await openSecondRowAndGoBack(() => undefined);

    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 640));
  });
});

describe('the pinned header', () => {
  it('stays pinned beside the list on a wide screen, at the host offset, with the detail pinned under it', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.dataset.testid === 'integration-header' ? 64 : 0;
    });
    render(<IntegrationDiagnosticsScreen client={client()} messages={PT} layout="split" now={now} stickyTop={-16} />);
    await screen.findByTestId('integration-attempt');

    const header = getComputedStyle(screen.getByTestId('integration-header'));
    expect(header.position).toBe('sticky');
    expect(header.top).toBe('-16px');
    // Under the header (64 px tall, from -16), 8 px apart.
    const detail = getComputedStyle(screen.getByTestId('integration-detail'));
    expect(detail.position).toBe('sticky');
    expect(detail.top).toBe('56px');
  });

  it('sits at the very top of the scrolling element by default', async () => {
    render(<IntegrationDiagnosticsScreen client={client()} messages={PT} layout="stacked" now={now} />);
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));

    const header = getComputedStyle(screen.getByTestId('integration-header'));
    expect(header.position).toBe('sticky');
    expect(header.top).toBe('0px');
  });
});

describe('the filter selects', () => {
  it('end a value too long for a phone in an ellipsis instead of cutting it mid-word', async () => {
    render(<IntegrationDiagnosticsScreen client={client()} messages={PT} layout="stacked" now={now} />);
    const select = await screen.findByTestId('integration-filter-integration');

    const style = getComputedStyle(select);
    expect(style.textOverflow).toBe('ellipsis');
    expect(style.whiteSpace).toBe('nowrap');
    expect(style.overflow).toBe('hidden');
  });
});
