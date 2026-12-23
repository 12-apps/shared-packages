import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { FormControl } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input';
import { Label } from '@12-apps/ui/form/Label';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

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

/** Three fields side by side, each with a label of one word: on a phone a field is narrower than some of them. */
const FIELD_ROWS = [
  ['Complemento', 'Número', 'Bairro'],
  ['Vencimento', 'CVV', 'Parcelas'],
];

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
export function LabelRows(): React.JSX.Element {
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
      {FIELD_ROWS.map((names) => (
        <Stack key={names[0]} direction="row" gap={1}>
          {names.map((name) => (
            <FormControl key={name}>
              <Label htmlFor={`field-${name}`} dataTestId={`label-field-${name}`}>{name}</Label>
              <Input id={`field-${name}`} />
            </FormControl>
          ))}
        </Stack>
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
