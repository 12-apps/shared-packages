import { toast } from '@12-apps/ui/feedback/Sonner';
import { Toast, useToast } from '@12-apps/ui/feedback/Toast';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const VARIANTS = ['default', 'success', 'error', 'warning', 'info', 'promise'] as const;

/** Bare toasts, drawn in place, and the buttons that raise one in the app's own container. */
export function ToastSection(): React.JSX.Element {
  const { addToast } = useToast();
  return (
    <Section title="Toast" testID="section-toast">
      {VARIANTS.map((variant) => (
        <Toast
          key={variant}
          variant={variant}
          message={`Aviso ${variant}`}
          closeLabel="Fechar aviso"
          testID={`toast-variant-${variant}`}
        />
      ))}
      <Toast variant="error" message="Confira os campos." closable={false} testID="toast-not-closable" />
      <Stack direction="row" gap={1} wrap>
        <Button
          onClick={() => addToast({ message: 'Pedido salvo', variant: 'success', duration: 1000 })}
          testID="toast-raise-timed"
        >
          Avisar por um segundo
        </Button>
        <Button
          onClick={() =>
            addToast({ message: 'Não foi possível salvar', variant: 'error', persistent: true, closable: false })
          }
          testID="toast-raise-persistent"
        >
          Avisar até fechar
        </Button>
      </Stack>
    </Section>
  );
}

/** Raised from outside any component, through the imperative `toast`, in the app's own provider. */
export function SonnerSection(): React.JSX.Element {
  const [undone, setUndone] = React.useState(0);
  return (
    <Section title="Sonner" testID="section-sonner">
      <Stack direction="row" gap={1} wrap>
        <Button onClick={() => toast.success('Pedido salvo', { duration: 1000 })} testID="sonner-raise-timed">
          Avisar no topo por um segundo
        </Button>
        <Button
          onClick={() =>
            toast.error('Item removido', {
              description: 'Coca-Cola 2 L',
              persistent: true,
              closable: false,
              action: {
                label: `Desfazer ${undone}`,
                onClick: () => setUndone((count) => count + 1),
              },
            })
          }
          testID="sonner-raise-persistent"
        >
          Avisar no topo até fechar
        </Button>
        <Button
          onClick={() =>
            toast.error('Sem conexão', {
              persistent: true,
              action: {
                label: 'Abrir as configurações de rede do aparelho e tentar conectar de novo',
                onClick: () => undefined,
              },
              cancel: { label: 'Continuar sem conexão até a internet voltar e enviar depois', onClick: () => undefined },
            })
          }
          testID="sonner-raise-long-labels"
        >
          Avisar no topo com botões longos
        </Button>
      </Stack>
      <Text testID="sonner-undone">{`Desfeitos: ${undone}`}</Text>
    </Section>
  );
}
