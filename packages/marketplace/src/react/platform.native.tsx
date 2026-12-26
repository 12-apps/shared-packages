/** The device's half of `./platform`: the same names and props, on React Native. */
import type { JSX, ReactNode } from 'react';
import { Clipboard, Linking } from 'react-native';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Select } from '@12-apps/ui/form/Select';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { CopyAddressProps, LineProps, NoteBlockProps, OpenAddressProps, ReasonFieldProps } from './platform.types';

export function Line({ as, ...text }: LineProps): JSX.Element {
  return <Text {...text} {...(as === 'h3' ? { role: 'heading' as const, 'aria-level': 3 } : {})} />;
}

export function FailureAlert({ testId, message, action }: { testId: string; message: string; action: ReactNode }): JSX.Element {
  return (
    <Alert variant="danger" dataTestId={testId}>
      <Box direction="column" align="start" gap={1}>
        <Text variant="body" size="sm">
          {message}
        </Text>
        {action}
      </Box>
    </Alert>
  );
}

export function NoteBlock({ label, testId, children }: NoteBlockProps): JSX.Element {
  return (
    <Box
      role="region"
      aria-label={label}
      direction="column"
      gap={0.25}
      px={1.5}
      py={1}
      minWidth={0}
      radius={1}
      bordered="left"
      borderColor="warning"
      borderWidth={3}
      tint={{ color: 'warning', alpha: 0.1 }}
      dataTestId={testId}
    >
      {children}
    </Box>
  );
}

/** Opens outside the app, in the marketplace's own app or the browser. */
export function OpenAddress({ address, label, testId, onFailed }: OpenAddressProps): JSX.Element {
  return (
    <Button
      size="sm"
      variant="solid"
      color="primary"
      role="link"
      onClick={() => void Linking.openURL(address).catch(onFailed)}
      dataTestId={testId}
      minTapHeight={40}
    >
      {label}
    </Button>
  );
}

export function ReasonField({ label, value, onChange, options, testId }: ReasonFieldProps): JSX.Element {
  return (
    <Select
      label={label}
      fullWidth
      size="sm"
      value={value}
      onChange={(event) => onChange(String(event.target.value))}
      options={options}
      data-testid={testId}
      wrapOptions
    />
  );
}

/** The meta, and the button on a line of its own: what the web draws on a phone. */
export function CopyAddress({ meta, label, address, onCopied, testId }: CopyAddressProps): JSX.Element {
  const copy = (): void => {
    Clipboard.setString(address());
    onCopied();
  };
  return (
    <Box direction="column" align="start">
      {meta === '' ? null : (
        <Text variant="caption" fade={false} color="secondary">
          {meta}
        </Text>
      )}
      <Button variant="text" size="sm" underline minTapHeight={40} onClick={copy} dataTestId={testId}>
        {label}
      </Button>
    </Box>
  );
}

/** A device keeps no keyboard focus on a control that left, so there is none to place. */
export const focusWhenDrawn: (testId: string) => void = () => undefined;
