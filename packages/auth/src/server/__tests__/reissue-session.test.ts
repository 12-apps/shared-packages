// @vitest-environment node
import { decode, encode } from '@auth/core/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApiAuth } from '../../create-api-auth';
import { reissueSessionCookie } from '../reissue-session';
import { encodeSessionToken, sessionCookieName } from '../session-token';

const ORIGIN = 'https://app.example.com';
const LIFETIME = 3600;
const CONFIG = { secret: 'synthetic-test-secret-at-least-32-characters', baseUrl: ORIGIN, maxAgeSeconds: LIFETIME };
const NAME = sessionCookieName(CONFIG);
const IDENTITY = {
  id: 'user-one', email: 'owner@example.com', name: 'Owner', image: null, provider: 'google', isSuperadmin: false,
  claims: { uid: 'host-1', reach: 'old' },
};
const START = Date.parse('2026-06-01T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

const withCookies = (cookie: string) => new Request(`${ORIGIN}/any`, { headers: { cookie } });
const read = (token: string) => decode({ token, secret: CONFIG.secret, salt: NAME });

const namesOf = (written: string[]) => written.map((entry) => entry.slice(0, entry.indexOf('=')));

/** A browser's jar after these `Set-Cookie` lines: `Max-Age=0` removes, the rest replaces. */
function jarAfter(cookie: string, lines: string[]): string {
  const jar = new Map(cookie.split('; ').map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
  for (const line of lines) {
    const pair = line.split('; ')[0] ?? '';
    const name = pair.slice(0, pair.indexOf('='));
    if (line.includes('Max-Age=0')) jar.delete(name);
    else jar.set(name, pair.slice(name.length + 1));
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
}

describe('reissueSessionCookie', () => {
  it('replaces the named claim, and Auth.js reads the same login back', async () => {
    const api = createApiAuth({ secret: CONFIG.secret, authUrl: ORIGIN, trustHost: true, providers: [] });
    const cookie = `${NAME}=${await encodeSessionToken(CONFIG, IDENTITY)}`;
    const before = await api.auth(withCookies(cookie));

    const lines = await reissueSessionCookie(CONFIG, withCookies(cookie), { reach: 'new' });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);

    const after = await api.auth(withCookies(jarAfter(cookie, lines)));
    expect(after?.claims).toEqual({ uid: 'host-1', reach: 'new' });
    expect(after?.user).toEqual(before?.user);
    expect(after?.loginSessionId).toBe(before?.loginSessionId);
  });

  it('never moves the expiry later, however many times it runs', async () => {
    const first = await encodeSessionToken(CONFIG, IDENTITY);
    const original = (await read(first))?.exp ?? 0;
    const state = { cookie: `${NAME}=${first}` };
    for (let step = 1; step <= 3; step += 1) {
      vi.setSystemTime(START + step * 900_000);
      const lines = await reissueSessionCookie(CONFIG, withCookies(state.cookie), { reach: String(step) });
      // At the full hour the login is over: nothing is written after it.
      expect(lines).toHaveLength(1);
      state.cookie = jarAfter(state.cookie, lines);
    }
    const last = (await read(state.cookie.slice(NAME.length + 1)))?.exp ?? 0;
    expect(last).toBeLessThanOrEqual(original);
    expect(last).toBeGreaterThanOrEqual(original - 3);

    vi.setSystemTime(START + LIFETIME * 1000);
    expect(await reissueSessionCookie(CONFIG, withCookies(state.cookie), { reach: 'late' })).toEqual([]);
  });

  it('keeps an old token that has no claims, and adds them', async () => {
    const legacy = await encode({ secret: CONFIG.secret, salt: NAME, token: { sub: 'user-one', email: 'owner@example.com' } });
    const cookie = `${NAME}=${legacy}`;
    const lines = await reissueSessionCookie(CONFIG, withCookies(cookie), { reach: 'new' });
    const token = await read(jarAfter(cookie, lines).slice(NAME.length + 1));
    expect(token).toMatchObject({ sub: 'user-one', email: 'owner@example.com', claims: { reach: 'new' } });
    expect(token?.loginSessionId).toBeUndefined();
  });

  it('writes nothing for no cookie, a tampered one, another secret or an expired one', async () => {
    const good = await encodeSessionToken(CONFIG, IDENTITY);
    const foreign = await encodeSessionToken({ ...CONFIG, secret: 'another-synthetic-secret-32-characters' }, IDENTITY);
    const reissue = (cookie: string) => reissueSessionCookie(CONFIG, withCookies(cookie), { reach: 'new' });
    expect(await reissueSessionCookie(CONFIG, new Request(ORIGIN), { reach: 'new' })).toEqual([]);
    expect(await reissue(`${NAME}=${good.slice(0, -4)}AAAA`)).toEqual([]);
    expect(await reissue(`${NAME}=${foreign}`)).toEqual([]);
    expect(await reissue(`other=${good}`)).toEqual([]);
    vi.setSystemTime(START + (LIFETIME + 60) * 1000);
    expect(await reissue(`${NAME}=${good}`)).toEqual([]);
  });

  it('writes nothing when the deployment has no secret', async () => {
    const cookie = `${NAME}=${await encodeSessionToken(CONFIG, IDENTITY)}`;
    expect(await reissueSessionCookie({ ...CONFIG, secret: '' }, withCookies(cookie), { reach: 'new' })).toEqual([]);
  });

  it('splits a value too long for one cookie as Auth.js does, and clears what the split leaves behind', async () => {
    const api = createApiAuth({ secret: CONFIG.secret, authUrl: ORIGIN, trustHost: true, providers: [] });
    const single = `${NAME}=${await encodeSessionToken(CONFIG, IDENTITY)}`;
    const long = 'x'.repeat(5000);

    const split = await reissueSessionCookie(CONFIG, withCookies(single), { reach: long });
    expect(namesOf(split)).toEqual([NAME, `${NAME}.0`, `${NAME}.1`]);
    expect(split[0]).toContain('Max-Age=0');
    const chunked = jarAfter(single, split);
    expect((await api.auth(withCookies(chunked)))?.claims?.reach).toBe(long);

    // The jar may list the chunks in any order.
    const reversed = chunked.split('; ').reverse().join('; ');
    const joined = await reissueSessionCookie(CONFIG, withCookies(reversed), { reach: 'short' });
    const back = jarAfter(reversed, joined);
    expect(back.split('; ')).toHaveLength(1);
    expect((await api.auth(withCookies(back)))?.claims).toEqual({ uid: 'host-1', reach: 'short' });
  });

  it('drops Secure and its prefix on a plain-http deployment', async () => {
    const local = { ...CONFIG, baseUrl: 'http://localhost:3000' };
    const cookie = `${sessionCookieName(local)}=${await encodeSessionToken(local, IDENTITY)}`;
    const written = await reissueSessionCookie(local, withCookies(cookie), { reach: 'new' });
    expect(written).toHaveLength(1);
    expect(written[0]).toMatch(/^authjs\.session-token=/);
    expect(written[0]).not.toContain('Secure');
  });
});
