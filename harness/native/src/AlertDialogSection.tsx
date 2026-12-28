import { AlertDialog } from '@12-apps/ui/data-display/AlertDialog';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const RULES = Array.from({ length: 30 }, (_, index) => `${index + 1}. Os itens já pagos continuam no caixa.`);

type Question = 'remove' | 'pin' | 'long' | 'send' | 'item' | 'sale' | 'table';

interface WaitingQuestionsProps {
  open: Question | null;
  note: (answer: string) => void;
  close: () => void;
  sending: boolean;
  send: () => void;
}

/** One whose title and buttons take most of a small phone, and one that stays open while it is sent. */
function SmallPhoneQuestions({ open, note, close, sending, send }: WaitingQuestionsProps): React.JSX.Element {
  return (
    <>
      <AlertDialog
        open={open === 'long'}
        title="Tem certeza de que quer cancelar a comanda inteira da mesa 12 agora, com todos os itens que já foram para a cozinha e as bebidas do bar?"
        description={RULES.join('\n')}
        confirmText="Sim, cancelar a comanda inteira"
        cancelText="Não, voltar para o atendimento da mesa"
        closeLabel="Fechar"
        onConfirm={() => note('cancelar')}
        onCancel={() => note('voltar')}
        onClose={close}
        data-testid="alert-long"
      />
      <AlertDialog
        open={open === 'send'}
        variant="destructive"
        title="Remover a comanda 12?"
        description="Os itens dela saem da mesa."
        confirmText="Remover"
        cancelText="Manter"
        closeLabel="Fechar"
        loading={sending}
        onConfirm={send}
        onClose={close}
        data-testid="alert-send"
      />
    </>
  );
}

const BARE = {
  item: { title: 'Remover o item?', confirmText: 'Remover', cancelText: 'Manter' },
  sale: { title: 'Cancelar a venda?', confirmText: 'Cancelar a venda', cancelText: 'Voltar para o caixa' },
  table: { title: 'Remover a mesa?', confirmText: 'Remover a mesa', cancelText: 'Manter' },
} as const;

/** Three with no words but their title: nothing but the buttons says how wide the paper is. */
function BareQuestions({ open, close, sending, send }: Omit<WaitingQuestionsProps, 'note'>): React.JSX.Element {
  return (
    <>
      {(['item', 'sale', 'table'] as const).map((question) => (
        <AlertDialog
          key={question}
          open={open === question}
          variant="destructive"
          {...BARE[question]}
          closeLabel="Fechar"
          loading={sending}
          onConfirm={send}
          onClose={close}
          data-testid={`alert-${question}`}
        />
      ))}
    </>
  );
}

/**
 * What a table screen asks: a removal, whose answers are written down in the
 * order they come; a cancellation that waits for a PIN under a text longer than
 * a phone; one whose title and buttons take most of a small phone; a removal
 * that stays open while it is sent; and three as wide as their buttons.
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
      <Button onClick={() => ask('long')} testID="alert-open-long">
        Cancelar tudo
      </Button>
      <Button onClick={() => ask('send')} testID="alert-open-send">
        Remover e esperar
      </Button>
      <Button onClick={() => ask('item')} testID="alert-open-item">
        Remover item
      </Button>
      <Button onClick={() => ask('sale')} testID="alert-open-sale">
        Cancelar e esperar
      </Button>
      <Button onClick={() => ask('table')} testID="alert-open-table">
        Remover mesa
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
      <SmallPhoneQuestions open={open} note={note} close={close} sending={sending} send={() => setSending(true)} />
      <BareQuestions open={open} close={close} sending={sending} send={() => setSending(true)} />
    </Section>
  );
}
