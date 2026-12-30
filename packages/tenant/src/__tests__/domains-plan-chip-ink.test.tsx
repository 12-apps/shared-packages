// @vitest-environment jsdom
/**
 * The "not in your plan" chip a live row draws after its re-verify answered
 * 402 (FUT-9536) reads at WCAG AA (4.5:1) on the card, by day and by night: the
 * outlined primary chip read 3.38:1 focused and 3.95:1 at rest by day, 3.88:1
 * focused by night, where the host's own chip with the same sentence is
 * neutral since FUT-9281. Read off the painted colours, as that host's
 * `plan-upgrade-chip-ink.test.tsx` does: the label's ink against the chip's own
 * ground laid over the card, at rest, on hover and on keyboard focus.
 */
import { UiProvider } from '@12-apps/ui/provider';
import { useTheme } from '@12-apps/ui/mui/styles';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainsCopy,
} from '../domains/react';

type Rgba = readonly [number, number, number, number];
type Mode = 'light' | 'dark';
type State = 'rest' | 'hover' | 'focus';

const AA = 4.5;
/** A control's boundary against what it sits on (WCAG 1.4.11). */
const BOUNDARY = 3;

/**
 * The themes the chip is read under: the package's own, as every suite here
 * renders it, and a host's orange brand on its own grounds, a pale card by day
 * and a green-black one by night (an outlined primary chip took that orange as
 * its ink and its tint, which is how the defect was found).
 */
const THEMES = {
  plain: () => ({}),
  'orange brand': (mode: Mode) => ({
    palette:
      mode === 'dark'
        ? { primary: '#EE7B1F', background: { default: '#1C231C', paper: '#283127' } }
        : { primary: '#B4552E', background: { default: '#F4F6F3', paper: '#F4F6F3' } },
  }),
} as const;
type Brand = keyof typeof THEMES;
const PLAN_LOCKED = 'Não incluído no seu plano.';

/** Every word names its key, but the chip's, which carries the sentence the host gives it. */
function group(shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(shape).map(([key, kind]) => [
      key,
      kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args.map(String)].join(' ')}»`,
    ]),
  );
}

function pack(): TenantDomainsCopy {
  return {
    records: group(TENANT_DOMAINS_COPY_SHAPE.records),
    pair: {
      ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
      pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
      answersAt: () => ({ before: '«answersAt»', after: '' }),
      redirectsFrom: () => ({ before: '', after: '' }),
      locale: 'pt-BR',
    },
    active: { ...group(TENANT_DOMAINS_COPY_SHAPE.active), planLocked: PLAN_LOCKED },
    closeAlert: '«close»',
  } as unknown as TenantDomainsCopy;
}

function liveDomain(): TenantDomainItem {
  return {
    id: 'd1',
    hostname: 'example.net',
    wwwHostname: 'www.example.net',
    principal: 'root',
    principalHostname: 'example.net',
    status: 'ACTIVE',
    recordName: '_check.example.net',
    dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] }, pointing: [] },
    dnsPointsHere: true,
    canonical: true,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: '2026-12-29T09:10:00.000Z',
    createdAt: '2026-01-01T00:00:00Z',
  };
}

/** The verify the route answered 402: the live row trades its button for the chip. */
function planRefusal(domain: TenantDomainItem): TenantDomainRefusal<TenantDomainItem> {
  return { key: domain.id, message: '«route says no»', input: { kind: 'verify', domain }, reason: 'plan' };
}

/** The card's ground, as the theme hands it to the host that lays the panel on it. */
function CardGround(): ReactElement {
  return <span data-testid="card-ground" data-paper={useTheme().palette.background.paper} />;
}

/** `rgb()` / `rgba()`, or a hex `#rgb` / `#rrggbb` as a theme states its grounds. */
function parse(color: string): Rgba {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/iu.exec(color.trim())?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16)).concat(1) as unknown as Rgba;
  }
  const parts = color.match(/[\d.]+/gu)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0, a = 1] = parts;
  return [r, g, b, a];
}

/** `top` laid over an opaque `under`. */
function over(top: Rgba, under: Rgba): Rgba {
  const a = top[3];
  return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (lr ?? 0) + 0.7152 * (lg ?? 0) + 0.0722 * (lb ?? 0);
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** Every rule of the page, grouping rules (`@media`, `@supports`) opened. */
function allRules(rules: CSSRuleList): CSSStyleRule[] {
  return Array.from(rules).flatMap((rule) =>
    'cssRules' in rule && !('selectorText' in rule) ? allRules((rule as CSSGroupingRule).cssRules) : [rule as CSSStyleRule],
  );
}

/** The ground a `:hover` rule paints on `el` (jsdom applies no `:hover`, so the rule is read). */
function hoverGround(el: HTMLElement): string {
  const rules = Array.from(document.styleSheets).flatMap((sheet) => allRules(sheet.cssRules));
  const hits = rules.filter(
    (rule) =>
      rule.selectorText?.includes(':hover') &&
      rule.style.getPropertyValue('background-color') !== '' &&
      rule.selectorText.split(',').some((selector) => el.matches(selector.replace(/:hover/gu, '').trim() || '*')),
  );
  const last = hits.at(-1);
  if (last === undefined) throw new Error('no :hover ground for the chip');
  return last.style.getPropertyValue('background-color');
}

/** The border a `:hover` rule paints on the chip, if one does (jsdom applies no `:hover`). */
function hoverBorder(el: HTMLElement): string | undefined {
  const rules = Array.from(document.styleSheets).flatMap((sheet) => allRules(sheet.cssRules));
  const hits = rules.filter(
    (rule) =>
      rule.selectorText?.includes(':hover') &&
      rule.style.getPropertyValue('border-color') !== '' &&
      rule.selectorText.split(',').some((selector) => el.matches(selector.replace(/:hover/gu, '').trim() || '*')),
  );
  return hits.at(-1)?.style.getPropertyValue('border-color');
}

/** The 402 card under one theme, the chip in one state; each call renders its own tree. */
function renderChip(brand: Brand, mode: Mode, state: State): { chip: HTMLElement; label: HTMLElement; card: Rgba } {
  const domain = liveDomain();
  const copy = pack();
  const { DomainsCard } = createDomainsScreen({
    copy: { locales: { 'pt-BR': copy }, defaultLocale: 'pt-BR' },
    components: { ConfirmButton: () => null, Segmented: () => null },
  });
  render(
    <UiProvider theme={{ mode, ...THEMES[brand](mode) }}>
      <CardGround />
      <DomainsCard
        domains={[domain]}
        removed={[]}
        dnsTargets={['203.0.113.10']}
        disabled={false}
        copy={copy}
        platformAddress="app.example.org/acme"
        onShowPlans={vi.fn()}
        writes={{
          writes: { errors: [planRefusal(domain)], isPending: () => false, dismiss: vi.fn() },
          run: vi.fn(),
          remove: vi.fn(async () => undefined),
        }}
      />
    </UiProvider>,
  );
  const chip = screen.getByTestId('domain-verify-plan');
  // MUI marks keyboard focus with this class (the chip takes the focus as it
  // appears); its rule repaints the chip. At rest and on hover it is not focused.
  chip.classList.toggle('Mui-focusVisible', state === 'focus');
  const card = parse(screen.getByTestId('card-ground').dataset.paper ?? '');
  return { chip, label: screen.getByText(PLAN_LOCKED), card };
}

function chipContrast(brand: Brand, mode: Mode, state: State): number {
  const { chip, label, card } = renderChip(brand, mode, state);
  const painted = state === 'hover' ? hoverGround(chip) : getComputedStyle(chip).backgroundColor;
  const ground = over(parse(painted || 'rgba(0, 0, 0, 0)'), card);
  // A translucent ink is laid over the ground it sits on.
  return contrast(over(parse(getComputedStyle(label).color), ground), ground);
}

/** The chip's outline against the card it sits on: a control's boundary needs 3:1 (WCAG 1.4.11). */
function outlineContrast(brand: Brand, mode: Mode, state: State): number {
  const { chip, card } = renderChip(brand, mode, state);
  const border = (state === 'hover' && hoverBorder(chip)) || getComputedStyle(chip).borderTopColor;
  return contrast(over(parse(border), card), card);
}

afterEach(cleanup);

describe("a live row's plan chip on the card", () => {
  for (const brand of Object.keys(THEMES) as Brand[])
    for (const mode of ['light', 'dark'] as const)
      for (const state of ['rest', 'hover', 'focus'] as const)
        it(`clears AA under the ${brand} theme in ${mode}, ${state}`, () => {
          expect(chipContrast(brand, mode, state)).toBeGreaterThanOrEqual(AA);
        });
});

describe("a live row's plan chip outline on the card", () => {
  for (const brand of Object.keys(THEMES) as Brand[])
    for (const mode of ['light', 'dark'] as const)
      for (const state of ['rest', 'hover', 'focus'] as const)
        it(`stands 3:1 off the card under the ${brand} theme in ${mode}, ${state}`, () => {
          expect(outlineContrast(brand, mode, state)).toBeGreaterThanOrEqual(BOUNDARY);
        });
});
