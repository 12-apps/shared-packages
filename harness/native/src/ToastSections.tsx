import { Toast, useToast } from '@12-apps/ui/feedback/Toast';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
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
