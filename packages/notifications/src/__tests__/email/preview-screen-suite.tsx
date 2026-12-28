import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EN_US_EMAIL_PREVIEW_COPY as COPY } from '../../email/previews/react/copy.en-US';
import { createEmailPreviewScreen } from '../../email/previews/react/preview-screen';

/**
 * Every state and action of the one shared page. `preview-screen.web.test.tsx`
 * runs it over the web pieces of `@12-apps/ui`, `preview-screen.native.test.tsx`
 * over the native ones, so neither platform can lose what the other keeps.
 */

const API = '/api/platform/email-previews';
const ROWS = [
  { id: 'auth:verification', key: 'verification', family: 'account access', owner: '@acme/auth', subject: 'Confirm your email' },
  { id: 'order.paid', key: 'order.paid', family: 'notifications', owner: 'apps/web', subject: 'Payment confirmed' },
];
const HTML = '<!DOCTYPE html><html><body><h1>Hello</h1></body></html>';
const TEXT = 'Hello Ana,\n\n  one step left.\n';

interface Answers {
  index?: () => Promise<Response>;
  detail?: () => Promise<Response>;
}

const json = (body: unknown, status = 200): Promise<Response> =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const never = (): Promise<Response> => new Promise<Response>(() => undefined);

/** The surface: it answers in the language it was asked for, `en-US` when asked for none. */
function serve(answers: Answers = {}): () => string[] {
  const asked: string[] = [];
  const answer = (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    asked.push(url);
    const locale = new URLSearchParams(url.split('?')[1]).get('locale') || 'en-US';
    const row = ROWS.find((one) => url.startsWith(`${API}/${encodeURIComponent(one.id)}?`));
    if (row) return answers.detail?.() ?? json({ data: { ...row, locale, html: HTML, text: TEXT } });
    const coverage = { missing: ['stock.low'], orphan: ['old.mail'] };
    return answers.index?.() ?? json({ data: { locale, locales: ['pt-BR', 'en-US'], items: ROWS, coverage } });
  };
  vi.stubGlobal('fetch', vi.fn(answer));
  return () => asked;
}

const { page: Page } = createEmailPreviewScreen({ apiBase: API, copy: COPY });

const press = async (testID: string): Promise<void> => {
  fireEvent.click(await screen.findByTestId(testID));
};

function open(answers: Answers = {}): () => string[] {
  const asked = serve(answers);
  render(<Page />);
  return asked;
}

/** React Native's `window`: it is there, with no address and no history. Naming one takes away that one alone. */
function withoutAddressBar(missing: readonly string[] = ['location', 'history']): void {
  const page = window;
  const bare = new Proxy(page, {
    get(target, key) {
      if (missing.includes(String(key))) return undefined;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' && !/^[A-Z]/.test(String(key)) ? value.bind(target) : value;
    },
  });
  vi.stubGlobal('window', bare);
}

export function describeSharedScreen(platform: 'web' | 'native'): void {
  describe(`the e-mail preview screen, ${platform}`, () => {
    beforeEach(() => window.history.replaceState({}, '', '/console?keep=1#/previews'));
    afterEach(() => {
      cleanup();
      vi.unstubAllGlobals();
    });

    it('says it is loading until the catalogue answers', async () => {
      open({ index: never });
      expect((await screen.findByTestId('email-preview-index-loading')).textContent).toBe(COPY.loading);
    });

    it('shows a refused catalogue and asks again on retry', async () => {
      const whole = { locale: 'en-US', locales: ['en-US'], items: ROWS, coverage: { missing: [], orphan: [] } };
      const index = vi
        .fn<() => Promise<Response>>()
        .mockReturnValueOnce(json({ error: 'Forbidden.' }, 403))
        .mockReturnValueOnce(json({ data: whole }));
      const asked = open({ index });
      const failure = await screen.findByTestId('email-preview-error');
      expect(failure.textContent).toContain(COPY.loadError);
      expect(failure.textContent).toContain('Forbidden.');
      // The tone of a failure, not of a note: it interrupts what is being read out.
      expect(failure.querySelector('[aria-live]')?.getAttribute('aria-live')).toBe('assertive');
      fireEvent.click(screen.getByText(COPY.retry));
      await screen.findByTestId('email-preview-row-order.paid');
      await waitFor(() => expect(screen.queryByTestId('email-preview-error')).toBeNull());
      expect(asked()).toHaveLength(2);
      // Nothing missing and nothing orphaned: no notice.
      await waitFor(() => expect(screen.queryByTestId('email-preview-coverage')).toBeNull());
    });

    it('names both halves of the coverage gap', async () => {
      open();
      const notice = (await screen.findByTestId('email-preview-coverage')).textContent;
      for (const part of [COPY.coverageTitle, COPY.missingSamples('stock.low'), COPY.orphanSamples('old.mail')]) {
        expect(notice).toContain(part);
      }
    });

    it.each([
      { half: 'missing', coverage: { missing: ['stock.low'], orphan: [] }, said: COPY.missingSamples('stock.low') },
      { half: 'orphan', coverage: { missing: [], orphan: ['old.mail'] }, said: COPY.orphanSamples('old.mail') },
    ])('names the $half half alone when it is the only gap', async ({ coverage, said }) => {
      open({ index: () => json({ data: { locale: 'en-US', locales: ['en-US'], items: ROWS, coverage } }) });
      expect((await screen.findByTestId('email-preview-coverage')).textContent).toBe(`${COPY.coverageTitle}${said}`);
    });

    it('groups the rows by owner, each one named by its three lines', async () => {
      open();
      const group = await screen.findByTestId('email-preview-owner-@acme/auth');
      const verification = screen.getByTestId('email-preview-row-auth:verification');
      expect(group.contains(verification)).toBe(true);
      expect(group.textContent).toContain('@acme/auth');
      expect(group.contains(screen.getByTestId('email-preview-row-order.paid'))).toBe(false);
      expect(verification.getAttribute('aria-label')).toBe('Confirm your email account access verification');
      for (const part of ['Confirm your email', 'account access', 'verification']) expect(verification.textContent).toContain(part);
    });

    it('filters the rows, and says so when none is left', async () => {
      open();
      const filter = await screen.findByTestId('email-preview-filter');
      fireEvent.change(filter, { target: { value: 'PAYMENT' } });
      await waitFor(() => expect(screen.queryByTestId('email-preview-owner-@acme/auth')).toBeNull());
      expect(screen.getByTestId('email-preview-row-order.paid')).toBeDefined();
      fireEvent.change(filter, { target: { value: 'zzz' } });
      expect((await screen.findByTestId('email-preview-no-matches')).textContent).toBe(COPY.noMatches);
    });

    it('opens the picked mail and marks its row alone', async () => {
      const asked = open();
      expect((await screen.findByTestId('email-preview-empty')).textContent).toBe(COPY.pickOne);
      await press('email-preview-row-order.paid');
      expect((await screen.findByTestId('email-preview-subject')).textContent).toBe('Payment confirmed');
      expect(asked()).toEqual([`${API}?locale=`, `${API}/order.paid?locale=en-US`]);
      // The web says `aria-current`; a device announces the row from its selected state.
      const mark = platform === 'web' ? 'aria-current' : 'aria-selected';
      expect(screen.getByTestId('email-preview-row-order.paid').getAttribute(mark)).toBe('true');
      expect(screen.getByTestId('email-preview-row-auth:verification').getAttribute(mark)).not.toBe('true');
    });

    it('says the mail is loading, and shows one that failed', async () => {
      open({ detail: never });
      await press('email-preview-row-order.paid');
      expect((await screen.findByTestId('email-preview-detail-loading')).textContent).toBe(COPY.loading);
      cleanup();
      open({ detail: () => json({ error: 'No such mail.' }, 404) });
      expect((await screen.findByTestId('email-preview-error')).textContent).toContain('No such mail.');
      expect(screen.getByTestId('email-preview-row-order.paid')).toBeDefined();
    });

    it('asks again for a mail that failed, on retry', async () => {
      const mail = { ...ROWS[1], locale: 'en-US', html: HTML, text: TEXT };
      const detail = vi
        .fn<() => Promise<Response>>()
        .mockReturnValueOnce(json({ error: 'No such mail.' }, 404))
        .mockReturnValueOnce(json({ data: mail }));
      const asked = open({ detail });
      await press('email-preview-row-order.paid');
      await screen.findByTestId('email-preview-error');
      fireEvent.click(screen.getByText(COPY.retry));
      expect((await screen.findByTestId('email-preview-subject')).textContent).toBe('Payment confirmed');
      await waitFor(() => expect(screen.queryByTestId('email-preview-error')).toBeNull());
      expect(asked().filter((url) => url === `${API}/order.paid?locale=en-US`)).toHaveLength(2);
    });

    it('frames the mail as it was sent, at the width that is pressed', async () => {
      open();
      await press('email-preview-row-order.paid');
      const frame = await screen.findByTestId('email-preview-frame');
      // Which one it is also says which build of `@12-apps/ui` this lane resolved.
      expect(frame.tagName).toBe(platform === 'web' ? 'IFRAME' : 'DIV');
      const sent =
        platform === 'web' ? frame.getAttribute('srcdoc') : screen.getByTestId('web-view').getAttribute('data-html');
      expect(sent).toBe(HTML);
      const named =
        platform === 'web' ? frame.getAttribute('title') : screen.getByTestId('web-view').getAttribute('aria-label');
      expect(named).toBe(COPY.frameTitle);
      const width = (): string => getComputedStyle(screen.getByTestId('email-preview-frame')).width;
      expect(width()).toBe('100%');
      await press('email-preview-width-item-mobile');
      await waitFor(() => expect(width()).toBe('390px'));
    });

    it('never draws the mail wider than the box around it', async () => {
      open();
      await press('email-preview-row-order.paid');
      await press('email-preview-width-item-mobile');
      expect(getComputedStyle(await screen.findByTestId('email-preview-frame')).maxWidth).toBe('100%');
    });

    it('shows the three views, the widths on the first alone', async () => {
      open();
      await press('email-preview-row-order.paid');
      await screen.findByTestId('email-preview-frame');
      await press('email-preview-width-item-mobile');
      await press('email-preview-tabs-item-text');
      expect((await screen.findByTestId('email-preview-text')).textContent).toBe(TEXT);
      await waitFor(() => expect(screen.queryByTestId('email-preview-width')).toBeNull());
      await waitFor(() => expect(screen.queryByTestId('email-preview-frame')).toBeNull());
      await press('email-preview-tabs-item-source');
      expect((await screen.findByTestId('email-preview-source')).textContent).toBe(HTML);
    });

    it('keeps the filter and the open view through a change of language', async () => {
      const asked = open();
      await press('email-preview-row-order.paid');
      await screen.findByTestId('email-preview-frame');
      await press('email-preview-tabs-item-text');
      fireEvent.change(screen.getByTestId('email-preview-filter'), { target: { value: 'payment' } });
      await press('email-preview-locale-item-pt-BR');
      await waitFor(() => expect(asked()).toContain(`${API}/order.paid?locale=pt-BR`));
      expect(asked()).toContain(`${API}?locale=pt-BR`);
      expect((await screen.findByTestId('email-preview-text')).textContent).toBe(TEXT);
      expect(screen.getByTestId<HTMLInputElement>('email-preview-filter').value).toBe('payment');
    });

    it('keeps both choices in the address, and the rest of the address', async () => {
      open();
      await press('email-preview-row-order.paid');
      await press('email-preview-locale-item-pt-BR');
      await waitFor(() => expect(window.location.search).toBe('?keep=1&id=order.paid&locale=pt-BR'));
      expect(window.location.pathname + window.location.hash).toBe('/console#/previews');
    });

    it('opens the mail and the language the address names', async () => {
      window.history.replaceState({}, '', '/console?id=order.paid&locale=pt-BR');
      const asked = open();
      await screen.findByTestId('email-preview-frame');
      expect(asked()).toEqual([`${API}?locale=pt-BR`, `${API}/order.paid?locale=pt-BR`]);
    });

    it('keeps both choices itself where there is no address', async () => {
      const address = window.location.href;
      const page = window;
      withoutAddressBar();
      const asked = open();
      await press('email-preview-row-order.paid');
      await screen.findByTestId('email-preview-frame');
      await press('email-preview-locale-item-pt-BR');
      await waitFor(() => expect(asked()).toContain(`${API}/order.paid?locale=pt-BR`));
      await press('email-preview-row-auth:verification');
      await waitFor(() => expect(asked()).toContain(`${API}/auth%3Averification?locale=pt-BR`));
      expect(page.location.href).toBe(address);
    });

    it.each(['location', 'history'])('keeps both choices itself where only the %s is missing', async (missing) => {
      window.history.replaceState({}, '', '/console?id=order.paid&locale=pt-BR');
      withoutAddressBar([missing]);
      const asked = open();
      // Half an address is none: what it names is not opened, and a pick still works.
      expect((await screen.findByTestId('email-preview-empty')).textContent).toBe(COPY.pickOne);
      await press('email-preview-row-auth:verification');
      await screen.findByTestId('email-preview-frame');
      expect(asked()).toEqual([`${API}?locale=`, `${API}/auth%3Averification?locale=en-US`]);
    });
  });
}
