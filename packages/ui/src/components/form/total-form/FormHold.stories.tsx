import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { ThemeProvider, createTheme } from '../../../mui/styles';
import { UiProvider } from '../../../provider/UiProvider';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { UploadProgress } from '../../feedback/UploadProgress';
import type { UploadProgressCopy, UploadProgressValue } from '../../feedback/UploadProgress';
import { Box } from '../../layout/Box';
import { Button } from '../Button';
import { useFormHold } from '../FormHold';
import { FormContainer } from './FormContainer';
import { SubmitButton } from './SubmitButton';
import { TextField } from './Fields';

/** Example HOST copy (pt-BR). The components ship no words of their own. */
const COPY: UploadProgressCopy = {
  preparing: 'Ajustando a foto',
  sending: 'Enviando foto',
  saving: 'Foto enviada, salvando…',
  step: (n, of) => `${n} de ${of}`,
  secondsLeft: (n) => `Faltam ~${n} s`,
  totalSecondsLeft: (n) => `Faltam ~${n} s no total`,
  percent: (n) => `${n}%`,
};

const SENDING: UploadProgressValue = { stage: 'sending', fraction: 0.62, secondsLeft: 4.4, step: 2, totalSecondsLeft: 4.4 };

const meta: Meta<typeof SubmitButton> = {
  title: 'Form/TotalForm/Hold',
  component: SubmitButton,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A form held while a photo uploads. A field registers its upload with `useFormHold(key, uploading)`; the `total-form` fields and every submit read `useFormBusy()` and wait, and `FormContainer` refuses a held submit, `requestSubmit()` included. A plain `Button` is not held, so navigation stays live. `progress` on `Button` / `SubmitButton` turns the button into the bar: it fills behind the label, stays focusable and `aria-disabled`, and a press does nothing.',
      },
    },
  },
  tags: ['autodocs', 'component:SubmitButton'],
  decorators: [
    (Story) => (
      <Box maxWidth={560}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** `SubmitButton` filling at 62 %, its label saying what it waits for. */
export const SubmitButtonWithProgress: Story = {
  render: () => (
    <FormContainer initialValues={{}} onSubmit={() => undefined} dataTestId="hold-form">
      <SubmitButton progress={{ fraction: 0.62, label: 'Enviando foto · ~5 s' }}>Salvar</SubmitButton>
    </FormContainer>
  ),
};

/** No fraction to fill with (the server is saving): a spinner and the label. */
export const SubmitButtonSaving: Story = {
  render: () => (
    <FormContainer initialValues={{}} onSubmit={() => undefined} dataTestId="hold-form">
      <SubmitButton progress={{ fraction: null, label: 'Salvando foto…' }}>Salvar</SubmitButton>
    </FormContainer>
  ),
};

/** Publicar at 5, 25, 62 and 100 %, without an estimate, and idle. */
function ProgressButtons(): React.ReactElement {
  return (
    <Box direction="column" gap={2} align="start">
      <Button dataTestId="publish-5" progress={{ fraction: 0.05, label: 'Ajustando a foto · ~7 s' }}>
        Publicar
      </Button>
      <Button dataTestId="publish-25" progress={{ fraction: 0.25, label: 'Ajustando a foto · ~7 s' }}>
        Publicar
      </Button>
      <Button dataTestId="publish-62" progress={{ fraction: 0.62, label: 'Enviando foto · ~5 s' }}>
        Publicar
      </Button>
      <Button dataTestId="publish-100" progress={{ fraction: 1, label: 'Enviando foto · ~1 s' }}>
        Publicar
      </Button>
      <Button dataTestId="publish-saving" progress={{ fraction: null, label: 'Salvando foto…' }}>
        Publicar
      </Button>
      <Button dataTestId="publish-idle">Publicar</Button>
    </Box>
  );
}

/** A plain `type="button"` publish button, which must stay one, as the bar. */
export const ButtonWithProgress: Story = {
  render: () => <ProgressButtons />,
};

/** The app's brand on both builds: the web reads MUI's theme, the native one the library's own. */
function Branded({ main, children }: { main: string; children: React.ReactNode }): React.ReactElement {
  return (
    <UiProvider theme={{ palette: { primary: main } }}>
      <ThemeProvider theme={createTheme({ palette: { primary: { main } } })}>{children}</ThemeProvider>
    </UiProvider>
  );
}

/** A black brand: no room to darken, so the track lightens to the last readable grey. */
export const ButtonWithProgressBlackBrand: Story = {
  render: () => (
    <Branded main="#000">
      <ProgressButtons />
    </Branded>
  ),
};

/** A white brand: dark ink, no room to lighten, so the track darkens instead. */
export const ButtonWithProgressWhiteBrand: Story = {
  render: () => (
    <Branded main="#fff">
      <ProgressButtons />
    </Branded>
  ),
};

/** The photo field: it holds the form while `progress` is set. */
function PhotoField({ progress }: { progress: UploadProgressValue | null }): React.ReactElement {
  useFormHold('photo', progress !== null);
  const { palette } = useUiTheme();
  return (
    <Box direction="column" gap={1} width={192} shrink={0}>
      <Box aria-hidden radius={6} aspectRatio={4 / 3} style={{ backgroundColor: palette.primary.light }} />
      <UploadProgress progress={progress} copy={COPY} />
    </Box>
  );
}

/**
 * The product frame: the photo shows A, the fields and Salvar are held,
 * Publicar is C, and Voltar — a plain `Button` — stays live.
 */
export const FormHeldWhileUploading: Story = {
  render: () => (
    <FormContainer initialValues={{ name: 'Sabão em Pó', description: '1kg' }} onSubmit={() => undefined} dataTestId="product-form">
      <Box direction="row" justify="between" align="center" gap={2}>
        <Button variant="outline" color="neutral" dataTestId="back">
          Voltar
        </Button>
        <Button dataTestId="publish" progress={{ fraction: SENDING.fraction, label: 'Enviando foto · ~5 s' }}>
          Publicar
        </Button>
      </Box>
      <Box direction="row" gap={3} wrap align="start">
        <PhotoField progress={SENDING} />
        <Box flex={1} minWidth={224} direction="column" gap={2}>
          <TextField name="name" label="Nome do produto" />
          <TextField name="description" label="Descrição" />
          <Box>
            <SubmitButton>Salvar</SubmitButton>
          </Box>
        </Box>
      </Box>
    </FormContainer>
  ),
};
