import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { BoxImage } from '@12-apps/ui/layout/BoxImage';
import { BoxInput } from '@12-apps/ui/layout/BoxInput';
import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import { NavigationProvider, type NavigateFunction, type NavigateOptions, type NavigationBinding } from '@12-apps/ui/navigation/Link';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/**
 * FUT-7895: the element boxes through the PUBLISHED native build: a
 * `Pressable`, a `View` whose `onSubmit` its submitting button runs, a
 * `TextInput` and an `Image`, laid out by the same props as the web's.
 */
const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="#f59e0b"/><circle cx="40" cy="30" r="20" fill="#b45309"/></svg>',
)}`;
const DAYS = ['Mon', 'Tue', 'Wed'];

/** A stand-in host router: it says where the app was sent. */
function useRecordingRouter(): { binding: NavigationBinding; last: string } {
  const [last, setLast] = React.useState('Nowhere yet');
  const binding = React.useMemo<NavigationBinding>(() => {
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
function Links(): React.JSX.Element {
  const { binding, last } = useRecordingRouter();
  return (
    <NavigationProvider binding={binding}>
      <Box gap={1} maxWidth={320} testID="element-links">
        <BoxLink to="/orders/7" direction="row" gap={2} px={2} py={1} radius="md" bordered bg="paper" testID="element-link-row">
          <Text weight="bold">Order 7</Text>
          <Text>Table 4</Text>
        </BoxLink>
        <BoxLink to="/orders" aria-label="This screen" px={2} py={1} radius="md" bg="selected" testID="element-link-here">
          <Text>Orders</Text>
        </BoxLink>
        <BoxLink href="#help" testID="element-link-address">
          <Text>Help</Text>
        </BoxLink>
      </Box>
      <Text testID="element-link-last">{last}</Text>
    </NavigationProvider>
  );
}

export function ElementBoxesSection(): React.JSX.Element {
  const [day, setDay] = React.useState('Mon');
  const [code, setCode] = React.useState('');
  const [sent, setSent] = React.useState('Nothing sent');
  return (
    <Section title="Element boxes" testID="section-element-boxes">
      <BoxImage src={PICTURE} alt="A pizza" width={80} height={60} radius="lg" testID="element-image" />
      <BoxForm
        aria-label="Postal code"
        noValidate
        gap={1.5}
        maxWidth={320}
        onSubmit={(event) => {
          event.preventDefault();
          setSent(`Sent ${code} on ${day}`);
        }}
        testID="element-form"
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
              testID={`element-day-${name}`}
            >
              <Text color={name === 'Wed' ? 'secondary' : undefined}>{name}</Text>
            </BoxButton>
          ))}
        </Box>
        <BoxInput
          aria-label="Code"
          type="tel"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          p={1}
          bordered
          radius="md"
          bg="paper"
          testID="element-input"
        />
        <BoxButton type="submit" p={1} radius="md" bordered bg="selected" align="center" testID="element-submit">
          <Text>Save</Text>
        </BoxButton>
      </BoxForm>
      <Text testID="element-sent">{sent}</Text>
      <Links />
    </Section>
  );
}
