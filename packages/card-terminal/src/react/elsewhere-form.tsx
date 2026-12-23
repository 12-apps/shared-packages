'use client';

import { Input } from '@12-apps/ui/form/Input';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type JSX } from 'react';

import { ActionButton, ChoiceRow, TAP_HEIGHT } from './choice-actions';
import type { ElsewhereCopy } from './copy';
import { ELSEWHERE_REFERENCE_MAX } from './flow-moves';
import type { Elsewhere } from './flow-types';
import { Notice } from './notice';
import type { TerminalMethod } from './port';

/**
 * State 6 (approved frame 6-B): while the terminal cannot be used, the leg is
 * recorded as a MANUAL leg — charged on another machine, or a Pix checked by
 * hand — and the form says it is manual. The card method is preselected from
 * the leg and the reference is optional. Not a dangerous act: the frame asks
 * no PIN. In a store that issues a fiscal note for a manual Pix, a line says so.
 *
 * The host shows it only from a leg's `other-machine` / `manual-pix` exit,
 * which the flow offers only while the terminal cannot be used.
 */
export interface ElsewhereFormProps {
  readonly via: Elsewhere['via'];
  /** The leg's amount, formatted by the host. */
  readonly money: string;
  /** The leg's method, preselected. */
  readonly preselected: string | null;
  /** The card methods' names, as the host's catalogue words them. */
  readonly methodName: (method: 'CREDIT' | 'DEBIT') => string;
  /** The store issues a fiscal note when a manual Pix is recorded. */
  readonly issuesFiscalNote?: boolean;
  readonly copy: ElsewhereCopy;
  readonly onConfirm: (elsewhere: Elsewhere, method?: TerminalMethod) => void;
  readonly onBack: () => void;
  readonly dataTestId?: string;
}

const CARD_METHODS = ['CREDIT', 'DEBIT'] as const;
type CardMethod = (typeof CARD_METHODS)[number];

const cardMethodOf = (method: string | null): CardMethod => (method === 'DEBIT' ? 'DEBIT' : 'CREDIT');

/**
 * A card method's option: the label as the host wrote it, at the touch size of
 * the charge's buttons. The ink is the body text's on both options, so it
 * holds AA on the tint too; the chosen one is marked by a primary border, the
 * bold weight and `pressed`, never by colour alone.
 */
function MethodOption({ label, chosen, onChoose, dataTestId }: { label: string; chosen: boolean; onChoose: () => void; dataTestId: string }): JSX.Element {
  return (
    <RowButton
      aria-label={label}
      pressed={chosen}
      onClick={onChoose}
      direction="row"
      align="center"
      justify="center"
      minHeight={TAP_HEIGHT}
      px={1.5}
      radius="md"
      bordered
      borderWidth={2}
      borderColor={chosen ? 'primary' : 'divider'}
      tint={chosen ? { color: 'primary', alpha: 0.08 } : undefined}
      dataTestId={dataTestId}
    >
      <Text size="sm" weight={chosen ? 'bold' : 'medium'}>
        {label}
      </Text>
    </RowButton>
  );
}

export function ElsewhereForm(props: ElsewhereFormProps): JSX.Element {
  const { via, money, preselected, methodName, issuesFiscalNote = false, copy, onConfirm, onBack, dataTestId = 'terminal-elsewhere' } = props;
  const [method, setMethod] = useState<CardMethod>(cardMethodOf(preselected));
  const [reference, setReference] = useState('');
  const machine = via === 'OTHER_MACHINE';
  const confirm = (): void => {
    const typed = reference.trim();
    const elsewhere: Elsewhere = typed === '' ? { via } : { via, reference: typed };
    if (machine) onConfirm(elsewhere, method);
    else onConfirm(elsewhere);
  };
  return (
    <Box direction="column" gap={1.5} dataTestId={dataTestId} data-via={via}>
      <Text weight="bold">{machine ? copy.otherMachineTitle : copy.manualPixTitle}</Text>
      <Text size="sm" color="secondary" dataTestId={`${dataTestId}-manual-note`}>
        {copy.manualNote}
      </Text>
      {machine ? (
        <ChoiceRow label={copy.methodLabel} dataTestId={`${dataTestId}-method`}>
          {CARD_METHODS.map((option) => (
            <MethodOption
              key={option}
              label={methodName(option)}
              chosen={method === option}
              onChoose={() => setMethod(option)}
              dataTestId={`${dataTestId}-method-${option}`}
            />
          ))}
        </ChoiceRow>
      ) : null}
      {machine ? (
        <Input
          label={copy.referenceLabel}
          helperText={copy.referenceHint}
          value={reference}
          onChange={(event) => setReference(event.target.value.slice(0, ELSEWHERE_REFERENCE_MAX))}
          maxLength={ELSEWHERE_REFERENCE_MAX}
          dataTestId={`${dataTestId}-reference`}
          size="sm"
          fullWidth
        />
      ) : null}
      {!machine && issuesFiscalNote ? (
        <Notice variant="info" dataTestId={`${dataTestId}-fiscal-note`}>
          {copy.fiscalNoteLine}
        </Notice>
      ) : null}
      <ChoiceRow dataTestId={`${dataTestId}-actions`}>
        <ActionButton rank="primary" onClick={confirm} dataTestId={`${dataTestId}-confirm`}>
          {copy.confirm(money)}
        </ActionButton>
        <ActionButton rank="secondary" onClick={onBack} dataTestId={`${dataTestId}-back`}>
          {copy.back}
        </ActionButton>
      </ChoiceRow>
    </Box>
  );
}
