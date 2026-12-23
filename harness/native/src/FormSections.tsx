import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { Form, FormControl, FormField, FormLabel, FormMessage } from '@12-apps/ui/form/Form';
import { FormHoldProvider } from '@12-apps/ui/form/FormHold';
import { Input } from '@12-apps/ui/form/Input';
import { Label } from '@12-apps/ui/form/Label';
import { MenuSelect } from '@12-apps/ui/form/MenuSelect';
import { Select } from '@12-apps/ui/form/Select';
import { Slider } from '@12-apps/ui/form/Slider';
import { Switch } from '@12-apps/ui/form/Switch';
import { Textarea } from '@12-apps/ui/form/Textarea';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Card } from '@12-apps/ui/layout/Card';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const INPUT_VARIANTS = ['outlined', 'filled', 'glass', 'underline', 'gradient'] as const;
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const SWITCH_VARIANTS = ['default', 'ios', 'android', 'label', 'material'] as const;
const CHECKBOX_VARIANTS = ['default', 'rounded', 'toggle'] as const;

const UF_OPTIONS = [
  { value: 'sp', label: 'São Paulo' },
  { value: 'rj', label: 'Rio de Janeiro' },
  { value: 'mg', label: 'Minas Gerais', disabled: true },
];

const LONG_WORDS = {
  words: 'Nome completo do responsável pelo recebimento da encomenda no endereço de entrega',
  email: 'financeiro.contasapagar@restaurantesaborcaseiro.com.br',
};

/** Words beside a field that never gives way: the label is as narrow as it can be. */
const HELD_WORDS = [
  { id: 'wide', children: 'Acompanhamento do pedido' },
  { id: 'bold', children: 'Pagamento comum', weight: 'bold' },
  { id: 'loading', children: 'Rua e número', loading: true },
  { id: 'capitals', children: 'Nome do estabelecimento', transform: 'uppercase', required: true },
] as const;

/** Words no parent can read from its children. */
const Amount = (): React.JSX.Element => <Text>{'R$\u00a01.234,56'}</Text>;

/** Words with a sign, an element or an inset of their own: each beside a box `beside` wide, and beside one with no room left. */
const PIECES = [
  { id: 'price', beside: 150, children: 'Taxa de R$\u00a01.234,56' },
  { id: 'code', beside: 125, children: 'CNPJ 12.345.678/0001-90' },
  { id: 'hyphen', beside: 150, children: 'Auto-atendimento da loja' },
  { id: 'dash', beside: 150, children: 'Segunda\u2013sexta e sábado\u2013domingo' },
  { id: 'japanese', beside: 150, children: 'お届け先の住所と電話番号を入力' },
  { id: 'slash', beside: 150, children: 'Entrada/Saída do caixa' },
  { id: 'amount', beside: 150, children: 'Saldo atual (-1.234,56)' },
  { id: 'nested', beside: 150, children: <Text>Endereço do resta<Text weight="bold">urante</Text></Text> },
  { id: 'unread', beside: 100, children: <Text>Total de <Amount /></Text> },
  { id: 'margin', beside: 130, children: <><Text style={{ marginLeft: 24 }}>Nome do responsável</Text></> },
  { id: 'text', beside: 140, children: <>Total do pedido R$<Text>89,90</Text></> },
  { id: 'element', beside: 120, children: <><Chip label="Novo" />do local</> },
  { id: 'start', beside: 140, children: 'Nome do responsável', style: { paddingStart: 24 } },
  { id: 'gap', beside: 140, children: 'Nome do local', required: true, style: { columnGap: 20 } },
] as const;

/** A label whose insets change after its first layout, and the same label drawn with them from the start. */
function LiveInsets(): React.JSX.Element {
  const [wide, setWide] = React.useState(false);
  const style = { paddingLeft: wide ? 40 : 8 };
  return (
    <>
      <Button dataTestId="label-live-press" onClick={() => setWide((last) => !last)}>Recuar</Button>
      {['live', `fresh-${wide}`].map((id) => (
        <Stack key={id} direction="row" style={{ overflow: 'hidden' }}>
          <Label dataTestId={`label-${id}`} style={style}>Nome completo do responsável</Label>
          <Box style={{ width: 400, height: 24, flexShrink: 0 }} />
        </Stack>
      ))}
    </>
  );
}

/** Long labels beside a control, and a short one beside a field. */
function LabelRows(): React.JSX.Element {
  return (
    <>
      {Object.entries(LONG_WORDS).map(([id, text]) => (
        <Stack key={id} direction="row" gap={1} align="center" dataTestId={`label-${id}-row`}>
          <Label variant="outlined" required dataTestId={`label-${id}`}>
            {text}
          </Label>
          <Box dataTestId={`label-${id}-control`}>
            <Checkbox />
          </Box>
        </Stack>
      ))}
      <Stack direction="row" gap={1} align="center" dataTestId="label-shop-row">
        <Label required dataTestId="label-shop">ESTABELECIMENTO COMERCIAL</Label>
        <Button dataTestId="label-shop-control">Editar</Button>
      </Stack>
      {HELD_WORDS.map(({ id, ...held }) => (
        <Stack key={id} direction="row" style={{ overflow: 'hidden' }}>
          <Label dataTestId={`label-held-${id}`} {...held} />
          <Box style={{ width: 400, height: 24, flexShrink: 0 }} />
        </Stack>
      ))}
      {PIECES.map(({ id, beside, ...pieces }) => (
        <React.Fragment key={id}>
          <Stack direction="row" gap={1} dataTestId={`label-piece-${id}-row`}>
            <Label dataTestId={`label-piece-${id}`} {...pieces} />
            <Box dataTestId={`label-piece-${id}-control`} style={{ width: beside, height: 24, flexShrink: 0 }} />
          </Stack>
          <Stack direction="row" style={{ overflow: 'hidden' }}>
            <Label dataTestId={`label-tight-${id}`} {...pieces} />
            <Box style={{ width: 400, height: 24, flexShrink: 0 }} />
          </Stack>
        </React.Fragment>
      ))}
      <LiveInsets />
      <Stack direction="row" gap={1} dataTestId="label-given-row">
        <Label variant="outlined" style={{ width: 100 }} dataTestId="label-given">Nome do responsável</Label>
        <Box dataTestId="label-given-control" style={{ width: 150, height: 24, flexShrink: 0 }} />
      </Stack>
      <Stack align="start">
        <Label dataTestId="label-alone">Rua</Label>
      </Stack>
      <Stack direction="row" gap={1} dataTestId="label-short-row">
        <Label dataTestId="label-short">Rua</Label>
        <FormControl dataTestId="label-short-field">
          <Input fullWidth aria-label="Rua" />
        </FormControl>
      </Stack>
    </>
  );
}

export function InputSection(): React.JSX.Element {
  const [value, setValue] = React.useState('');
  return (
    <Section title="Input" testID="section-input">
      <Input
        label="Nome"
        placeholder="Como quer ser chamado?"
        value={value}
        onChangeText={setValue}
        testID="input-basic"
      />
      <Text testID="input-basic-value">{`Valor: ${value}`}</Text>
      {INPUT_VARIANTS.map((variant) => (
        <Input key={variant} variant={variant} label={variant} testID={`input-variant-${variant}`} />
      ))}
      {SIZES.map((size) => (
        <Input key={size} size={size} label={`Tamanho ${size}`} testID={`input-size-${size}`} />
      ))}
      <Input label="Com erro" error helperText="Campo obrigatório" testID="input-error" />
      <Input label="Desabilitado" disabled testID="input-disabled" />
      <Input
        label="Com adornos"
        startAdornment={<Icon name="Search" size="sm" color="neutral" />}
        endAdornment={<Icon name="Close" size="sm" color="neutral" />}
        testID="input-adorned"
      />
    </Section>
  );
}

export function TextareaSection(): React.JSX.Element {
  const [note, setNote] = React.useState('');
  return (
    <Section title="Textarea" testID="section-textarea">
      <Textarea
        label="Observações"
        placeholder="Algo que a cozinha precisa saber?"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        testID="textarea-basic"
      />
      <Text testID="textarea-basic-value">{`Observação: ${note}`}</Text>
      <Textarea label="Com limite" variant="autosize" minRows={2} maxRows={3} testID="textarea-autosize" />
      {SIZES.map((size) => (
        <Textarea key={size} size={size} label={`Tamanho ${size}`} testID={`textarea-size-${size}`} />
      ))}
      <Textarea label="Com erro" error helperText="Escreva o motivo" testID="textarea-error" />
      <Textarea label="Desabilitado" disabled testID="textarea-disabled" />
    </Section>
  );
}

export function SelectSection(): React.JSX.Element {
  const [uf, setUf] = React.useState<string | number>('');
  return (
    <Section title="Select" testID="section-select">
      <Select
        label="Estado"
        placeholder="Escolha um estado"
        options={UF_OPTIONS}
        value={uf}
        onChange={(event) => setUf(event.target.value)}
        testID="select-uf"
      />
      <Text testID="select-uf-value">{`Escolhido: ${String(uf)}`}</Text>
      <MenuSelect aria-label="Estado da entrega" options={UF_OPTIONS} testID="menu-select-uf" />
      <Select label="Com erro" options={UF_OPTIONS} error helperText="Escolha um estado" testID="select-error" />
      <Select label="Desabilitado" options={UF_OPTIONS} disabled testID="select-disabled" />
    </Section>
  );
}

export function ToggleSection({ onCount }: { onCount: () => void }): React.JSX.Element {
  const [on, setOn] = React.useState(false);
  const [agreed, setAgreed] = React.useState(false);
  return (
    <Section title="Switch and Checkbox" testID="section-toggles">
      <Switch
        checked={on}
        onChange={(_event, checked) => {
          setOn(checked);
          onCount();
        }}
        label="Receber notificações"
        testID="switch-basic"
      />
      <Text testID="switch-basic-value">{`Ligado: ${on ? 'sim' : 'não'}`}</Text>
      {SWITCH_VARIANTS.map((variant) => (
        <Switch key={variant} variant={variant} label={variant} testID={`switch-variant-${variant}`} />
      ))}
      {SIZES.map((size) => (
        <Switch key={size} size={size} label={`Tamanho ${size}`} testID={`switch-size-${size}`} />
      ))}
      <Switch label="Desabilitado" disabled testID="switch-disabled" />
      <Checkbox
        checked={agreed}
        onChange={(_event, checked) => setAgreed(checked)}
        label="Aceito os termos"
        testID="checkbox-basic"
      />
      <Text testID="checkbox-basic-value">{`Aceito: ${agreed ? 'sim' : 'não'}`}</Text>
      {CHECKBOX_VARIANTS.map((variant) => (
        <Checkbox key={variant} variant={variant} label={variant} testID={`checkbox-variant-${variant}`} />
      ))}
      <Checkbox label="Indeterminado" indeterminate testID="checkbox-indeterminate" />
      <Checkbox label="Com erro" error helperText="Obrigatório" testID="checkbox-error" />
      <Checkbox label="Desabilitado" disabled testID="checkbox-disabled" />
    </Section>
  );
}

const readRange = (value: number | number[]): number[] => (Array.isArray(value) ? value : [value]);

export function SliderSection(): React.JSX.Element {
  const [discount, setDiscount] = React.useState<number | number[]>(50);
  const [prices, setPrices] = React.useState<number[]>([20, 80]);
  return (
    <Section title="Slider" testID="section-slider">
      <Slider
        label="Desconto"
        unit="%"
        showValue
        value={discount}
        onChange={(_event, value) => setDiscount(value)}
        dataTestId="slider-basic"
      />
      <Slider
        label="Faixa de preço"
        value={prices}
        onChange={(_event, value) => setPrices(readRange(value))}
        getAriaLabel={(index) => (index === 0 ? 'Preço mínimo' : 'Preço máximo')}
        dataTestId="slider-range"
      />
      <Text testID="slider-range-text">{`Faixa: ${prices.join(' a ')}`}</Text>
      {SIZES.map((size) => (
        <Slider key={size} size={size} label={`Tamanho ${size}`} defaultValue={40} dataTestId={`slider-size-${size}`} />
      ))}
      <Slider label="Desabilitado" disabled showValue value={30} dataTestId="slider-disabled" />
    </Section>
  );
}

const inlineField = (id: string, label: string): React.JSX.Element => (
  <FormField name={id} label={label} dataTestId={id}>
    <Input id={id} fullWidth />
  </FormField>
);

/** Rows of two fields inside an inline form: bare, in even boxes, and in a row that may wrap. */
function InlineRows(): React.JSX.Element {
  return (
    <Form variant="inline" dataTestId="form-rows">
      <Stack direction="row" gap={2} dataTestId="form-row-bare">
        {inlineField('form-bare-one', 'Nome')}
        {inlineField('form-bare-two', 'Sobrenome')}
      </Stack>
      <Stack direction="row" gap={2} dataTestId="form-row-even">
        <Box flex={1}>{inlineField('form-even-one', 'Rua')}</Box>
        <Box flex={1}>{inlineField('form-even-two', 'Bairro')}</Box>
      </Stack>
      <Stack direction="row" gap={2} wrap dataTestId="form-row-wrap">
        <Box width={100}>{inlineField('form-wrap-one', 'Andar')}</Box>
        <Box width={100}>{inlineField('form-wrap-two', 'Mesa')}</Box>
      </Stack>
    </Form>
  );
}

/** A box with a `basis` in an inline form, inside a parent of a set height. */
function InlineBasis({ id, scroll }: { id: string; scroll?: boolean }): React.JSX.Element {
  return (
    <Box height={300} scroll={scroll}>
      <Form variant="inline" dataTestId={`form-${id}`}>
        <Box basis={200} dataTestId={`form-${id}-basis`}>
          <Input fullWidth aria-label="Buscar" />
        </Box>
        <Box flex={1} dataTestId={`form-${id}-flex`}>
          <Input fullWidth aria-label="Mesa" />
        </Box>
      </Form>
    </Box>
  );
}

const Shift = React.createContext('');
const Titled = ({ children }: React.PropsWithChildren): React.JSX.Element => (
  <FormField name="form-held-component" label="Lote" dataTestId="form-held-component">
    {children}
  </FormField>
);
const Drawn = (): React.JSX.Element => <Box flex={1}>{inlineField('form-held-drawn', 'Quadra')}</Box>;

/** Fields an inline form holds through something else, and a box its `style` places over them. */
function InlineHeld(): React.JSX.Element {
  return (
    <Form variant="inline" dataTestId="form-held">
      <Titled>
        <Input id="form-held-component" fullWidth />
      </Titled>
      <Shift.Provider value="dia">{inlineField('form-held-provider', 'Bloco')}</Shift.Provider>
      <React.Suspense fallback={null}>{inlineField('form-held-suspense', 'Torre')}</React.Suspense>
      <Card>{inlineField('form-held-card', 'Sala')}</Card>
      <Drawn />
      <Button icon={<Icon name="Search" size="sm" />} aria-label="Buscar" dataTestId="form-held-search" />
      <Button icon={<Icon name="Search" size="sm" />} aria-label="Limpar" dataTestId="form-held-clear" />
      <Box dataTestId="form-held-over" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, pointerEvents: 'none' }} />
    </Form>
  );
}

/** The label and the field come from two entries of the tarball: they meet only if both share one registry. */
export function FormSection(): React.JSX.Element {
  return (
    <Section title="Form" testID="section-form">
      <Form dataTestId="form" maxWidth="sm">
        <FormField name="form-name" label="Nome" required error="Informe o nome" dataTestId="form-name-field">
          <Input id="form-name" fullWidth error testID="form-name-input" />
        </FormField>
        <FormControl>
          <FormLabel htmlFor="form-cep" dataTestId="form-cep-label">
            CEP
          </FormLabel>
          <Input id="form-cep" fullWidth aria-describedby="form-cep-status" testID="form-cep-input" />
          <FormMessage id="form-cep-status" dataTestId="form-cep-message">
            São oito números
          </FormMessage>
        </FormControl>
        <FormHoldProvider>
          <FormControl>
            <Label htmlFor="form-table" required dataTestId="form-table-label">
              Mesa
            </Label>
            <Input id="form-table" fullWidth testID="form-table-input" />
          </FormControl>
        </FormHoldProvider>
      </Form>
      <Stack direction="row" gap={2} dataTestId="form-pair">
        <FormField name="form-first" label="Nome" dataTestId="form-first-field">
          <Input id="form-first" fullWidth />
        </FormField>
        <FormField name="form-last" label="Sobrenome" required dataTestId="form-last-field">
          <Input id="form-last" fullWidth />
        </FormField>
      </Stack>
      <Stack direction="row" gap={2} dataTestId="form-control-pair">
        <FormControl dataTestId="form-control-one">
          <Input fullWidth aria-label="Um" />
        </FormControl>
        <FormControl dataTestId="form-control-two">
          <Input fullWidth aria-label="Dois" />
        </FormControl>
      </Stack>
      <Box height={90} overflow="hidden">
        <FormField name="form-short-one" label="Rua" dataTestId="form-short-one">
          <Input id="form-short-one" fullWidth />
        </FormField>
        <FormControl dataTestId="form-short-two">
          <Input fullWidth aria-label="Bairro" />
        </FormControl>
      </Box>
      <Form variant="inline" dataTestId="form-inline">
        <Box flex={1} dataTestId="form-inline-share">
          <Input fullWidth aria-label="Buscar" />
        </Box>
        <Select fullWidth label="Tipo" options={UF_OPTIONS} dataTestId="form-inline-select" />
      </Form>
      <LabelRows />
      <InlineRows />
      <InlineHeld />
      <InlineBasis id="fixed" />
      <InlineBasis id="scroller" scroll />
    </Section>
  );
}
