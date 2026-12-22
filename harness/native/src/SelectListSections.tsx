import { UsableModal } from '@12-apps/ui/feedback/UsableModal';
import { Button } from '@12-apps/ui/form/Button';
import { Select } from '@12-apps/ui/form/Select';
import { Card } from '@12-apps/ui/layout/Card';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { ScrollView, View } from 'react-native';

const GREEK = [
  { value: 'alfa', label: 'Alfa' },
  { value: 'beta', label: 'Beta' },
  { value: 'gama', label: 'Gama', disabled: true },
  { value: 'delta', label: 'Entrega no endereço com hora marcada, somente aos sábados e domingos' },
];

const MANY = Array.from({ length: 40 }, (_, index) => ({ value: `n${index + 1}`, label: `Opção ${index + 1}` }));

/** A `Select` that says what was picked, so a spec reads the pick and not only the closing. */
function Field({ id, options = GREEK }: { id: string; options?: typeof GREEK }): React.JSX.Element {
  const [value, setValue] = React.useState<string | number>('');
  return (
    <Stack gap={0.5}>
      <Select
        label="Letra"
        placeholder="Escolha"
        options={options}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        fullWidth
        testID={id}
      />
      <Text testID={`${id}-value`}>{`Escolhido: ${String(value)}`}</Text>
    </Stack>
  );
}

function DialogCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID="list-dialog-open">
        Abrir modal
      </Button>
      <UsableModal
        open={open}
        onClose={() => setOpen(false)}
        title="Nova entrega"
        backLabel="Voltar"
        closeLabel="Fechar"
        dataTestId="list-dialog"
      >
        <Field id="in-dialog" />
      </UsableModal>
    </>
  );
}

/**
 * The places where a page used to cover or cut a `Select`'s open list: last in
 * a card with a card after it, in a parent that hides its overflow, in a
 * scrolled box, against the right-hand edge, in a dialog, and at the bottom of
 * the window.
 */
export function SelectListSections(): React.JSX.Element {
  return (
    <Stack gap={2} testID="gallery-select-list">
      <Card testID="list-card">
        <Field id="last" />
      </Card>
      <Card testID="list-card-after">
        <Button testID="list-after-button">Um botão do cartão seguinte</Button>
        <Text>O cartão seguinte, pintado depois do campo.</Text>
        <Text>Ele ocupa o lugar onde a lista abre.</Text>
      </Card>
      <View testID="list-clip" style={{ height: 96, overflow: 'hidden' }}>
        <Field id="clipped" />
      </View>
      <ScrollView testID="list-scroller" style={{ height: 120, flexGrow: 0 }}>
        <View style={{ height: 200 }} />
        <Field id="scrolled" />
        <View style={{ height: 200 }} />
      </ScrollView>
      <View style={{ alignSelf: 'flex-end', width: 140 }}>
        <Field id="edge" />
      </View>
      <DialogCase />
      <Field id="many" options={MANY} />
      <Field id="bottom" />
    </Stack>
  );
}
