/**
 * What the web half asks of the renderer it runs on, in a browser. Everything
 * else in this folder is one copy for both: `platform.native.tsx` answers the
 * same names on a device, and the native build reads that file in place of this.
 */
import type { JSX, ReactNode } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Select } from '@12-apps/ui/form/Select';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { CopyAddressProps, LineProps, NoteBlockProps, OpenAddressProps, ReasonFieldProps } from './platform.types';

/** A text that is a paragraph, a heading or part of a line. */
export function Line({ as, ...text }: LineProps): JSX.Element {
  return <Text as={as} {...text} />;
}

/** An alert about something that failed. */
export function FailureAlert({ testId, message, action }: { testId: string; message: string; action: ReactNode }): JSX.Element {
  return (
    <Alert variant="danger" dataTestId={testId}>
      <Box direction="column" align="start" gap={1}>
        <Box component="span">{message}</Box>
        {action}
      </Box>
    </Alert>
  );
}

/** A block named by its heading, whose text keeps the lines it was written with. */
export function NoteBlock({ label, testId, children }: NoteBlockProps): JSX.Element {
  return (
    <Box
      component="section"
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
      whiteSpace="pre-line"
      dataTestId={testId}
    >
      {children}
    </Box>
  );
}

/** A solid button that is a link to `address`, in a new tab. */
export function OpenAddress({ address, label, testId }: OpenAddressProps): JSX.Element {
  return (
    <Button
      component="a"
      size="sm"
      variant="solid"
      color="primary"
      href={address}
      target="_blank"
      rel="noopener noreferrer"
      dataTestId={testId}
      minTapHeight={40}
    >
      {label}
    </Button>
  );
}

/** A required choice whose options wrap whole in the open list. */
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
      required
    />
  );
}

/**
 * `meta`, then the button that copies `address`. On a phone or a touch screen
 * the button takes a line of its own, 40 px tall, and the separator leaves;
 * elsewhere it follows the meta inline as a line of text.
 */
export function CopyAddress({ meta, label, address, onCopied, testId }: CopyAddressProps): JSX.Element {
  return (
    <Text variant="caption" fade={false} color="secondary" as="span">
      {meta}
      {meta === '' ? null : (
        <Box component="span" below={{ phoneOrTouch: true, hidden: true }}>
          {' · '}
        </Box>
      )}
      <Button
        variant="text"
        size="sm"
        inline
        underline
        onClick={() => void navigator.clipboard?.writeText(address()).then(onCopied)}
        dataTestId={testId}
      >
        {label}
      </Button>
    </Text>
  );
}

/** Focuses the control with this test id once it is drawn. Tries for about a second of frames. */
export function focusWhenDrawn(testId: string, framesLeft = 60): void {
  const target = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (target !== null) {
    target.focus();
    return;
  }
  if (framesLeft > 0) window.requestAnimationFrame(() => focusWhenDrawn(testId, framesLeft - 1));
}
