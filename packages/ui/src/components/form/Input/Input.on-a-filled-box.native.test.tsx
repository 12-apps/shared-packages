/** The native twin of `__tests__/input-on-a-filled-box.test.tsx`: what a field writes on a brand's fill reads there (FUT-8240). */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from './Input.native';
import { EN_US_ADDRESS_AUTOCOMPLETE_COPY as ADDRESS_COPY, EN_US_PHONE_INPUT_COPY as PHONE_COPY } from '../../../en-US.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { Box } from '../../layout/Box/Box.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { AddressServicesProvider } from '../AddressAutocomplete/address-services.native';
import { AddressAutocomplete } from '../AddressAutocomplete/AddressAutocomplete.native';
import type { AddressServices } from '../AddressAutocomplete/AddressAutocomplete.types.native';
import { PhoneInput } from '../PhoneInput/PhoneInput.native';
import { Select } from '../Select/Select.native';

const nothing = (): Promise<never> => new Promise(() => undefined);
const services: AddressServices = { getPredictions: nothing, getDetails: nothing, reverseGeocode: nothing, getCurrentPosition: nothing };
const FOCUSED: [string, React.ReactElement, () => void][] = [
  ['Input', <Input key="i" label="Street" testID="field" />, () => fireEvent.focusIn(screen.getByTestId('field'))],
  ['Select', <Select key="s" label="Street" dataTestId="select" options={[{ value: 'a', label: 'A' }]} />, () => fireEvent.click(screen.getByTestId('select-select'))],
  ['PhoneInput', <PhoneInput key="p" copy={{ ...PHONE_COPY, label: 'Street' }} />, () => fireEvent.focusIn(screen.getByTestId('phone-input-field'))],
  ['address field', <AddressAutocomplete key="a" copy={ADDRESS_COPY} label="Street" onSelect={() => undefined} />, () => fireEvent.focusIn(screen.getByTestId('address-input'))],
];

describe.each([['light', 4.5], ['light', 7], ['dark', 4.5], ['dark', 7]] as const)('a native field on a filled Box, %s at %s', (mode, text) => {
  const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: '#6366F1' } });
  const show = (off: boolean) => (
    <UiProvider theme={theme}>
      <Box bg="primary">
        <Input label="Street" helperText="Hint" value="Elm" startAdornment="No." disabled={off} testID="field" />
      </Box>
    </UiProvider>
  );
  const inks = () => [screen.getByDisplayValue('Elm'), ...['Street', 'Hint', 'No.'].map((word) => screen.getByText(word))].map((word) => getComputedStyle(word).color);

  it('reads the value, the label, the hint and the prefix', () => {
    render(show(false));
    const fill = theme.palette.primary.main;
    // A brand's fill stays as typed, and a middle one leaves no room for 7: the best ink there is the bound then.
    const best = Math.max(exactSeen('#000', fill), exactSeen('#fff', fill));
    for (const ink of inks()) expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(Math.min(text, best));
  });

  it.each(FOCUSED)('reads the focused label of the %s', (_name, field, press) => {
    const show = (ground?: 'primary') => render(
      <UiProvider theme={theme}>
        <PortalHost>
          <AddressServicesProvider services={services}><Box bg={ground}>{field}</Box></AddressServicesProvider>
        </PortalHost>
      </UiProvider>,
    );
    const label = () => getComputedStyle(screen.getByText('Street')).color;
    // On the page the focus shows in the label: the press below is one.
    const { unmount } = show();
    const resting = label();
    press();
    expect(label()).not.toBe(resting);
    unmount();

    show('primary');
    press();
    const fill = theme.palette.primary.main;
    const best = Math.max(exactSeen('#000', fill), exactSeen('#fff', fill));
    expect(exactSeen(label(), fill)).toBeGreaterThanOrEqual(Math.min(text, best));
  });

  it('leaves a disabled field in the inks it had', () => {
    render(show(true));
    const [value, label] = inks();
    for (const ink of [value, label]) expect(ink?.replaceAll(' ', '')).toBe(theme.palette.text.disabled.replaceAll(' ', ''));
  });
});
