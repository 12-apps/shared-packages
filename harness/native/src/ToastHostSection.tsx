import { createToastStore, createToaster } from '@12-apps/notifications/toast';
import { Toast, ToastHost, ToastPortal, ToastSurface } from '@12-apps/notifications/toast/react';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const store = createToastStore();
const toaster = createToaster(store);

/** Every kind of card the store raises, none of them leaving by itself. */
function raiseEach(): void {
  toaster.error('Não foi possível enviar o pedido para a cozinha. Confira a internet e tente de novo.', {
    id: 'long',
    duration: null,
    actions: [
      { label: 'Tentar de novo', onClick: () => undefined },
      { label: 'Ver pedido', onClick: () => undefined },
    ],
  });
  toaster.warning('Estoque baixo', { id: 'warning', duration: null });
  toaster.success('Pedido salvo', { id: 'success', duration: null });
}

/** The buttons that raise a toast through the store. */
function StoreButtons({ onUndo }: { onUndo: () => void }): React.JSX.Element {
  return (
    <Stack direction="row" gap={1} wrap>
      <Button onClick={() => toaster.success('Salvo por um segundo', { duration: 1000 })} testID="host-raise-timed">
        Avisar por um segundo
      </Button>
      <Button onClick={raiseEach} testID="host-raise-each">
        Avisar de cada tipo
      </Button>
      <Button
        onClick={() =>
          toaster('Item removido', {
            id: 'undo',
            placement: 'bottom',
            duration: null,
            actions: [{ label: 'Desfazer', onClick: onUndo }],
          })
        }
        testID="host-raise-bottom"
      >
        Avisar embaixo
      </Button>
      <Button onClick={() => toaster.dismiss()} testID="host-dismiss-all">
        Fechar todos
      </Button>
    </Stack>
  );
}

/**
 * The toast host of `@12-apps/notifications/toast/react`, mounted as an app
 * mounts it: one host under the root's `PortalHost`, toasts raised through the
 * store, and two the screen owns (`Toast` and a body of its own).
 */
export function ToastHostSection(): React.JSX.Element {
  const [undone, setUndone] = React.useState(0);
  const [owned, setOwned] = React.useState(false);
  const [receipt, setReceipt] = React.useState(false);
  return (
    <Section title="Toast host" testID="section-toast-host">
      <StoreButtons onUndo={() => setUndone((count) => count + 1)} />
      <Stack direction="row" gap={1} wrap>
        <Button onClick={() => setOwned(true)} testID="host-open-owned">
          Aviso da tela
        </Button>
        <Button onClick={() => setReceipt((open) => !open)} testID="host-toggle-receipt">
          Recibo da tela
        </Button>
      </Stack>
      <Text testID="host-undone">{`Desfeitos: ${undone}`}</Text>
      <Toast open={owned} message="Mesa 4 chamou" duration={null} onClose={() => setOwned(false)} testId="owned" />
      {receipt && (
        <ToastPortal>
          <ToastSurface testId="receipt">
            <Box p={2}>
              <Text>Pagamento recebido</Text>
            </Box>
          </ToastSurface>
        </ToastPortal>
      )}
      <ToastHost
        store={store}
        bottomOffset={56}
        dismissLabel="Fechar aviso"
        moreLabel={(count) => `Mais ${count}`}
      />
    </Section>
  );
}
