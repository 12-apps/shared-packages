// @vitest-environment jsdom
/**
 * The overview frame (FUT-8361) as a host draws it: the title and the path,
 * the figures row, the table of the open place with its first group open,
 * the notices by unit with "more", the states, the closed flag, the config
 * checks, and a new read keeping the groups the person opened.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import { TenantConfigError } from '../validate';
import {
  createWebTenantOverview,
  type TenantOverviewNotice,
  type TenantOverviewProps,
  type TenantOverviewRead,
} from '../network/overview/react';
import type { TenantNetworkTreePlace } from '../network/client-types';
import { COPY, FIGURES, NESTED, NESTED_VALUES, PLACES, TWO_TOPS, UNITS_ONLY, VALUES, config, notice, place } from './network-overview-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ready = (notices: readonly TenantOverviewNotice[] = []): TenantOverviewRead => ({
  state: 'ready',
  places: PLACES,
  values: VALUES,
  notices,
});

function draw(props: Partial<TenantOverviewProps> = {}, overrides: Parameters<typeof config>[0] = {}) {
  const { NetworkOverview } = createWebTenantOverview(config(overrides));
  const actions = { onOpenPlace: vi.fn(), onOpenUnit: vi.fn(), onSeeNotice: vi.fn() };
  const all: TenantOverviewProps = { read: ready(), ...actions, ...props };
  const view = render(<NetworkOverview {...all} />);
  return { ...view, ...actions, NetworkOverview, all };
}

const text = (id: string): string | null => screen.getByTestId(id).textContent;

/**
 * A host that keeps the open place, as a real one does, and tells the test what it was asked.
 * `start` is the place it opens on its own first; `write` is how it stores an asked id as its
 * `placeId` (by default `null` drops it).
 */
function drawHost(
  places: readonly TenantNetworkTreePlace[],
  asked: (id: string | null) => void = () => undefined,
  { start, write = (id) => id ?? undefined }: { readonly start?: string; readonly write?: (id: string | null) => string | undefined } = {},
) {
  const { NetworkOverview } = createWebTenantOverview(config());
  function Host(): JSX.Element {
    const [placeId, setPlaceId] = useState<string | undefined>(start);
    return (
      <NetworkOverview
        read={{ state: 'ready', places, values: VALUES, notices: [] }}
        placeId={placeId}
        onOpenPlace={(id) => {
          asked(id);
          setPlaceId(write(id));
        }}
        onOpenUnit={() => undefined}
        onSeeNotice={() => undefined}
      />
    );
  }
  return render(<Host />);
}

describe('the network at the top', () => {
  it('shows the host title, no path, and every figure summed over the whole network', async () => {
    draw();
    expect(text('tenant-overview-title')).toBe('«Overview»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-path')).toBeNull());
    expect(text('tenant-overview-figure-sales')).toContain('$180');
    expect(text('tenant-overview-figure-sales')).toContain('«Sales»');
    expect(text('tenant-overview-figure-waiting')).toContain('3');
    expect(text('tenant-overview-figure-up')).toContain('2 «of» 4');
  });

  it('heads the table with the places word and only the figures that have a column', async () => {
    draw();
    const table = screen.getByTestId('tenant-overview-table');
    expect(text('tenant-overview-places-column')).toBe('«Places»');
    expect(within(table).getByText('«Sales col»')).toBeTruthy();
    expect(within(table).getByText('«Waiting col»')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-cell-north-up')).toBeNull());
  });

  it('opens the first group only, a group row the sum of every unit under it at any depth', async () => {
    draw();
    expect(screen.getByTestId('tenant-overview-toggle-north').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('tenant-overview-toggle-south').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('tenant-overview-toggle-north').getAttribute('aria-label')).toBe('«toggle North»');
    expect(text('tenant-overview-cell-north-sales')).toBe('$150');
    expect(text('tenant-overview-cell-north-a-sales')).toBe('$100');
    expect(text('tenant-overview-count-north')).toBe('«2 units»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-u1')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-u3')).toBeNull());
    expect(text('tenant-overview-cell-u2-waiting')).toBe('1');
  });

  it('shows the no-figure word for a unit with no numbers, and a unit has no toggle', async () => {
    draw();
    expect(text('tenant-overview-cell-u4-sales')).toBe('«none»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-toggle-u4')).toBeNull());
    expect(text('tenant-overview-cell-hollow-sales')).toBe('$0');
  });

  it('opens and closes a group with its toggle', async () => {
    draw();
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-south'));
    expect(screen.getByTestId('tenant-overview-toggle-south').getAttribute('aria-expanded')).toBe('true');
    expect(text('tenant-overview-cell-u3-sales')).toBe('$30');
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-north'));
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-u2')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-north-a')).toBeNull());
  });

  it('hands a group name to the host as a place and a unit name as a unit', () => {
    const { onOpenPlace, onOpenUnit } = draw();
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    expect(onOpenPlace).toHaveBeenCalledWith('south');
    fireEvent.click(screen.getByTestId('tenant-overview-open-u4'));
    expect(onOpenUnit).toHaveBeenCalledWith('u4');
    expect(onOpenPlace).toHaveBeenCalledTimes(1);
  });

  it('writes every name in the body ink, by night too, so it reads at AA on a dark row (FUT-8365 U1-1)', () => {
    // A neutral text Button wrote the name in a lightened grey: 3.9:1 on the dark row, under the 4.5:1 a name needs.
    const { NetworkOverview } = createWebTenantOverview(config());
    const actions = { onOpenPlace: vi.fn(), onOpenUnit: vi.fn(), onSeeNotice: vi.fn() };
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <NetworkOverview read={ready()} {...actions} />
        <Text dataTestId="body-ink">Body</Text>
      </UiProvider>,
    );
    const body = getComputedStyle(screen.getByTestId('body-ink')).color;
    for (const id of ['south', 'u4']) {
      expect(getComputedStyle(screen.getByTestId(`tenant-overview-name-${id}`)).color).toBe(body);
      expect(screen.getByTestId(`tenant-overview-open-${id}`).getAttribute('aria-label')).toBe(
        screen.getByTestId(`tenant-overview-name-${id}`).textContent,
      );
    }
  });
});

describe('a unit under a unit (FUT-9154)', () => {
  const nested = (): TenantOverviewRead => ({ state: 'ready', places: NESTED, values: NESTED_VALUES, notices: [] });

  it('gives the hotel its own row with its own numbers, open, and each restaurant its own row', async () => {
    draw({ read: nested() });
    expect(screen.getByTestId('tenant-overview-toggle-hotel').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('tenant-overview-toggle-hotel').getAttribute('aria-label')).toBe('«toggle Hotel»');
    expect(text('tenant-overview-cell-hotel-sales')).toBe('$10');
    expect(text('tenant-overview-cell-hotel-waiting')).toBe('1');
    expect(text('tenant-overview-cell-rest-a-sales')).toBe('$4');
    expect(text('tenant-overview-cell-rest-a-waiting')).toBe('2');
    expect(text('tenant-overview-cell-rest-b-sales')).toBe('«none»');
    expect(screen.getByTestId('tenant-overview-toggle-rest-a').getAttribute('aria-expanded')).toBe('false');
    expect(text('tenant-overview-figure-waiting')).toContain('6');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-toggle-rest-b')).toBeNull());
  });

  it('opens a unit under a unit at any depth, and closes the hotel with its toggle', async () => {
    draw({ read: nested() });
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-bar')).toBeNull());
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-rest-a'));
    expect(text('tenant-overview-cell-bar-waiting')).toBe('3');
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-hotel'));
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-rest-a')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-bar')).toBeNull());
    expect(text('tenant-overview-cell-hotel-waiting')).toBe('1');
  });

  it('hands the hotel name to the host as a unit, never as a place to open here', () => {
    const { onOpenPlace, onOpenUnit } = draw({ read: nested() });
    fireEvent.click(screen.getByTestId('tenant-overview-open-hotel'));
    fireEvent.click(screen.getByTestId('tenant-overview-open-rest-a'));
    expect(onOpenUnit.mock.calls).toEqual([['hotel'], ['rest-a']]);
    expect(onOpenPlace).not.toHaveBeenCalled();
  });
});

describe('a group open', () => {
  it('titles the frame with the group, the path from the top, and the group as the column head', async () => {
    const { onOpenPlace } = draw({ placeId: 'north-a' });
    expect(text('tenant-overview-title')).toBe('North A');
    const trail = screen.getByTestId('tenant-overview-path');
    expect(trail.getAttribute('aria-label')).toBe('«Path»');
    expect(trail.textContent).toContain('North A');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-path-north-a')).toBeNull());
    fireEvent.click(screen.getByTestId('tenant-overview-path-north'));
    expect(onOpenPlace).toHaveBeenCalledWith('north');
    fireEvent.click(screen.getByTestId('tenant-overview-path-net'));
    expect(onOpenPlace).toHaveBeenLastCalledWith('net');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-path-every-top')).toBeNull());
    expect(text('tenant-overview-places-column')).toBe('North A');
    expect(text('tenant-overview-figure-sales')).toContain('$100');
  });

  it('shows a group with no unit as empty', async () => {
    draw({ placeId: 'hollow' });
    expect(text('tenant-overview-empty')).toContain('«Empty»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-table')).toBeNull());
  });
});

describe('a grant with no one place above it', () => {
  it('shows both groups of a grant at two groups, their figures and their notices', async () => {
    const notices = [notice('n1', 'u3', 'late'), notice('n2', 'u1', 'till')];
    draw({ read: { state: 'ready', places: TWO_TOPS, values: VALUES, notices } });
    expect(text('tenant-overview-title')).toBe('«Overview»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-path')).toBeNull());
    expect(text('tenant-overview-places-column')).toBe('«Places»');
    expect(text('tenant-overview-figure-sales')).toContain('$180');
    expect(screen.getByTestId('tenant-overview-row-north')).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-row-south')).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-toggle-north').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('tenant-overview-notices-u3')).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-notices-u1')).toBeTruthy();
  });

  it('gives one of several tops a first path step back to the view of every top', async () => {
    const asked = vi.fn();
    drawHost(TWO_TOPS, asked);
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    expect(text('tenant-overview-title')).toBe('South');
    const back = screen.getByTestId('tenant-overview-path-every-top');
    expect(back.textContent).toBe('«Overview»');
    expect(screen.getByTestId('tenant-overview-path').textContent).toBe('«Overview»›South');
    fireEvent.click(back);
    expect(asked).toHaveBeenLastCalledWith(null);
    expect(text('tenant-overview-title')).toBe('«Overview»');
    expect(screen.getByTestId('tenant-overview-row-north')).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-row-south')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-path')).toBeNull());
  });

  it('keeps the step back to every top first on a deeper group, then each top step a link', () => {
    draw({ read: { state: 'ready', places: TWO_TOPS, values: VALUES, notices: [] }, placeId: 'north-a' });
    expect(screen.getByTestId('tenant-overview-path').textContent).toBe('«Overview»›North›North A');
    expect(screen.getByTestId('tenant-overview-path-every-top')).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-path-north')).toBeTruthy();
  });

  it('shows the units of a grant at units only, never an empty network', async () => {
    draw({ read: { state: 'ready', places: UNITS_ONLY, values: VALUES, notices: [notice('n1', 'u3', 'late')] } });
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-empty')).toBeNull());
    expect(text('tenant-overview-figure-sales')).toContain('$130');
    expect(text('tenant-overview-cell-u1-sales')).toBe('$100');
    expect(text('tenant-overview-cell-u3-sales')).toBe('$30');
    expect(screen.getByTestId('tenant-overview-notices-u3')).toBeTruthy();
  });
});

describe('the notices', () => {
  it('says nothing is pending when there is none', async () => {
    draw();
    expect(text('tenant-overview-nothing')).toBe('«Nothing»');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-notices')).toBeNull());
  });

  it('groups them by unit, the most urgent first, and hands a notice to the host', () => {
    const notices = [notice('n1', 'u3', 'out'), notice('n2', 'u2', 'closed'), notice('n3', 'u2', 'late')];
    const { onSeeNotice } = draw({ read: ready(notices) });
    const list = screen.getByTestId('tenant-overview-notices');
    const units = within(list).getAllByTestId(/^tenant-overview-notices-/u).map((each) => each.getAttribute('data-testid'));
    expect(units).toEqual(['tenant-overview-notices-u2', 'tenant-overview-notices-u3']);
    const beta = screen.getByTestId('tenant-overview-notices-u2');
    expect(beta.textContent).toContain('Beta');
    const order = within(beta).getAllByTestId(/^tenant-overview-notice-/u).map((each) => each.getAttribute('data-testid'));
    expect(order).toEqual(['tenant-overview-notice-n3', 'tenant-overview-notice-n2']);
    expect(text('tenant-overview-notice-n3')).toContain('«late detail»');
    const see = screen.getByTestId('tenant-overview-see-n3');
    expect(see.getAttribute('aria-label')).toBe('«see «late title» at Beta»');
    fireEvent.click(see);
    expect(onSeeNotice).toHaveBeenCalledWith(notices[2]);
  });

  it('shows only the notices under the open group', async () => {
    draw({ placeId: 'south', read: ready([notice('n1', 'u3', 'out'), notice('n2', 'u2', 'late')]) });
    expect(screen.getByTestId('tenant-overview-notices-u3')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-notices-u2')).toBeNull());
  });

  it('shows five units of seven, then the rest in place behind "more"', async () => {
    const units = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const places = [place('top', null, 'network', 'Top'), ...units.map((id) => place(id, 'top', 'unit', id.toUpperCase()))];
    const read: TenantOverviewRead = {
      state: 'ready',
      places,
      values: {},
      notices: units.map((id) => notice(`n-${id}`, id, 'late')),
    };
    draw({ read });
    expect(screen.getAllByTestId(/^tenant-overview-notices-/u)).toHaveLength(5);
    const more = screen.getByTestId('tenant-overview-more');
    expect(more.textContent).toBe('«2 more»');
    fireEvent.click(more);
    expect(screen.getAllByTestId(/^tenant-overview-notices-/u)).toHaveLength(7);
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-more')).toBeNull());
  });

  it('moves the focus to the first unit "more" revealed, never to the page', async () => {
    const units = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const places = [place('top', null, 'network', 'Top'), ...units.map((id) => place(id, 'top', 'unit', id.toUpperCase()))];
    draw({ read: { state: 'ready', places, values: {}, notices: units.map((id) => notice(`n-${id}`, id, 'late')) } });
    const more = screen.getByTestId('tenant-overview-more');
    fireEvent.click(more);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('tenant-overview-see-n-f')));
  });

  it('shows six units whole, with no "more"', async () => {
    const units = ['a', 'b', 'c', 'd', 'e', 'f'];
    const places = [place('top', null, 'network', 'Top'), ...units.map((id) => place(id, 'top', 'unit', id.toUpperCase()))];
    draw({ read: { state: 'ready', places, values: {}, notices: units.map((id) => notice(`n-${id}`, id, 'late')) } });
    expect(screen.getAllByTestId(/^tenant-overview-notices-/u)).toHaveLength(6);
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-more')).toBeNull());
  });
});

describe('the states', () => {
  it('shows the loading word while the host reads', () => {
    draw({ read: { state: 'loading' } });
    expect(text('tenant-overview-loading')).toContain('«Loading»');
    expect(text('tenant-overview-title')).toBe('«Overview»');
  });

  it('shows the failure with a retry only when the host gives one', async () => {
    const onRetry = vi.fn();
    draw({ read: { state: 'failed', onRetry } });
    expect(text('tenant-overview-error')).toContain('«Failed»');
    fireEvent.click(screen.getByText('«Retry»'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    cleanup();
    draw({ read: { state: 'failed' } });
    expect(text('tenant-overview-error')).toContain('«Failed»');
    await waitFor(() => expect(screen.queryByText('«Retry»')).toBeNull());
  });

  it('shows empty when there is no place at all', () => {
    draw({ read: { state: 'ready', places: [], values: {}, notices: [] } });
    expect(text('tenant-overview-empty')).toContain('«Empty body»');
  });

  it('draws nothing while the flag is closed', async () => {
    draw({}, { isEnabled: () => false });
    await waitFor(() => expect(screen.queryByTestId('tenant-overview')).toBeNull());
  });
});

describe('a narrow window', () => {
  it('puts the notices first and hides a group\'s unit count', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    draw();
    const frame = screen.getByTestId('tenant-overview');
    const attention = screen.getByTestId('tenant-overview-attention');
    const table = screen.getByTestId('tenant-overview-table');
    expect(frame.contains(attention)).toBe(true);
    expect(attention.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-count-north')).toBeNull());
  });

  it('puts the notices after the table on a wide window', () => {
    draw();
    const attention = screen.getByTestId('tenant-overview-attention');
    const table = screen.getByTestId('tenant-overview-table');
    expect(table.compareDocumentPosition(attention) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the focus when a place opens', () => {
  it('moves the focus to the new title from a row name, a path step and the step back, never to the page', async () => {
    drawHost(TWO_TOPS);
    const title = (): HTMLElement => screen.getByTestId('tenant-overview-title');
    fireEvent.click(screen.getByTestId('tenant-overview-open-north-a'));
    expect(title().textContent).toBe('North A');
    await waitFor(() => expect(document.activeElement).toBe(title()));
    fireEvent.click(screen.getByTestId('tenant-overview-path-north'));
    expect(title().textContent).toBe('North');
    await waitFor(() => expect(document.activeElement).toBe(title()));
    fireEvent.click(screen.getByTestId('tenant-overview-path-every-top'));
    expect(title().textContent).toBe('«Overview»');
    await waitFor(() => expect(document.activeElement).toBe(title()));
  });

  it('leaves the focus alone when the host opens a place on its own', async () => {
    const { rerender, NetworkOverview, all } = draw();
    rerender(<NetworkOverview {...all} placeId="north" />);
    expect(text('tenant-overview-title')).toBe('North');
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('leaves the focus alone on a host-driven place after a frame open whose read failed', async () => {
    const tops: TenantOverviewRead = { state: 'ready', places: TWO_TOPS, values: VALUES, notices: [] };
    const { rerender, NetworkOverview, all, onOpenPlace } = draw({ read: tops });
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    expect(onOpenPlace).toHaveBeenCalledWith('south');
    rerender(<NetworkOverview {...all} placeId="south" read={{ state: 'failed' }} />);
    expect(screen.getByTestId('tenant-overview-error')).toBeTruthy();
    rerender(<NetworkOverview {...all} placeId="north" read={tops} />);
    expect(text('tenant-overview-title')).toBe('North');
    await waitFor(() => {
      expect(document.activeElement).not.toBe(screen.getByTestId('tenant-overview-title'));
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('leaves the focus alone on a host-driven place after a frame open the host ignored', async () => {
    const tops: TenantOverviewRead = { state: 'ready', places: TWO_TOPS, values: VALUES, notices: [] };
    const { rerender, NetworkOverview, all, onOpenPlace } = draw({ read: tops });
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    expect(onOpenPlace).toHaveBeenCalledWith('south');
    rerender(<NetworkOverview {...all} read={tops} />);
    expect(text('tenant-overview-title')).toBe('«Overview»');
    rerender(<NetworkOverview {...all} placeId="north" read={tops} />);
    expect(text('tenant-overview-title')).toBe('North');
    await waitFor(() => {
      expect(document.activeElement).not.toBe(screen.getByTestId('tenant-overview-title'));
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('moves the focus to the title once a frame open lands after the host reads again', async () => {
    const tops: TenantOverviewRead = { state: 'ready', places: TWO_TOPS, values: VALUES, notices: [] };
    const { rerender, NetworkOverview, all } = draw({ read: tops });
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    rerender(<NetworkOverview {...all} placeId="south" read={{ state: 'loading' }} />);
    expect(screen.getByTestId('tenant-overview-loading')).toBeTruthy();
    rerender(<NetworkOverview {...all} placeId="south" read={tops} />);
    expect(text('tenant-overview-title')).toBe('South');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('tenant-overview-title')));
  });

  it('moves the focus to the title from the network step of a one-network path', async () => {
    drawHost(PLACES);
    const title = (): HTMLElement => screen.getByTestId('tenant-overview-title');
    fireEvent.click(screen.getByTestId('tenant-overview-open-north'));
    expect(title().textContent).toBe('North');
    await waitFor(() => expect(document.activeElement).toBe(title()));
    fireEvent.click(screen.getByTestId('tenant-overview-path-net'));
    expect(title().textContent).toBe('«Overview»');
    await waitFor(() => expect(document.activeElement).toBe(title()));
  });

  it('moves the focus to the title when the host writes the one network top as no place', async () => {
    drawHost(PLACES, undefined, { start: 'north', write: (id) => (id === 'net' ? undefined : (id ?? undefined)) });
    const title = (): HTMLElement => screen.getByTestId('tenant-overview-title');
    expect(title().textContent).toBe('North');
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    fireEvent.click(screen.getByTestId('tenant-overview-path-net'));
    expect(title().textContent).toBe('«Overview»');
    await waitFor(() => expect(document.activeElement).toBe(title()));
  });

  it('moves the focus to the title when the host writes every top as an empty place', async () => {
    drawHost(TWO_TOPS, undefined, { start: 'south', write: (id) => id ?? '' });
    const title = (): HTMLElement => screen.getByTestId('tenant-overview-title');
    expect(title().textContent).toBe('South');
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    fireEvent.click(screen.getByTestId('tenant-overview-path-every-top'));
    expect(title().textContent).toBe('«Overview»');
    await waitFor(() => expect(document.activeElement).toBe(title()));
  });

  it('keeps no frame open across an unmount', async () => {
    const tops: TenantOverviewRead = { state: 'ready', places: TWO_TOPS, values: VALUES, notices: [] };
    const first = draw({ read: tops });
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    first.unmount();
    const { rerender, NetworkOverview, all } = draw({ read: tops });
    rerender(<NetworkOverview {...all} placeId="south" read={tops} />);
    expect(text('tenant-overview-title')).toBe('South');
    await waitFor(() => {
      expect(document.activeElement).not.toBe(screen.getByTestId('tenant-overview-title'));
      expect(document.activeElement).toBe(document.body);
    });
  });
});

describe('a new read', () => {
  it('keeps the groups the person opened and shows the new numbers', () => {
    const { rerender, NetworkOverview, all } = draw();
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-south'));
    rerender(<NetworkOverview {...all} read={{ state: 'ready', places: PLACES, notices: [], values: { ...VALUES, u3: { sales: 45, waiting: 0, up: 1 } } }} />);
    expect(screen.getByTestId('tenant-overview-toggle-south').getAttribute('aria-expanded')).toBe('true');
    expect(text('tenant-overview-cell-u3-sales')).toBe('$45');
    expect(text('tenant-overview-figure-sales')).toContain('$195');
  });

  it('starts again from the first group when another place opens', () => {
    const { rerender, NetworkOverview, all } = draw();
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-south'));
    rerender(<NetworkOverview {...all} placeId="north" />);
    expect(screen.getByTestId('tenant-overview-toggle-north-a').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('the config', () => {
  it('names the key that is wrong', () => {
    const wrong = (overrides: Parameters<typeof config>[0], path: string): void => {
      expect(() => createWebTenantOverview(config(overrides))).toThrow(TenantConfigError);
      expect(() => createWebTenantOverview(config(overrides))).toThrow(path);
    };
    wrong({ isEnabled: undefined as unknown as () => boolean }, 'overview.isEnabled');
    wrong({ copy: { ...COPY, title: '' } }, 'overview.copy.title');
    wrong({ copy: { ...COPY, more: 'x' as unknown as (count: number) => string } }, 'overview.copy.more');
    wrong({ figures: 'x' as unknown as typeof FIGURES }, 'overview.figures');
    wrong({ figures: [{ ...FIGURES[0]!, key: '' }] }, 'overview.figures[0].key');
    wrong({ figures: [{ ...FIGURES[0]!, column: ' ' }] }, 'overview.figures[0].column');
    wrong({ figures: [{ ...FIGURES[0]!, format: undefined as unknown as () => string }] }, 'overview.figures[0].format');
    wrong({ urgency: [1] as unknown as readonly string[] }, 'overview.urgency');
  });
});
