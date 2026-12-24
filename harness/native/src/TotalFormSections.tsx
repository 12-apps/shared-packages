import { Button } from '@12-apps/ui/form/Button';
import {
  Fields,
  FormContainer,
  FormErrorSnackbar,
  SelectField,
  SubmitButton,
  TextField,
  useFormContext,
  useFormHold,
  type FormSubmitHelpers,
} from '@12-apps/ui/form/total-form';
import { PT_BR_CATEGORY_SELECT_COPY, PT_BR_CEP_FIELD_COPY } from '@12-apps/ui/pt-BR';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const wanted = (value: unknown): string | undefined => (value ? undefined : 'Preencha este campo');
const UNITS = [{ value: 'un', label: 'Unidade' }, { value: 'kg', label: 'Quilo' }];
const SHELVES = [{ value: 'shelf', label: 'Prateleira' }, { value: 'fridge', label: 'Geladeira' }];
const CATEGORIES = [{ id: 'drinks', name: 'Bebidas' }, { id: 'coffee', name: 'Cafés', parentId: 'drinks' }];
const PRODUCT = { name: '', unit: '', category: '', shelf: '', cep: '', note: '' };
const PRODUCT_RULES = { name: [wanted], unit: [wanted], category: [wanted], shelf: [wanted], cep: [wanted], note: [wanted] };

/** The photo beside the form: while it is being sent, every field and the submit wait for it. */
function Photo(): React.JSX.Element {
  const [sending, setSending] = React.useState(false);
  useFormHold('photo', sending);
  return (
    <Stack direction="row" gap={2} wrap>
      <Button variant="outline" onPress={() => setSending(!sending)} testID="total-photo">
        {sending ? 'Concluir envio da foto' : 'Enviar foto'}
      </Button>
      <SubmitButton progress={sending ? { fraction: 0.62, label: 'Enviando foto · ~5 s' } : undefined}>Publicar</SubmitButton>
    </Stack>
  );
}

/** The host's half: an answer that comes when a button below says so. */
function useAnswer(): { sent: number; send: (helpers: FormSubmitHelpers) => Promise<void>; accept: () => void; refuse: () => void } {
  const [sent, setSent] = React.useState(0);
  const answer = React.useRef<((refused: boolean) => void) | null>(null);
  const send = async ({ setFieldErrors }: FormSubmitHelpers): Promise<void> => {
    setSent((times) => times + 1);
    const refused = await new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
    if (refused) setFieldErrors({ name: 'Já existe um produto com este nome' });
  };
  return { sent, send, accept: () => answer.current?.(false), refuse: () => answer.current?.(true) };
}

/** Every field in one form, taller than a phone, with its submit at the end. */
function ProductForm(): React.JSX.Element {
  const { sent, send, accept, refuse } = useAnswer();
  return (
    <Section title="Cadastro do produto" testID="total-product">
      <FormContainer initialValues={PRODUCT} schema={PRODUCT_RULES} onSubmit={(_values, helpers) => send(helpers)}>
        <TextField name="name" label="Nome do produto" placeholder="Café coado" />
        <SelectField name="unit" label="Unidade de medida" placeholder="Escolha" options={UNITS} />
        <Fields.CategoryField name="category" label="Categoria" placeholder="Escolha" copy={PT_BR_CATEGORY_SELECT_COPY} options={CATEGORIES} />
        <Fields.ToggleField name="shelf" label="Onde fica" options={SHELVES} />
        <Fields.CepField name="cep" label="CEP do fornecedor" copy={PT_BR_CEP_FIELD_COPY} />
        <TextField name="note" label="Observação" />
        <FormErrorSnackbar message="Confira os campos marcados" />
        <Photo />
      </FormContainer>
      <Text testID="total-sent">{`Envios: ${sent}`}</Text>
      <Stack direction="row" gap={2} wrap>
        <Button variant="outline" onPress={accept} testID="total-accept">Aceitar</Button>
        <Button variant="outline" onPress={refuse} testID="total-refuse">Recusar</Button>
      </Stack>
    </Section>
  );
}

const LONG_WORD = 'Pneumoultramicroscopicossilicovulcanoconiótico';
const LONG_LABEL = 'Descrição completa do produto como ela aparece para quem compra pelo celular';
const LONG_ERROR = `Escreva uma descrição com pelo menos vinte letras, sem repetir o nome: ${LONG_WORD}`;
const tooShort = (value: unknown): string | undefined => (String(value ?? '').length < 20 ? LONG_ERROR : undefined);

/** Labels, errors and a button longer than their lines, one of them a word with no place to break. */
function LongWords(): React.JSX.Element {
  return (
    <Section title="Textos longos" testID="total-long">
      <FormContainer initialValues={{ long: '', word: '' }} schema={{ long: [tooShort], word: [tooShort] }} onSubmit={() => undefined}>
        <TextField name="long" label={LONG_LABEL} />
        <SelectField name="word" label={LONG_WORD} placeholder={LONG_LABEL} options={[{ value: 'a', label: LONG_LABEL }]} />
        <FormErrorSnackbar message={LONG_ERROR} />
        <SubmitButton dataTestId="total-long-submit">Salvar a descrição e voltar para a lista de produtos</SubmitButton>
      </FormContainer>
    </Section>
  );
}

/** One form in two steps: a step that is left keeps what was typed in it. */
function Steps(): React.JSX.Element {
  const [step, setStep] = React.useState(1);
  const { values } = useFormContext();
  const [last, setLast] = React.useState(false);
  return (
    <>
      <Text testID="total-step">{`Passo ${step} de 2`}</Text>
      {step === 1 ? (
        <TextField name="city" label="Cidade" />
      ) : (
        <>
          <TextField name="street" label="Rua" />
          {last ? <TextField name="number" label="Número" /> : null}
        </>
      )}
      <Stack direction="row" gap={2} wrap>
        <Button variant="outline" onPress={() => setStep(3 - step)} testID="total-turn">{step === 1 ? 'Continuar' : 'Voltar'}</Button>
        {step === 2 ? <Button variant="outline" onPress={() => setLast(!last)} testID="total-number">Com número</Button> : null}
        <SubmitButton disabled={!values.city}>Salvar endereço</SubmitButton>
      </Stack>
    </>
  );
}

function StepForm(): React.JSX.Element {
  const [saved, setSaved] = React.useState('-');
  return (
    <Section title="Endereço em passos" testID="total-steps">
      <FormContainer initialValues={{ city: '', street: '', number: '' }} onSubmit={(values) => setSaved(Object.values(values).join(', '))}>
        <Steps />
      </FormContainer>
      <Text testID="total-saved">{`Salvo: ${saved}`}</Text>
    </Section>
  );
}

/** One form a page, `&form=long` or `&form=steps`, and the product's when none is named. */
export function TotalFormSections({ form }: { form: string | null }): React.JSX.Element {
  if (form === 'long') return <LongWords />;
  return form === 'steps' ? <StepForm /> : <ProductForm />;
}
