import { Alert } from '@12-apps/ui/data-display/Alert';
import { ConfirmAction } from '@12-apps/ui/feedback/ConfirmAction';
import { Dialog } from '@12-apps/ui/feedback/Dialog';
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { ModalStackProvider, StackedModal } from '@12-apps/ui/feedback/StackedModal';
import { UsableModal } from '@12-apps/ui/feedback/UsableModal';
import { Button } from '@12-apps/ui/form/Button';
import { Form, FormControl, FormField, FormLabel, FormMessage } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input';
import { Stack } from '@12-apps/ui/layout/Stack';
import { DropdownMenu } from '@12-apps/ui/navigation/DropdownMenu';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Paragraph } from '@12-apps/ui/typography/Paragraph';
import { Text } from '@12-apps/ui/typography/Text';
import { FixedLayer } from '@12-apps/ui/utility/FixedLayer';
import { Portal } from '@12-apps/ui/utility/Portal';
import { TopLayer } from '@12-apps/ui/utility/TopLayer';
import { VisuallyHidden } from '@12-apps/ui/utility/VisuallyHidden';
import * as React from 'react';

const nothing = (): void => undefined;
const MENU = [{ id: 'transfer', label: 'Transferir' }];
const CONFIRM = {
  title: 'Remover o item?',
  confirmText: 'Remover',
  errorText: 'Não foi possível remover',
  copy: { cancel: 'Cancelar', defaultError: 'Algo deu errado', irreversible: 'Não dá para desfazer', typeToConfirm: (text: string) => `Digite ${text}` },
  onConfirm: nothing,
};

/** One child of an inline form, between two buttons that show whether it broke their line. */
function Kind({ id, children }: React.PropsWithChildren<{ id: string }>): React.JSX.Element {
  return (
    <Form variant="inline" dataTestId={`kind-${id}`}>
      <Button size="sm" dataTestId={`kind-${id}-before`}>A</Button>
      {children}
      <Button size="sm" dataTestId={`kind-${id}-after`}>B</Button>
    </Form>
  );
}

const confirming = (id: string, fullWidth: boolean): React.JSX.Element => (
  <ConfirmAction {...CONFIRM}>
    {(request) => <Button size="sm" fullWidth={fullWidth} onClick={request} dataTestId={`kind-${id}-trigger`}>X</Button>}
  </ConfirmAction>
);

const FLOWING: Record<string, React.JSX.Element> = {
  'form-label': <FormLabel>CEP</FormLabel>,
  'form-message': <FormMessage>São oito números</FormMessage>,
  'form-field': <FormField name="kind-field" label="Rua"><Input id="kind-field" /></FormField>,
  'form-control': <FormControl><Input aria-label="Bairro" /></FormControl>,
  heading: <Heading level="h3">Mesa 4</Heading>,
  paragraph: <Paragraph>Mesa 4</Paragraph>,
  alert: <Alert>Mesa 4</Alert>,
  text: <Text>Mesa 4</Text>,
  'text-align': <Text align="center">Mesa 4</Text>,
  'text-truncate': <Text truncate>Mesa 4</Text>,
  'text-lines': <Text lines={2}>Mesa 4</Text>,
  'visually-hidden': <VisuallyHidden>Mesa 4</VisuallyHidden>,
  'confirm-full': confirming('confirm-full', true),
};

/** What opens over the screen, closed and open: a press opens the two with a trigger. */
const over = (id: string, open: boolean): Record<string, React.JSX.Element> => ({
  'confirm-action': confirming('confirm-action', false),
  'dropdown-menu': <DropdownMenu items={MENU} trigger={<Button size="sm" dataTestId="kind-dropdown-menu-trigger">X</Button>} />,
  dialog: <Dialog open={open && id === 'dialog'} onClose={nothing}><Text>Aberto</Text></Dialog>,
  'usable-modal': (
    <UsableModal open={open && id === 'usable-modal'} onClose={nothing} title="Mesa 4" backLabel="Voltar"><Text>Aberto</Text></UsableModal>
  ),
  'stacked-modal': (
    <StackedModal open={open && id === 'stacked-modal'} onClose={nothing} navigationTitle="Mesa 4" backLabel="Voltar" closeLabel="Fechar"><Text>Aberto</Text></StackedModal>
  ),
  'top-layer': <TopLayer open={open && id === 'top-layer'} onClose={nothing} label="Mesa 4"><Text>Aberto</Text></TopLayer>,
  'fixed-layer': open && id === 'fixed-layer' ? <FixedLayer><Text>Aberto</Text></FixedLayer> : <FixedLayer>{null}</FixedLayer>,
  portal: <Portal>{open && id === 'portal' ? <Text>Aberto</Text> : null}</Portal>,
  'inline-confirm': (
    <InlineConfirm open={open && id === 'inline-confirm'} title="Remover?" confirmText="Remover" cancelText="Voltar" onConfirm={nothing} onCancel={nothing} />
  ),
});

/** A component of the caller's that draws nothing until it is asked to. */
const Late = ({ drawn }: { drawn: boolean }): React.JSX.Element | null => (drawn ? <Input aria-label="Motivo" dataTestId="kind-late-input" /> : null);

/** Every kind of child whose line the web gives by its display, alone on the page: `open` names the overlay to draw open. */
export function FormKinds({ open }: { open: string | null }): React.JSX.Element {
  const [drawn, setDrawn] = React.useState(false);
  const kinds = { ...FLOWING, ...over(open ?? '', open !== null) };
  return (
    <ModalStackProvider>
      <Stack gap={2} testID="form-kinds">
        {Object.entries(kinds).map(([id, child]) => <Kind key={id} id={id}>{child}</Kind>)}
        <Kind id="late"><Late drawn={drawn} /></Kind>
        <Button size="sm" onClick={() => setDrawn(!drawn)} dataTestId="kind-late-toggle">Motivo</Button>
      </Stack>
    </ModalStackProvider>
  );
}
