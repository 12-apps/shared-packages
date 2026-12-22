import { AlertDialog } from '@12-apps/ui/data-display/AlertDialog';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const RULES = Array.from({ length: 30 }, (_, index) => `${index + 1}. Os itens já pagos continuam no caixa.`);

type Question = 'remove' | 'pin';

/**
 * Two questions a table screen asks: a removal, whose answers are written down
 * in the order they come, and a cancellation that waits for a PIN under a text
 * longer than a phone.
 */
export function AlertDialogSection(): React.JSX.Element {
  const [open, setOpen] = React.useState<Question | null>(null);
  const [answers, setAnswers] = React.useState<string[]>([]);
  const [pin, setPin] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const note = (answer: string): void => setAnswers((now) => [...now, answer]);
  const close = (): void => {
    note('fechar');
    setSending(false);
    setOpen(null);
  };
  const ask = (question: Question): void => {
    setAnswers([]);
    setPin('');
    setOpen(question);
  };
  return (
    <Section title="AlertDialog" testID="section-alert-dialog">
      <Button onClick={() => ask('remove')} testID="alert-open">
        Remover comanda
      </Button>
      <Button onClick={() => ask('pin')} testID="alert-open-pin">
        Cancelar venda
      </Button>
      <Text testID="alert-answers">{`Respostas: ${answers.join(', ')}`}</Text>
      <AlertDialog
        open={open === 'remove'}
        variant="destructive"
        title="Remover a comanda 12?"
        description="Os itens dela saem da mesa."
        confirmText="Remover"
        cancelText="Manter"
        closeLabel="Fechar"
        onConfirm={() => {
          note('remover');
          setOpen(null);
        }}
        onCancel={() => note('manter')}
        onClose={close}
        data-testid="alert"
      />
      <AlertDialog
        open={open === 'pin'}
        title="Cancelar a venda?"
        description={RULES.join('\n')}
        confirmText="Cancelar a venda inteira"
        cancelText="Voltar para o caixa"
        closeLabel="Fechar"
        confirmDisabled={pin.length < 4}
        loading={sending}
        onConfirm={() => {
          note('cancelar');
          setSending(true);
        }}
        onCancel={() => note('voltar')}
        onClose={close}
        data-testid="alert-pin"
      >
        <Input label="PIN do gerente" value={pin} onChangeText={setPin} testID="alert-pin-field" />
      </AlertDialog>
    </Section>
  );
}
