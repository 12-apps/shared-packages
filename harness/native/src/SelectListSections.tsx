import { Dialog } from '@12-apps/ui/feedback/Dialog';
import { UsableModal } from '@12-apps/ui/feedback/UsableModal';
import { Button } from '@12-apps/ui/form/Button';
import { Select } from '@12-apps/ui/form/Select';
import { Card } from '@12-apps/ui/layout/Card';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

const GREEK = [
  { value: 'alfa', label: 'Alfa' },
  { value: 'beta', label: 'Beta' },
  { value: 'gama', label: 'Gama', disabled: true },
  { value: 'delta', label: 'Entrega no endereço com hora marcada, somente aos sábados e domingos' },
];

const MANY = Array.from({ length: 40 }, (_, index) => ({ value: `n${index + 1}`, label: `Opção ${index + 1}` }));

interface FieldProps {
  id: string;
  options?: typeof GREEK;
  /** The option chosen before the list is ever opened. */
  chosen?: string;
}

/** A `Select` that says what was picked, so a spec reads the pick and not only the closing. */
function Field({ id, options = GREEK, chosen = '' }: FieldProps): React.JSX.Element {
  const [value, setValue] = React.useState<string | number>(chosen);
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
        <Stack gap={1}>
          <Field id="in-dialog" />
          <Field id="usable-few" chosen="beta" />
          <Field id="usable-many" options={MANY} chosen="n30" />
        </Stack>
      </UsableModal>
    </>
  );
}

function PlainDialogCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID="plain-dialog-open">
        Abrir diálogo
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Nova entrega" closeLabel="Fechar" testID="plain-dialog">
        <Stack gap={1}>
          <Field id="plain-few" chosen="beta" />
          <Field id="plain-many" options={MANY} chosen="n30" />
        </Stack>
      </Dialog>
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
        <View testID="scroller-above" style={{ height: 200 }} />
        <Field id="scrolled" />
        <View style={{ height: 200 }} />
      </ScrollView>
      <View style={{ alignSelf: 'flex-end', width: 140 }}>
        <Field id="edge" />
      </View>
      <DialogCase />
      <PlainDialogCase />
      <Field id="many" options={MANY} />
      <Field id="bottom" />
    </Stack>
  );
}

/** A field the page can take away: a spec presses the button with the list open, which no person can. */
function RemovableField(): React.JSX.Element {
  const [there, setThere] = React.useState(true);
  return (
    <>
      <Button onClick={() => setThere(false)} testID="remove-low">
        Tirar o campo
      </Button>
      {there ? <Field id="low" /> : null}
    </>
  );
}

/** What every component that sizes itself by the window reads. */
function WindowWidth(): React.JSX.Element {
  return <Text testID="window-width">{String(useWindowDimensions().width)}</Text>;
}

/** A page with no `ScrollView`: taller than the window, so in a browser the document itself scrolls. */
export function SelectListDocument(): React.JSX.Element {
  return (
    <View testID="gallery-select-document" style={{ padding: 16, height: 2400 }}>
      <View testID="document-above" style={{ height: 240 }}>
        <WindowWidth />
      </View>
      <Field id="last" />
      <DialogCase />
      <PlainDialogCase />
      <View style={{ height: 120 }} />
      <RemovableField />
    </View>
  );
}
