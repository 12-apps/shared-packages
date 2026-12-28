import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { CreatableSelect, type CreatableSelectOption, type CreatableSelectProps } from '@12-apps/ui/form/CreatableSelect';
import { Card } from '@12-apps/ui/layout/Card';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

const OPTIONS: CreatableSelectOption[] = [
  { value: 'drinks', label: 'Bebidas' },
  { value: 'juices', label: 'Sucos', depth: 1 },
  { value: 'coffees', label: 'Cafés', depth: 1 },
  { value: 'mains', label: 'Pratos principais' },
  { value: 'sweets', label: 'Doces' },
];
const LONG: CreatableSelectOption[] = [
  { value: 'words', label: 'Pudim de leite condensado com calda de caramelo, porção para dividir entre quatro pessoas' },
  { value: 'word', label: 'Categoriacomumnomesemnenhumespaçoquenãocabeemumasólinhadatelaestreita', depth: 1 },
  { value: 'short', label: 'Doces' },
];

type CaseProps = Partial<CreatableSelectProps> & { id: string; name: string };

/** A `CreatableSelect` that says which value it was given. */
function Field({ id, name, value: start = null, ...props }: CaseProps): React.JSX.Element {
  const [value, setValue] = React.useState(start);
  return (
    <Stack gap={0.5}>
      <CreatableSelect
        options={OPTIONS}
        label={name}
        placeholder="Escolha ou crie"
        createOptionLabel={(typed) => `Criar "${typed}"`}
        noOptionsText="Nenhuma categoria"
        clearLabel={`Limpar ${name}`}
        countLabel={(count) => `${count} opções`}
        dataTestId={id}
        {...props}
        value={value}
        onChange={setValue}
      />
      <Text testID={`${id}-value`}>{`Valor: ${value ?? '-'}`}</Text>
    </Stack>
  );
}

interface Answer {
  take: () => void;
  refuse: () => void;
}

/** The host's half of a create: it answers, or refuses, when a button says so. */
function CreateCase({ id, answer }: { id: string; answer: React.RefObject<Answer | null> }): React.JSX.Element {
  const [options, setOptions] = React.useState(OPTIONS);
  const [value, setValue] = React.useState<string | null>(null);
  const [asked, setAsked] = React.useState(0);
  const [error, setError] = React.useState<string>();
  const create = (name: string): Promise<void> => {
    setAsked((count) => count + 1);
    setError(undefined);
    return new Promise((resolve, reject) => {
      answer.current = {
        take: () => {
          setOptions((all) => [...all, { value: name, label: name }]);
          setValue(name);
          resolve();
        },
        refuse: () => {
          setError('Não foi possível criar. Tente de novo.');
          reject(new Error('refused by the harness'));
        },
      };
    });
  };
  return (
    <Stack gap={1}>
      <CreatableSelect
        options={options}
        value={value}
        onChange={setValue}
        onCreate={create}
        label="Categoria nova"
        placeholder="Escolha ou crie"
        error={error}
        createOptionLabel={(typed) => `Criar "${typed}"`}
        clearLabel="Limpar categoria nova"
        countLabel={(count) => `${count} opções`}
        dataTestId={id}
      />
      <Text testID={`${id}-value`}>{`Valor: ${value ?? '-'}, pedidos: ${asked}`}</Text>
      <Stack direction="row" gap={1}>
        <Button onPress={() => answer.current?.take()} testID={`${id}-take`}>
          Aceitar
        </Button>
        <Button onPress={() => answer.current?.refuse()} testID={`${id}-refuse`}>
          Recusar
        </Button>
      </Stack>
    </Stack>
  );
}

function DialogCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(true);
  const [late, setLate] = React.useState(false);
  const answer = React.useRef<Answer | null>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID="creatable-dialog-open">
        Abrir modal
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Novo produto" dataTestId="creatable-dialog">
        <DialogContent>
          {mounted ? <CreateCase id="in-dialog" answer={answer} /> : null}
          {late ? <Text>Criada depois de o campo sair</Text> : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMounted(false)} testID="creatable-dialog-remove">
            Tirar o campo
          </Button>
          <Button
            onClick={() => {
              answer.current?.take();
              setLate(true);
            }}
            testID="creatable-dialog-take"
          >
            Aceitar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** The native `CreatableSelect`'s states and the places its list has to escape. */
export function CreatableSelectSections(): React.JSX.Element {
  const answer = React.useRef<Answer | null>(null);
  return (
    <Stack gap={2} testID="gallery-creatable-select">
      <Card testID="creatable-card">
        <CreateCase id="create" answer={answer} />
      </Card>
      <Field id="chosen" name="Com valor" value="coffees" />
      <Field id="long" name="Nomes longos" options={LONG} />
      <Field id="busy" name="Buscando" options={[]} loading loadingLabel="Buscando categorias" />
      <Field id="wrong" name="Com erro" error="Escolha uma categoria" />
      <Field id="off" name="Desligado" value="drinks" disabled />
      <DialogCase />
      <Field id="bottom" name="No fim da página" />
    </Stack>
  );
}
