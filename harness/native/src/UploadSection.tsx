import { UploadProgress, type UploadProgressValue } from '@12-apps/ui/feedback/UploadProgress';
import { Button } from '@12-apps/ui/form/Button';
import { UploadButton, type PickedFile } from '@12-apps/ui/form/UploadButton';
import { PT_BR_UPLOAD_BUTTON_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const PHOTO: PickedFile = { uri: 'file:///cardapio.jpg', name: 'cardapio.jpg', type: 'image/jpeg', size: 2048 };

const PROGRESS_COPY = {
  preparing: 'Preparando a foto',
  sending: 'Enviando a foto',
  saving: 'Foto enviada, salvando…',
  step: (n: number, of: number) => `${n} de ${of}`,
  secondsLeft: (n: number) => `Faltam cerca de ${n} s`,
  totalSecondsLeft: (n: number) => `Faltam cerca de ${n} s no total`,
  percent: (n: number) => `${n}%`,
};
const SENDING: UploadProgressValue = { stage: 'sending', fraction: 0.62, secondsLeft: 4, step: 2, totalSecondsLeft: 4 };

/** The host's half: a picker with no device behind it, and an upload that ends when the button below says so. */
export function UploadSection(): React.JSX.Element {
  const [picked, setPicked] = React.useState('-');
  const finish = React.useRef<(() => void) | null>(null);
  return (
    <Section title="UploadButton and UploadProgress" testID="section-upload">
      <UploadButton
        copy={PT_BR_UPLOAD_BUTTON_COPY}
        pickFiles={() => Promise.resolve([PHOTO])}
        onSelect={(file) => setPicked(file.uri)}
        onUpload={() => new Promise<void>((resolve) => { finish.current = resolve; })}
        testID="upload-basic"
      />
      <Text testID="upload-basic-value">{`Arquivo: ${picked}`}</Text>
      <Button onPress={() => finish.current?.()} testID="upload-finish">
        Terminar o envio
      </Button>
      <UploadButton
        copy={PT_BR_UPLOAD_BUTTON_COPY}
        variant="dropzone"
        helperText="Até 5 MB"
        pickFiles={() => Promise.reject(new Error('Permita o acesso às fotos.'))}
        onSelect={() => undefined}
        testID="upload-refused"
      />
      <UploadProgress progress={SENDING} copy={PROGRESS_COPY} dataTestId="upload-stage" />
    </Section>
  );
}
