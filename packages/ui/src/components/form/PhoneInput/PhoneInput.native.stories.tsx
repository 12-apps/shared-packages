import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { PhoneInput } from './PhoneInput.native';
import type { PhoneInputProps } from './PhoneInput.types.native';
import { PT_BR_PHONE_INPUT_COPY } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native phone field at a phone's width, in the states the shared stories do
 * not hold still: the list open at the chosen country, a number left wrong, long words.
 */
const meta: Meta<typeof PhoneInput> = {
  title: 'Form/PhoneInput/Native',
  component: PhoneInput,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:PhoneInput'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({ page: { padding: 16, gap: 24, minHeight: 640 } });
const LONG_NAME = 'São Vicente e Granadinas e as demais ilhas do arquipélago ao sul';

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>{children}</View>;
}

function Field(props: Partial<PhoneInputProps>): React.JSX.Element {
  return (
    <Page>
      <PhoneInput copy={PT_BR_PHONE_INPUT_COPY} {...props} />
    </Page>
  );
}

async function openTheList(canvasElement: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(within(canvasElement).getByTestId('country-selector'));
  return within(canvasElement.ownerDocument.body).findByRole('menu');
}

async function noSidewaysScroll(canvasElement: HTMLElement): Promise<void> {
  const page = canvasElement.ownerDocument.documentElement;
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
}

export const Empty: Story = { render: () => <Field helper="Com DDD" /> };

export const Filled: Story = { render: () => <Field defaultValue="+55 11 98765 4321" required /> };

export const Focused: Story = {
  render: () => <Field defaultValue="1198765" />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByTestId('phone-input-field'));
  },
};

/** The sentence comes as the person leaves the field, not while the number is typed. */
export const LeftWrong: Story = {
  render: () => <Field />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByTestId('phone-input-field'), '123');
    await expect(canvas.queryByText(PT_BR_PHONE_INPUT_COPY.invalidNumber('Brasil'))).toBeNull();
    await userEvent.tab();
    await canvas.findByText(PT_BR_PHONE_INPUT_COPY.invalidNumber('Brasil'));
  },
};

export const Disabled: Story = {
  render: () => <Field defaultValue="+55 11 98765 4321" disabled />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('phone-input-field')).toBeDisabled();
    await expect(canvas.getByTestId('country-selector')).toHaveAttribute('aria-disabled', 'true');
  },
};

export const Variants: Story = {
  render: () => (
    <Page>
      {(['outlined', 'filled', 'glass'] as const).map((variant) => (
        <PhoneInput key={variant} copy={PT_BR_PHONE_INPUT_COPY} variant={variant} defaultValue="+55 11 98765 4321" />
      ))}
    </Page>
  ),
};

/** The United States are far down the list, which opens with them in sight and marked. */
export const ListOpen: Story = {
  render: () => <Field countryCode="US" />,
  play: async ({ canvasElement }) => {
    const list = await openTheList(canvasElement);
    const chosen = within(list).getByTestId('country-option-US');
    await waitFor(() => {
      const paper = list.getBoundingClientRect();
      const row = chosen.getBoundingClientRect();
      expect(row.top).toBeGreaterThanOrEqual(paper.top);
      expect(row.bottom).toBeLessThanOrEqual(paper.bottom);
    });
    await expect(chosen).toHaveAttribute('aria-current', 'true');
  },
};

/** A long country name wraps inside the list, with its dial code still in sight. */
export const LongCountryName: Story = {
  render: () => <Field copy={{ ...PT_BR_PHONE_INPUT_COPY, countryName: (code, name) => (code === 'BR' ? LONG_NAME : name) }} />,
  play: async ({ canvasElement }) => {
    const row = within(await openTheList(canvasElement)).getByTestId('country-option-BR');
    const name = within(row).getByText(LONG_NAME).getBoundingClientRect();
    const dial = within(row).getByText('+55').getBoundingClientRect();
    await expect(name.right).toBeLessThanOrEqual(dial.left);
    await expect(dial.right).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
    await noSidewaysScroll(canvasElement);
  },
};

/** The caller's long words wrap inside the page, above and under the box. */
export const LongWords: Story = {
  render: () => (
    <Field
      label="Telefone de quem recebe a mercadoria na filial do Rio de Janeiro"
      error
      errorMessage="Este telefone já está em outro cadastro da loja: use outro número ou peça ao gerente para liberar."
    />
  ),
  play: async ({ canvasElement }) => {
    await noSidewaysScroll(canvasElement);
  },
};
