import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { CepField } from './CepField.native';
import type { CepAddress, CepFieldProps } from './CepField.types.native';
import { PT_BR_CEP_FIELD_COPY } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native CEP field at a phone's width, in the states the shared stories do
 * not hold still: looking up with the field in use, a failed request, long words.
 */
const meta: Meta<typeof CepField> = {
  title: 'Form/CepField/Native',
  component: CepField,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:CepField'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({ page: { padding: 16, gap: 24 } });
const ID = 'cep-field-postalCode';
const never = (): Promise<CepAddress | null> => new Promise(() => {});
const offline = async (): Promise<CepAddress | null> => {
  throw new Error('offline');
};

function Field({ value: initial = '', ...rest }: Partial<CepFieldProps>): React.JSX.Element {
  const theme = useUiTheme();
  const [value, setValue] = React.useState(initial);
  return (
    <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>
      <CepField copy={PT_BR_CEP_FIELD_COPY} debounceMs={0} {...rest} value={value} onChange={setValue} />
    </View>
  );
}

/** The keyboard stays: the field keeps its focus and its keys while the CEP is looked up. */
export const LookingUpKeepsTheKeyboard: Story = {
  render: () => <Field onLookup={never} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = canvas.getByTestId<HTMLInputElement>(ID);
    await userEvent.type(field, '01310100');
    await canvas.findByTestId(`${ID}-loading`);
    await expect(field).toHaveFocus();
    await userEvent.keyboard('{Backspace}');
    await expect(field).toHaveValue('01310-10');
    await waitFor(() => expect(canvas.queryByTestId(`${ID}-loading`)).toBeNull());
    await userEvent.keyboard('0');
    await canvas.findByTestId(`${ID}-loading`);
    await expect(field).toHaveFocus();
  },
};

const failed = fn();

/** A request that fails reads like a CEP nobody knows: the person types the address. */
export const FailedRequest: Story = {
  render: () => <Field value="01310-100" onLookup={offline} onNotFound={failed} />,
  play: async ({ canvasElement }) => {
    failed.mockClear();
    await within(canvasElement).findByTestId(`${ID}-notfound`);
    await waitFor(() => expect(failed).toHaveBeenCalled());
  },
};

/** The caller's long words wrap inside the page, above and under the box. */
export const LongWords: Story = {
  render: () => (
    <Field
      value="01310-100"
      label="CEP do endereço de entrega da mercadoria na filial do Rio de Janeiro"
      error="Este CEP fica fora da área de entrega da loja: escolha retirada no balcão ou informe outro endereço."
    />
  ),
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

export const Disabled: Story = {
  render: () => <Field value="01310-100" onLookup={never} disabled />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId(ID)).toBeDisabled();
  },
};

export const LabelInside: Story = {
  render: () => <Field labelPlacement="inside" />,
};
