import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import * as full from '../index';
import * as portable from '../plan-compare';
import type { UpsellPrompt } from '../upsell-channel';

/**
 * `@12-apps/entitlements/react/plan-compare` (FUT-6996): opening the plan
 * comparison from a screen on every device. Three promises: it IS `./react`'s
 * opener and channel (a prompt host subscribed through either entry hears the
 * other), the opener raises the same prompt it always did, and nothing it
 * imports reaches a package but React's types: a consumer's multi-device gate
 * reads the `react-native` condition as the package's word for that.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

const unsubscribes: Array<() => void> = [];

/** Subscribe a prompt host through `subscribe`, recording what it hears. */
function hostOn(subscribe: (listener: (prompt: UpsellPrompt) => void) => () => void): UpsellPrompt[] {
  const heard: UpsellPrompt[] = [];
  unsubscribes.push(subscribe((prompt) => heard.push(prompt)));
  return heard;
}

afterEach(() => {
  for (const unsubscribe of unsubscribes.splice(0)) unsubscribe();
});

describe('the portable plan-compare entry', () => {
  it('re-exports the very opener and channel of @12-apps/entitlements/react', () => {
    expect(portable.openPlanCompare).toBe(full.openPlanCompare);
    expect(portable.raiseUpsell).toBe(full.raiseUpsell);
    expect(portable.subscribeToUpsell).toBe(full.subscribeToUpsell);
    expect(portable.upsellPromptFromPaymentRequired).toBe(full.upsellPromptFromPaymentRequired);
  });

  it('exports nothing but the opener, the channel and the 402 body parser', () => {
    expect(Object.keys(portable).sort()).toEqual(['openPlanCompare', 'raiseUpsell', 'subscribeToUpsell', 'upsellPromptFromPaymentRequired']);
  });

  it('turns a plan denial body into the prompt to raise, and anything else into null (FUT-8315)', () => {
    const body = { code: 'entitlement_required', feature: 'rbac.network', requiredPlan: 'pro' };
    const prompt = portable.upsellPromptFromPaymentRequired(402, body);
    expect(prompt).toEqual(full.upsellPromptFromPaymentRequired(402, body));
    expect(prompt).toMatchObject({ feature: 'rbac.network', requiredPlan: 'pro' });
    expect(portable.upsellPromptFromPaymentRequired(409, body)).toBeNull();
    expect(portable.upsellPromptFromPaymentRequired(402, { code: 'disabled-by-tenant', feature: 'rbac.network' })).toBeNull();
  });

  it('a host subscribed through the full entry hears an opener called through this one', () => {
    const heard = hostOn(full.subscribeToUpsell);
    portable.openPlanCompare({ feature: 'reports.export', keys: ['reports.export', 'reports.schedule'], plan: 'pro' });
    expect(heard).toEqual([
      { feature: 'reports.export', requiredPlan: 'pro', reason: 'not-entitled', compareKeys: ['reports.export', 'reports.schedule'] },
    ]);
  });

  it('raises the screen\'s own rows, words and offer, keyed by the lines that decide them', () => {
    const heard = hostOn(portable.subscribeToUpsell);
    portable.openPlanCompare({
      feature: 'reports.export',
      rows: [
        { key: 'reports.export', label: 'Export to CSV' },
        { key: 'reports.export', label: 'Export to PDF' },
      ],
      title: 'Compare',
      subtitle: 'Sub',
      footnote: 'Note',
      offer: 'each',
    });
    expect(heard).toEqual([
      {
        feature: 'reports.export',
        requiredPlan: null,
        reason: 'not-entitled',
        compareKeys: ['reports.export'],
        compareTitle: 'Compare',
        compareRows: [
          { key: 'reports.export', label: 'Export to CSV' },
          { key: 'reports.export', label: 'Export to PDF' },
        ],
        compareOffer: 'each',
        compareSubtitle: 'Sub',
        compareFootnote: 'Note',
      },
    ]);
  });

  it('is a no-op, and throws nothing, while no host is subscribed', () => {
    expect(() => portable.openPlanCompare({ feature: 'reports.export', keys: ['reports.export'] })).not.toThrow();
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources and package.json) and never write: the
   assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

/** Every module reached from `file` through relative imports, and every bare specifier. */
function closure(file: string, seen = new Set<string>(), bare = new Set<string>()): { files: Set<string>; bare: Set<string> } {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  for (const match of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
    const spec = match[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx', '/index.ts'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) closure(next, seen, bare);
  }
  return { files: seen, bare };
}

describe('what the portable plan-compare entry is allowed to reach', () => {
  it('reaches react (for a type) and the pure core only: no MUI, no ui, no react-dom', () => {
    const reached = closure(join(pkgRoot, 'src/react/plan-compare.ts'));
    expect([...reached.bare].sort()).toEqual(['react']);
    const files = [...reached.files].map((f) => f.slice(pkgRoot.length + 1)).sort();
    expect(files).toEqual([
      'src/core/types.ts',
      'src/plan-wire.ts',
      'src/react/comparison-rows.ts',
      'src/react/plan-compare-request.ts',
      'src/react/plan-compare.ts',
      'src/react/upsell-channel.ts',
    ]);
    for (const file of reached.files) {
      const text = readFileSync(file, 'utf8');
      for (const line of text.split('\n').filter((l) => /\bfrom\s+['"]react['"]/.test(l))) {
        expect(line).toMatch(/^(import|export) type /);
      }
    }
  });

  it('declares a react-native condition, first, naming the same file as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/plan-compare'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toBe(entry?.default);
    expect(entry?.default).toBe('./src/react/plan-compare.ts');
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
