import { discountsWebManifest } from '@12-apps/discounts/manifest/web';
import type { DiscountBulkResult, DiscountsBulkSlotProps, DiscountsResult, DiscountsTransport, DiscountWireRecord, WireTargetGroup } from '@12-apps/discounts/react';
import { EN_US_DISCOUNTS_WEB_COPY } from '@12-apps/discounts/react/en-US';
import { PT_BR_DISCOUNTS_WEB_COPY } from '@12-apps/discounts/react/pt-BR';
import { Fields } from '@12-apps/ui/form/total-form';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

/**
 * The discounts admin of `@12-apps/discounts` as Metro resolves it from the
 * PUBLISHED tarball (FUT-9322): the list, the form and the bulk dialog, through
 * the `react-native` condition of its four entries, with no router around them.
 * The android export bundling them is the proof that no router and no MUI comes
 * along. The server answers from memory, and the line on top says the last
 * write it got.
 */
const RULE: DiscountWireRecord = {
  id: 'welcome',
  name: '10% de boas-vindas',
  type: 'PERCENTAGE',
  percentOffBp: 1_000,
  amountOffCents: null,
  scope: 'ORDER',
  trigger: 'CODE',
  code: 'BEMVINDO10',
  startsAt: null,
  endsAt: null,
  minSubtotalCents: 3_000,
  usageLimit: 500,
  perBuyerLimit: 1,
  usageCount: 87,
  stackable: true,
  active: true,
  categoryIds: [],
  menuItemIds: [],
  createdAt: '2026-08-01T00:00:00.000Z',
};

const RULES: DiscountWireRecord[] = [
  RULE,
  { ...RULE, id: 'drinks', name: 'Bebidas em agosto', type: 'FIXED_AMOUNT', percentOffBp: null, amountOffCents: 300, scope: 'CATEGORY', trigger: 'AUTOMATIC', code: null, categoryIds: ['c-drinks'], startsAt: '2026-08-01T00:00:00.000Z', endsAt: '2026-09-01T00:00:00.000Z' },
  { ...RULE, id: 'combo', name: 'Combo de aniversário com hambúrguer, batata e refrigerante', percentOffBp: 2_000, scope: 'COMBO', trigger: 'AUTOMATIC', code: null, active: false, comboRequirements: [{ menuItemIds: ['m-burger'], categoryIds: [], quantity: 1 }, { menuItemIds: [], categoryIds: ['c-drinks'], quantity: 2 }] },
];

const GROUPS: WireTargetGroup[] = [
  { targetType: 'CATEGORY', slug: 'categories', label: 'Categorias', nests: true, targets: [{ id: 'c-drinks', name: 'Bebidas', parentId: null }] },
  { targetType: 'ITEM', slug: 'products', label: 'Produtos', nests: false, targets: [{ id: 'm-burger', name: 'Hambúrguer da casa' }] },
];

const REFUSED = 'O servidor está ocupado. Tente de novo em um minuto.';

/** Every row of a batch applied but the last, which the server refused. */
function applied(ids: readonly string[]): DiscountBulkResult {
  const rows = ids.map((id, index) => {
    const ok = index < ids.length - 1;
    return { id, name: id, status: ok ? 'ok' : 'failed', code: ok ? 'activated' : 'busy', message: ok ? 'Feito.' : REFUSED, retryable: !ok } as const;
  });
  return { operation: 'setActive', validateOnly: false, counts: { ok: ids.length - 1, unchanged: 0, skipped: 0, failed: 1 }, rows: [...rows] } as DiscountBulkResult;
}

/** `state` is `empty`, `fails` (every read) or `refused` (every write). */
function serverOf(state: string | null, wrote: (line: string) => void): DiscountsTransport {
  let rows = state === 'empty' ? [] : RULES;
  return {
    get: <T,>(path: string): Promise<T> => {
      const [route, search = ''] = path.split('?');
      if (route?.endsWith('/targets')) return Promise.resolve({ data: GROUPS } as T);
      if (state === 'fails') return Promise.reject(new Error(REFUSED));
      const words = (new URLSearchParams(search).get('q') ?? '').toLowerCase();
      const data = rows.filter(({ name }) => name.toLowerCase().includes(words));
      const pagination = { page: 1, pageSize: 20, total: data.length, pageCount: 1, hasNextPage: false, hasPreviousPage: false };
      return Promise.resolve({ data, pagination } as T);
    },
    send: <T,>(path: string, method: string, body?: unknown): Promise<DiscountsResult<T>> => {
      wrote(`${method} ${path.replace('/api/admin/harness/discounts', '')} ${JSON.stringify(body ?? null)}`);
      if (state === 'refused') return Promise.resolve({ ok: false, error: REFUSED, status: 503 });
      if (path.endsWith('/bulk')) return Promise.resolve({ ok: true, data: applied((body as { ids: string[] }).ids) as T });
      if (method === 'DELETE') rows = rows.filter(({ id }) => !path.endsWith(`/${id}`));
      return Promise.resolve({ ok: true, data: null as T });
    },
  };
}

/** The host's money input: a plain text field. */
const MoneyField = ({ name, label }: { name: string; label: string }): React.JSX.Element => <Fields.TextField name={name} label={label} placeholder="0,00" />;

/** The host's report of a batch: how many were done, and why one was not. */
function Report({ state, children }: DiscountsBulkSlotProps): React.JSX.Element {
  const failed = state.phase === 'done' ? state.result.rows.filter(({ status }) => status === 'failed') : [];
  return (
    <Stack gap={1}>
      <Text size="sm" testID="discounts-report">
        {state.phase === 'done' ? `${String(state.result.counts.ok)} ok, ${failed.map(({ message }) => message).join(' ')}` : state.phase}
      </Text>
      {children}
    </Stack>
  );
}

/** `locale=en-US` shows the English pack. */
export function DiscountsView({ state, locale }: { state: string | null; locale: string | null }): React.JSX.Element {
  const [note, setNote] = React.useState('nothing yet');
  const english = locale === 'en-US';
  const [surface] = React.useState(() =>
    discountsWebManifest.surface.create({
      apiBase: '/api/admin/harness',
      copy: english ? EN_US_DISCOUNTS_WEB_COPY : PT_BR_DISCOUNTS_WEB_COPY,
      locale: english ? 'en-US' : 'pt-BR',
      currency: english ? 'USD' : 'BRL',
      currencyField: MoneyField,
      onError: () => undefined,
      transport: serverOf(state, setNote),
      bulkSlot: Report,
    }),
  );
  return (
    <Stack gap={2}>
      <Text size="sm" testID="discounts-note">
        {note}
      </Text>
      <surface.Screen />
    </Stack>
  );
}
