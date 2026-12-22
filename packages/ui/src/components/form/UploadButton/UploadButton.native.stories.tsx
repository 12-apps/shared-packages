import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { UploadButton } from './UploadButton.native';
import type { PickedFile, UploadButtonProps } from './UploadButton.types.native';
import { PT_BR_UPLOAD_BUTTON_COPY } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * The native upload button over a host's picker, at a phone's width: what the
 * shared stories cannot show, because there the picker is the browser's.
 */
const meta: Meta<typeof UploadButton> = {
  title: 'Form/UploadButton/Native',
  component: UploadButton,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:UploadButton'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({ page: { padding: 16, gap: 24 } });

const LONG_NAME = `${'comprovante-de-residencia-da-loja-'.repeat(4)}.pdf`.slice(-120);
const photo = (name: string): PickedFile => ({ uri: `file:///${name}`, name, type: 'image/jpeg', size: 204_800 });
/** A host's words for a device: no dragging in them. */
const copy = { ...PT_BR_UPLOAD_BUTTON_COPY, dropzoneHint: 'Toque para escolher' };
const never = new Promise<never>(() => {});

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>{children}</View>;
}

/** Each variant with the same picker, and what came back under them. */
function Uploads(props: Partial<UploadButtonProps>): React.JSX.Element {
  const [names, setNames] = React.useState<string[]>([]);
  const shared = {
    copy,
    pickFiles: async () => [photo('fachada.jpg')],
    onSelect: (file: PickedFile) => setNames([file.name]),
    onSelectMany: (files: PickedFile[]) => setNames(files.map((file) => file.name)),
    ...props,
  };
  return (
    <Page>
      <UploadButton {...shared} data-testid="trigger" />
      <UploadButton {...shared} variant="dropzone" data-testid="area" />
      <View testID="picked">
        {names.map((name) => (
          <Text key={name}>{name}</Text>
        ))}
      </View>
    </Page>
  );
}

export const Picks: Story = {
  render: () => <Uploads />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('trigger'));
    await waitFor(() => expect(canvas.getByTestId('picked')).toHaveTextContent('fachada.jpg'));
  },
};

export const PicksByKeyboard: Story = {
  render: () => <Uploads />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await userEvent.tab();
    await expect(canvas.getByTestId('area')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(canvas.getByTestId('picked')).toHaveTextContent('fachada.jpg'));
  },
};

/** The picker is open: the button waits for it and says nothing yet. */
const openPicker = fn(() => never);
export const Picking: Story = {
  render: () => <Uploads pickFiles={openPicker} />,
  play: async ({ canvasElement }) => {
    openPicker.mockClear();
    const trigger = within(canvasElement).getByTestId('trigger');
    await userEvent.dblClick(trigger);
    await expect(openPicker).toHaveBeenCalledTimes(1);
    await expect(trigger).toBeEnabled();
  },
};

export const Sending: Story = {
  render: () => <Uploads uploading progress={45} />,
};

export const Unavailable: Story = {
  render: () => <Uploads disabled helperText="Só o dono da loja envia documentos." />,
};

const REFUSED =
  'O aplicativo não tem permissão para abrir as suas fotos. Abra os ajustes do aparelho, toque em Permissões e libere o acesso às fotos para continuar.';

export const PermissionRefused: Story = {
  render: () => <Uploads pickFiles={() => Promise.reject(new Error(REFUSED))} helperText="Até 5 MB" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('trigger'));
    await userEvent.click(canvas.getByTestId('area'));
    await waitFor(() => expect(canvas.getAllByRole('alert')).toHaveLength(2));
  },
};

/** Several files, one refused, with names no phone fits on a line. */
export const SeveralLongNames: Story = {
  render: () => (
    <Uploads
      multiple
      label="Enviar comprovantes de residência e documentos da loja"
      pickFiles={async () => [photo(LONG_NAME), { ...photo('contrato.pdf'), size: 9_000_000 }, photo('fachada.jpg')]}
      maxSizeMB={5}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('area'));
    await waitFor(() => expect(canvas.getByTestId('picked')).toHaveTextContent('fachada.jpg'));
    await expect(canvas.getByTestId('picked')).not.toHaveTextContent('contrato.pdf');
    await expect(canvas.getByRole('alert')).toHaveTextContent(copy.fileTooLarge(5));
  },
};
