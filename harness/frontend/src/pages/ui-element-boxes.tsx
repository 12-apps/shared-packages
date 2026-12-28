import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { BoxImage } from '@12-apps/ui/layout/BoxImage';
import { BoxInput } from '@12-apps/ui/layout/BoxInput';
import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { NavigationProvider, type NavigateFunction, type NavigateOptions, type NavigationBinding } from '@12-apps/ui/navigation/Link';
import { Text } from '@12-apps/ui/typography/Text';
import { useMemo, useState } from 'react';

/**
 * FUT-7895, FUT-7896: `BoxButton`, `BoxForm`, `BoxInput`, `BoxImage` and `BoxLink` through the
 * PUBLISHED web build, laid out by neutral props alone. The native harness
 * draws the same form from the native build. `?mode=dark` in the hash's query
 * draws the page dark, so a run gate can shoot both modes.
 */
const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="#f59e0b"/><circle cx="40" cy="30" r="20" fill="#b45309"/></svg>',
)}`;
const DAYS = ['Mon', 'Tue', 'Wed'];

/** A stand-in host router: it says where the app was sent. */
function useRecordingRouter(): { binding: NavigationBinding; last: string } {
  const [last, setLast] = useState('Nowhere yet');
  const binding = useMemo<NavigationBinding>(() => {
    const navigate = ((to: string | number, options?: NavigateOptions) =>
      setLast(`${options?.replace ? 'Replaced' : 'Pushed'} ${to}`)) as NavigateFunction;
    return {
      useNavigate: () => navigate,
      useLocation: () => ({ pathname: '/orders', search: '', hash: '' }),
      useParams: () => ({}),
      useHref: (to) => `#/ui-element-boxes?at=${to}`,
    };
  }, []);
  return { binding, last };
}

/** FUT-7896: `BoxLink` as a row, as a link to the current screen, and as a plain address. */
function Links() {
  const { binding, last } = useRecordingRouter();
  return (
    <NavigationProvider binding={binding}>
      <Box gap={1} maxWidth={320} width="100%" dataTestId="element-links">
        <BoxLink to="/orders/7" direction="row" gap={2} px={2} py={1} radius="md" bordered bg="paper" focusRing={{ width: 3 }} dataTestId="element-link-row">
          <Text weight="bold">Order 7</Text>
          <Text>Table 4</Text>
        </BoxLink>
        <BoxLink to="/orders" aria-label="This screen" px={2} py={1} radius="md" bg="selected" dataTestId="element-link-here">
          <Text>Orders</Text>
        </BoxLink>
        <BoxLink href="#/ui-element-boxes?at=help" dataTestId="element-link-address">
          <Text>Help</Text>
        </BoxLink>
      </Box>
      <Text dataTestId="element-link-last">{last}</Text>
    </NavigationProvider>
  );
}

function Pieces() {
  const [day, setDay] = useState('Mon');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState('Nothing sent');
  const [photo, setPhoto] = useState('No photo');
  return (
    <Box gap={3} p={2} bg="default" align="start" dataTestId="ui-element-boxes-page">
      <Text variant="heading" size="lg">Element boxes</Text>
      <BoxImage src={PICTURE} alt="A pizza" width={80} height={60} radius="lg" dataTestId="element-image" />
      <BoxForm
        aria-label="Postal code"
        noValidate
        gap={1.5}
        width="100%"
        maxWidth={320}
        onSubmit={(event) => {
          event.preventDefault();
          setSent(`Sent ${code} on ${day}`);
        }}
        dataTestId="element-form"
      >
        <Box direction="row" gap={1}>
          {DAYS.map((name) => (
            <BoxButton
              key={name}
              type="button"
              aria-pressed={day === name}
              disabled={name === 'Wed'}
              onClick={() => setDay(name)}
              px={2}
              py={1}
              radius="md"
              bordered
              borderColor={day === name ? 'primary' : 'divider'}
              bg={day === name ? 'selected' : 'paper'}
              focusRing={{ width: 3 }}
              dataTestId={`element-day-${name}`}
            >
              <Text color={name === 'Wed' ? 'secondary' : undefined}>{name}</Text>
            </BoxButton>
          ))}
        </Box>
        <BoxInput
          aria-label="Code"
          inputMode="numeric"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          p={1}
          bordered
          radius="md"
          dataTestId="element-input"
        />
        <BoxButton type="submit" p={1} radius="md" bordered bg="selected" dataTestId="element-submit">
          <Text>Save</Text>
        </BoxButton>
      </BoxForm>
      <Text dataTestId="element-sent">{sent}</Text>
      <BoxInput
        type="file"
        accept="image/*"
        aria-label="Photo"
        maxWidth="100%"
        onChange={(event) => setPhoto(event.target.files?.[0]?.name ?? 'No photo')}
        dataTestId="element-file"
      />
      <Text dataTestId="element-photo">{photo}</Text>
      <Links />
    </Box>
  );
}

export function UiElementBoxesPage() {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => createTheme({ palette: { mode: dark ? 'dark' : 'light' } }), [dark]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Pieces />
    </ThemeProvider>
  );
}
