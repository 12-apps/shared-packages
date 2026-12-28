import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { AddressAutocomplete } from './AddressAutocomplete.native';
import type { AddressAutocompleteProps, AddressServices } from './AddressAutocomplete.types.native';
import { AddressServicesProvider } from './address-services.native';
import { mockAddressServices } from './mock-services.native';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY as COPY } from '../../../pt-BR';
import { Stack } from '../../layout/Stack/Stack.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/**
 * The native address field in the states the shared stories do not hold still:
 * a provider that never answers, that fails, that finds nothing, that was never bound.
 */
const meta: Meta<typeof AddressAutocomplete> = {
  title: 'Form/AddressAutocomplete/Native',
  component: AddressAutocomplete,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:AddressAutocomplete'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const ADDRESS = 'Avenida Paulista, 1578, São Paulo';
const LONG_STREET = 'Rua Professor Doutor Joaquim José da Silva Xavier de Albuquerque e Mello';
const LONG_REST = 'Jardim Santa Terezinha do Menino Jesus, São José do Vale do Rio Preto, RJ, Brasil';
const UNBROKEN = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch';

const never = <T,>(): Promise<T> => new Promise<T>(() => undefined);
const refused = <T,>(): Promise<T> => Promise.reject(new Error('refused'));

interface FieldProps extends Partial<AddressAutocompleteProps> {
  /** What this story's provider does in place of the mock's own call. */
  port?: Partial<AddressServices>;
  /** The width of a narrow phone's content. */
  narrow?: boolean;
}

function Page({ narrow = false, children }: Pick<FieldProps, 'narrow'> & { children: React.ReactNode }): React.JSX.Element {
  return (
    <PortalHost>
      <Stack p={2} gap={3} minHeight={640} bg="default" maxWidth={narrow ? 320 : undefined}>
        {children}
      </Stack>
    </PortalHost>
  );
}

function Field({ port, narrow, ...props }: FieldProps): React.JSX.Element {
  return (
    <AddressServicesProvider services={{ ...mockAddressServices, ...port }}>
      <Page narrow={narrow}>
        <AddressAutocomplete copy={COPY} onSelect={fn()} {...props} />
      </Page>
    </AddressServicesProvider>
  );
}

const typeInto = async (canvasElement: HTMLElement, text: string): Promise<void> => {
  await userEvent.type(within(canvasElement).getByTestId('address-input'), text);
};

const pressLocate = async (canvasElement: HTMLElement): Promise<void> => {
  await userEvent.click(within(canvasElement).getByTestId('address-current-location-button'));
};

const listOf = (canvasElement: HTMLElement): Promise<HTMLElement> =>
  within(canvasElement.ownerDocument.body).findByTestId('address-suggestions-dropdown');

async function noSidewaysScroll(canvasElement: HTMLElement): Promise<void> {
  const page = canvasElement.ownerDocument.documentElement;
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
}

export const Idle: Story = { render: () => <Field label="Endereço de entrega" helperText="Rua e número" getCurrentLocation /> };

export const Filled: Story = { render: () => <Field label="Endereço de entrega" defaultValue={ADDRESS} required /> };

/** Entered and still empty, the field says what it needs. */
export const Focused: Story = {
  render: () => <Field label="Endereço de entrega" />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByTestId('address-input'));
    await within(await listOf(canvasElement)).findByText(COPY.typeToSearch);
  },
};

export const Variants: Story = {
  render: () => (
    <Page>
      {(['outlined', 'filled', 'glass'] as const).map((variant) => (
        <AddressAutocomplete key={variant} copy={COPY} onSelect={fn()} variant={variant} label="Endereço" defaultValue={ADDRESS} />
      ))}
      <AddressAutocomplete copy={COPY} onSelect={fn()} floating label="Endereço" />
    </Page>
  ),
};

export const TooShort: Story = {
  render: () => <Field label="Endereço de entrega" />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'av');
    await within(await listOf(canvasElement)).findByText(COPY.typeToSearch);
  },
};

export const Loading: Story = {
  render: () => <Field label="Endereço de entrega" getCurrentLocation port={{ getPredictions: never }} />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'avenida');
    await within(await listOf(canvasElement)).findByText(COPY.loadingSuggestions);
    await within(canvasElement).findByTestId('address-loading');
  },
};

export const ListOpen: Story = {
  render: () => <Field label="Endereço de entrega" />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'main');
    await within(await listOf(canvasElement)).findByTestId('address-suggestion-0');
  },
};

export const NoResult: Story = {
  render: () => <Field label="Endereço de entrega" port={{ getPredictions: () => Promise.resolve([]) }} />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'zzzz');
    await within(await listOf(canvasElement)).findByText(COPY.noAddressesFound);
  },
};

export const SearchFailed: Story = {
  render: () => <Field label="Endereço de entrega" helperText="Rua e número" port={{ getPredictions: refused }} />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'avenida');
    await within(await within(canvasElement).findByTestId('address-alert')).findByText(COPY.fetchSuggestionsFailed);
  },
};

export const LocationRefused: Story = {
  render: () => <Field label="Endereço de entrega" getCurrentLocation port={{ getCurrentPosition: refused }} />,
  play: async ({ canvasElement }) => {
    await pressLocate(canvasElement);
    await within(await within(canvasElement).findByTestId('address-alert')).findByText(COPY.locationFailed);
  },
};

/** The device never says where it is: the field turns, and gives up by itself after ten seconds. */
export const PositionNeverComes: Story = {
  render: () => <Field label="Endereço de entrega" getCurrentLocation port={{ getCurrentPosition: never }} />,
  play: async ({ canvasElement }) => {
    await pressLocate(canvasElement);
    await within(canvasElement).findByTestId('address-loading');
  },
};

export const Disabled: Story = {
  render: () => <Field label="Endereço de entrega" defaultValue={ADDRESS} getCurrentLocation disabled />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('address-input')).toBeDisabled();
    await expect(canvas.getByTestId('address-current-location-button')).toHaveAttribute('aria-disabled', 'true');
  },
};

export const WithError: Story = {
  render: () => <Field label="Endereço de entrega" required error helperText="Informe o endereço de entrega" />,
};

/** The app bound no provider: the field stands off and says so. */
export const NoServices: Story = {
  render: () => (
    // The preview binds the mock for every story; this one takes it away again.
    <AddressServicesProvider services={null as unknown as AddressServices}>
      <Page>
        <AddressAutocomplete copy={COPY} onSelect={fn()} label="Endereço de entrega" />
      </Page>
    </AddressServicesProvider>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('address-input')).toBeDisabled();
    await within(canvas.getByTestId('address-alert')).findByText(COPY.mapsLoadFailed);
  },
};

const LONG_ROWS = [
  { place_id: 'long', description: LONG_STREET, structured_formatting: { main_text: LONG_STREET, secondary_text: LONG_REST } },
  { place_id: 'unbroken', description: UNBROKEN, structured_formatting: { main_text: UNBROKEN, secondary_text: UNBROKEN } },
];

/** A long address and one long word both wrap inside the list of a narrow phone. */
export const LongAddress: Story = {
  render: () => <Field narrow label="Endereço de entrega" port={{ getPredictions: () => Promise.resolve(LONG_ROWS) }} />,
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, 'rua');
    const list = await listOf(canvasElement);
    await within(list).findByTestId('address-suggestion-1');
    await waitFor(() => {
      const paper = list.getBoundingClientRect();
      const texts = within(list).getAllByText(/./);
      expect(texts).toHaveLength(4);
      for (const text of texts) {
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
        expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(paper.right);
      }
    });
    await noSidewaysScroll(canvasElement);
  },
};

/** The caller's long words wrap inside the page, above and under the box. */
export const LongWords: Story = {
  render: () => <Field narrow label={`Endereço ${UNBROKEN}`} error helperText={`${LONG_REST} ${UNBROKEN}`} />,
  play: async ({ canvasElement }) => {
    await noSidewaysScroll(canvasElement);
  },
};
