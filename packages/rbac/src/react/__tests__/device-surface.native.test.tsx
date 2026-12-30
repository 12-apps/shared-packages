import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';

import { device, mount, type DeviceHost } from './device-fixture.native';

/** The admin surface in a React Native app: the native half of `@12-apps/ui`, and no router. */

configure({ asyncUtilTimeout: 5_000 });

const COPY = PT_BR_RBAC_WEB_COPY;
/** The roster reads, as the search each one asked with. */
const rosters = ({ asked }: DeviceHost): string[] =>
  asked.filter((read) => /\/team(\?|$)/.test(read)).map((read) => read.split('?')[1] ?? '');
const searchBox = (): Promise<HTMLInputElement> => screen.findByTestId<HTMLInputElement>('team-search-all');

async function searchFor(words: string, host: DeviceHost): Promise<void> {
  fireEvent.change(await searchBox(), { target: { value: words } });
  await waitFor(() => expect(rosters(host).at(-1)).toBe(`q=${words}`));
}

/** An app's own navigation: the roster, the member it opens, and a screen of the app's. */
function appOver(lists: 'TeamScreen' | 'page' = 'TeamScreen', stacked = false, holders = 'u-ana'): { host: DeviceHost; App: () => JSX.Element } {
  const app = { show: (screen: string): unknown => screen };
  const host = device({ navigate: { member: (userId) => app.show(userId), roleMembers: () => app.show(holders) } });
  const Lists = host[lists];
  function App(): JSX.Element {
    const [at, setAt] = useState('team');
    app.show = setAt;
    return (
      <>
        <button data-testid="go-team" onClick={() => setAt('team')} />
        <button data-testid="go-home" onClick={() => setAt('home')} />
        {(at === 'team' || (stacked && at !== 'home')) && <Lists />}
        {at.startsWith('u-') && <host.MemberScreen userId={at} />}
        {at === 'holders' && <p>holders</p>}
      </>
    );
  }
  return { host, App };
}

describe('the lists on a device', () => {
  it('draws the roles, then the roster behind its tab', async () => {
    const { page: Page } = device();
    mount(<Page />);
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('rbac-tab-team'));
    expect(await screen.findByText('Ana Prado')).toBeTruthy();
    expect(screen.getByText('Bia Nunes')).toBeTruthy();
  });

  it('comes back from a member as it was left, and never reads the whole roster for it', async () => {
    const { host, App } = appOver();
    mount(<App />);
    await searchFor('ana', host);
    const before = rosters(host).length;

    fireEvent.click(await screen.findByText('Ana Prado'));
    expect(await screen.findByText('2026-01-02')).toBeTruthy();
    fireEvent.click(screen.getByTestId('go-team'));

    expect((await searchBox()).value).toBe('ana');
    expect(rosters(host).slice(before)).toEqual(['q=ana']);
  });

  it('keeps the search across its own tabs', async () => {
    const host = device();
    const Page = host.page;
    mount(<Page />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('bia', host);
    fireEvent.click(screen.getByTestId('rbac-tab-roles'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('bia');
  });

  it('comes back from a member to the tab it left, and to the first one from elsewhere', async () => {
    const { host, App } = appOver('page');
    mount(<App />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    fireEvent.click(await screen.findByText('Ana Prado'));
    expect(await screen.findByText('2026-01-02')).toBeTruthy();
    fireEvent.click(screen.getByTestId('go-team'));
    expect((await searchBox()).value).toBe('ana');

    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
  });

  it('comes back to the roles when a role was opened from them, whatever tab was open before', async () => {
    const { App } = appOver('page');
    mount(<App />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await screen.findByText('Ana Prado');
    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));

    fireEvent.click(await screen.findByText('Voluntário'));
    expect(await screen.findByText('2026-01-02')).toBeTruthy();
    fireEvent.click(screen.getByTestId('go-team'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
  });

  it('takes a press on the open tab for no way out', async () => {
    const { host, App } = appOver('page');
    mount(<App />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    fireEvent.click(screen.getByTestId('rbac-tab-team'));

    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('');
  });

  it('keeps the search across the tabs on a device that takes seconds to switch', async () => {
    const { host, App } = appOver('page');
    mount(<App />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    // Seconds go by between the press and the list leaving the screen.
    const pressed = Date.now();
    const clock = vi.spyOn(Date, 'now');
    clock.mockImplementation(() => pressed + clock.mock.calls.length * 5_000);
    fireEvent.click(screen.getByTestId('rbac-tab-roles'));
    clock.mockRestore();
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('ana');
  });

  it('starts afresh on both tabs when the app left from the other one', async () => {
    const { host, App } = appOver('page');
    mount(<App />);
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    fireEvent.click(screen.getByTestId('rbac-tab-roles'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('');
  });

  it('starts afresh when the app left the list some other way', async () => {
    const { host, App } = appOver();
    mount(<App />);
    await searchFor('ana', host);
    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    expect((await searchBox()).value).toBe('');
    expect(rosters(host).at(-1)).toBe('');
  });
});

describe('the lists of an app that keeps them mounted under the member', () => {
  async function throughAMember(host: DeviceHost): Promise<void> {
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    fireEvent.click(await screen.findByText('Ana Prado'));
    expect(await screen.findByText('2026-01-02')).toBeTruthy();
  }

  it('are as they were left under it, and start afresh once the app leaves them itself', async () => {
    const { host, App } = appOver('page', true);
    mount(<App />);
    await throughAMember(host);
    fireEvent.click(screen.getByTestId('go-team'));
    expect((await searchBox()).value).toBe('ana');

    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    fireEvent.click(screen.getByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('');
  });

  it('start afresh too when the reader was back before the member had loaded', async () => {
    const { host, App } = appOver('TeamScreen', true);
    mount(<App />);
    await searchFor('ana', host);
    fireEvent.click(await screen.findByText('Ana Prado'));
    fireEvent.click(screen.getByTestId('go-team'));
    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    expect((await searchBox()).value).toBe('');
  });
});

describe('the lists under a screen of the app\'s own', () => {
  async function toTheHolders(host: DeviceHost): Promise<void> {
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    await searchFor('ana', host);
    fireEvent.click(screen.getByTestId('rbac-tab-roles'));
    fireEvent.click(await screen.findByText('Voluntário'));
    expect(await screen.findByText('holders')).toBeTruthy();
    // The reader stays a while: only the clock moves, no timer waits on it.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
  }
  afterEach(() => vi.useRealTimers());

  it('start afresh when the reader came back from it and the app then left them', async () => {
    const { host, App } = appOver('page', true, 'holders');
    mount(<App />);
    await toTheHolders(host);
    fireEvent.click(screen.getByTestId('go-team'));
    fireEvent.click(screen.getByTestId('go-home'));
    fireEvent.click(screen.getByTestId('go-team'));
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('');
  });

  it('come back as they were, however long the reader stayed, when it took their place', async () => {
    const { host, App } = appOver('page', false, 'holders');
    mount(<App />);
    await toTheHolders(host);
    fireEvent.click(screen.getByTestId('go-team'));
    fireEvent.click(await screen.findByTestId('rbac-tab-team'));
    expect((await searchBox()).value).toBe('ana');
  });
});

describe('one member on a device', () => {
  it('shows the member it is handed', async () => {
    const host = device();
    mount(<host.MemberScreen userId="u-ana" />);
    expect((await screen.findAllByText('Ana Prado')).length).toBeGreaterThan(0);
    expect(screen.getByText('2026-01-02')).toBeTruthy();
    expect(host.asked).toEqual(['/api/admin/permissions', '/api/admin/team/u-ana']);
  });

  it('lets a long name wrap beside the picture, not run off the card', async () => {
    const host = device();
    mount(<host.MemberScreen userId="u-ana" />);
    const email = await screen.findByText('u-ana@example.com');
    expect(getComputedStyle(email.parentElement!).flexShrink).toBe('1');
  });

  it('says not found with no member, and asks the server for none', async () => {
    const host = device();
    mount(<host.MemberScreen />);
    expect(await screen.findByTestId('member-not-found')).toBeTruthy();
    expect(screen.getByText(COPY.memberProfile.notFoundTitle)).toBeTruthy();
    expect(host.asked).toEqual(['/api/admin/permissions']);
  });

  it('opens the other tab of the member', async () => {
    const host = device();
    mount(<host.MemberScreen userId="u-ana" />);
    const tabs = await screen.findByTestId('member-profile-tabs');
    fireEvent.click(within(tabs).getByText(COPY.memberProfile.tabs.items));
    expect(await screen.findByTestId('member-items-tab')).toBeTruthy();
  });
});
