'use client';

/**
 * The "o que você precisa comprar?" form. One primary action; quantity and
 * region refine the ranking (totals and, later, freight) but never block a
 * search. Submits through the injected client and hands the caller the
 * requestId — navigation is the host's business.
 */
import { useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { Columns } from '@12-apps/ui/layout/Columns';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { ResearchApiClient } from './client';
import { resolveMessages, type ResearchMessages } from './messages';
import { drawnAs } from './platform';

export interface ResearchFormProps {
  client: ResearchApiClient;
  /** Called with the accepted request — the host navigates to its screen. */
  onStarted: (requestId: string) => void;
  /** Pre-filled CEP (e.g. the tenant's address); the buyer can change it. */
  defaultRegion?: string;
  /** Pre-filled search (e.g. a low-stock deep link). */
  defaultTerm?: string;
  /** Pre-filled quantity (e.g. the gap to the restock level). */
  defaultQuantity?: number;
  /** Every string this screen renders — the HOST's words (see `./messages`). */
  messages: ResearchMessages;
}

interface FormValues {
  term: string;
  brand: string;
  quantity: string;
  region: string;
}

/** The form's own width, in px, from which the fields stand two by two; under it, one a line. */
const TWO_COLUMNS_FROM = 568;

/** The four inputs; layout only — state stays with the form. */
function FormFields({
  values,
  onChange,
  t,
}: {
  values: FormValues;
  onChange: (field: keyof FormValues, value: string) => void;
  t: ResearchMessages;
}): JSX.Element {
  return (
    <Columns columns={[1, 1]} from={TWO_COLUMNS_FROM} gap={2}>
      <Input
        label={t.formTermLabel}
        placeholder={t.formTermPlaceholder}
        value={values.term}
        onChange={(event) => onChange('term', event.target.value)}
        fullWidth
        dataTestId="research-term"
      />
      <Input
        label={t.formBrandLabel}
        value={values.brand}
        onChange={(event) => onChange('brand', event.target.value)}
        fullWidth
        dataTestId="research-brand"
      />
      <Box columns={2} gap={2}>
        <Input
          label={t.formQuantityLabel}
          type="number"
          value={values.quantity}
          onChange={(event) => onChange('quantity', event.target.value)}
          fullWidth
          dataTestId="research-quantity"
        />
        <Input
          label={t.formRegionLabel}
          value={values.region}
          onChange={(event) => onChange('region', event.target.value)}
          fullWidth
          dataTestId="research-region"
        />
      </Box>
    </Columns>
  );
}

/** Trimmed, defaulted query from the raw form values. */
function toQuery(values: FormValues): {
  term: string;
  brand: string | undefined;
  quantity: number;
  region: string | undefined;
} {
  const quantity = Number.parseInt(values.quantity, 10);
  return {
    term: values.term.trim(),
    brand: values.brand.trim() === '' ? undefined : values.brand.trim(),
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    region: values.region.trim() === '' ? undefined : values.region.trim(),
  };
}

export function ResearchForm({
  client,
  onStarted,
  defaultRegion,
  defaultTerm,
  defaultQuantity,
  messages,
}: ResearchFormProps): JSX.Element {
  const t = resolveMessages(messages);
  const [values, setValues] = useState<FormValues>({
    term: defaultTerm ?? '',
    brand: '',
    quantity: defaultQuantity !== undefined && defaultQuantity > 0 ? String(defaultQuantity) : '1',
    region: defaultRegion ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const query = toQuery(values);
    if (query.term.length < 2) {
      setError(t.formTermRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const started = await client.startResearch(query);
      onStarted(started.requestId);
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : t.formStartFailed);
    }
  };

  return (
    <BoxForm gap={2} onSend={() => void submit()} dataTestId="research-form">
      <Text variant="heading" {...drawnAs('h2')} size="md">
        {t.formTitle}
      </Text>
      <FormFields
        values={values}
        onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
        t={t}
      />
      {error && <Alert variant="danger" title={error} dataTestId="research-form-error" />}
      <Stack direction="row">
        <Button type="submit" disabled={busy} dataTestId="research-submit">
          {busy ? t.formSubmitBusy : t.formSubmit}
        </Button>
      </Stack>
    </BoxForm>
  );
}
