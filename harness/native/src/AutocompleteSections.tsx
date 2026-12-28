import { Dialog } from '@12-apps/ui/feedback/Dialog';
import { StackedModal, StackedModalProvider } from '@12-apps/ui/feedback/StackedModal';
import { UsableModal } from '@12-apps/ui/feedback/UsableModal';
import { Autocomplete, type AutocompleteOption, type AutocompleteProps } from '@12-apps/ui/form/Autocomplete';
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Card } from '@12-apps/ui/layout/Card';
import { Drawer, DrawerContent, DrawerHeader } from '@12-apps/ui/layout/Drawer';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { ScrollView, View } from 'react-native';

import { AddressAutocompleteSection } from './AddressAutocompleteSection';

const COPY = { loading: 'Buscando...', noResults: 'Nenhum produto encontrado', placeholder: 'Digite um produto' };

const named = (label: string, extra: Partial<AutocompleteOption> = {}): AutocompleteOption => ({ id: label, label, ...extra });

const PRODUCTS = [
  named('Pão de queijo'),
  named('Pão francês'),
  named('Pastel de feira'),
  named('Pudim de leite condensado com calda de caramelo, porção para dividir entre quatro pessoas'),
  named('Página de ajuda', { type: 'link', url: 'https://example.com/ajuda' }),
];
const MANY = Array.from({ length: 40 }, (_, index) => named(`Produto ${index + 1}`));
const CHOSEN = ['Pão de queijo', 'Pastel de feira', 'Suco de laranja', 'Café coado', 'Bolo de cenoura', 'Coxinha', 'Brigadeiro']
  .map((label) => named(label));

type CaseProps = Partial<AutocompleteProps> & { id: string; onType?: () => void };

/** An `Autocomplete` that says what was picked, so a spec reads the pick and not only the closing. */
function Field({ id, value: start = '', selectedItems: chosen = [], onType, ...props }: CaseProps): React.JSX.Element {
  const [value, setValue] = React.useState(start);
  const [selectedItems, setSelectedItems] = React.useState(chosen);
  const [picked, setPicked] = React.useState('');
  return (
    <Stack gap={0.5}>
      <Autocomplete
        copy={COPY}
        id={id}
        inputAriaLabel={`Produto ${id}`}
        suggestions={PRODUCTS}
        maxVisibleItems={50}
        countLabel={(count) => `${count} opções`}
        removeLabel={(label) => `Remover ${label}`}
        {...props}
        value={value}
        onChange={(text) => {
          setValue(text);
          onType?.();
        }}
        selectedItems={selectedItems}
        onSelectedItemsChange={setSelectedItems}
        onSelect={(item) => setPicked(item.label ?? '')}
      />
      <Text testID={`${id}-picked`}>{`Escolhido: ${picked}`}</Text>
    </Stack>
  );
}

/** A source that is asked at each letter and fails at once: the list opens on its loading row, then says so. */
function FailedCase(): React.JSX.Element {
  const [isLoading, setLoading] = React.useState(false);
  React.useEffect(() => {
    if (isLoading) setLoading(false);
  }, [isLoading]);
  return (
    <Field
      id="failed"
      async
      isLoading={isLoading}
      onType={() => setLoading(true)}
      suggestions={[]}
      copy={{ ...COPY, noResults: 'Não foi possível buscar. Tente de novo.' }}
    />
  );
}

interface DialogCaseProps {
  id: string;
  label: string;
  variant?: 'bottom-sheet';
}

function DialogCase({ id, label, variant }: DialogCaseProps): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID={`autocomplete-${id}-open`}>
        {label}
      </Button>
      <Dialog open={open} variant={variant} onClose={() => setOpen(false)} title="Novo item" dataTestId={`autocomplete-${id}`}>
        <Field id={`in-${id}`} />
      </Dialog>
    </>
  );
}

function UsableModalCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID="autocomplete-usable-open">
        Abrir painel
      </Button>
      <UsableModal
        open={open}
        onClose={() => setOpen(false)}
        title="Novo item"
        backLabel="Voltar"
        closeLabel="Fechar"
        dataTestId="autocomplete-usable"
      >
        <Field id="in-usable" />
      </UsableModal>
    </>
  );
}

function StackedModalCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <StackedModalProvider>
      <Button onClick={() => setOpen(true)} testID="autocomplete-stacked-open">
        Abrir painel empilhado
      </Button>
      <StackedModal
        open={open}
        onClose={() => setOpen(false)}
        navigationTitle="Novo item"
        backLabel="Voltar"
        dataTestId="autocomplete-stacked"
      >
        <Field id="in-stacked" />
      </StackedModal>
    </StackedModalProvider>
  );
}

function DrawerCase(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const close = (): void => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testID="autocomplete-drawer-open">
        Abrir gaveta
      </Button>
      <Drawer open={open} onClose={close} dataTestId="autocomplete-drawer">
        <DrawerHeader onClose={close} closeLabel="Fechar gaveta">Novo item</DrawerHeader>
        <DrawerContent>
          <Field id="in-drawer" />
        </DrawerContent>
      </Drawer>
    </>
  );
}

/**
 * The places where a page used to cover or cut a list under a field: last in a
 * card with a card after it, in a parent that hides its overflow, in a scrolled
 * box, in the dialogs and at the bottom of the window. Then the field's states.
 */
export function AutocompleteSections(): React.JSX.Element {
  return (
    <Stack gap={2} testID="gallery-autocomplete">
      <Card testID="autocomplete-card">
        <Field id="last" startAdornment={<Icon name="Search" size={20} />} />
      </Card>
      <Card testID="autocomplete-card-after">
        <Button testID="autocomplete-after-button">Um botão do cartão seguinte</Button>
        <Text>O cartão seguinte, pintado depois do campo.</Text>
        <Text>Ele ocupa o lugar onde a lista abre.</Text>
      </Card>
      <View style={{ height: 96, overflow: 'hidden' }}>
        <Field id="clipped" />
      </View>
      <ScrollView testID="autocomplete-scroller" style={{ height: 120, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 200 }} />
        <Field id="scrolled" />
        <View style={{ height: 200 }} />
      </ScrollView>
      <DialogCase id="dialog" label="Abrir modal" />
      <DialogCase id="sheet" label="Abrir folha" variant="bottom-sheet" />
      <UsableModalCase />
      <StackedModalCase />
      <DrawerCase />
      <Field id="chips" multiple selectedItems={CHOSEN} />
      <Field id="loading" async isLoading suggestions={[]} />
      <FailedCase />
      <Field id="disabled" disabled value="Pão de queijo" />
      <AddressAutocompleteSection />
      <Field id="many" suggestions={MANY} />
      <Field id="bottom" />
    </Stack>
  );
}
