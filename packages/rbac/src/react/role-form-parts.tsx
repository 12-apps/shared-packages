import { useEffect, useRef, type ComponentRef, type JSX, type ReactNode } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Box as LayoutBox } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';

import type { RoleFormCopy } from './copy';

/** The role form's name and description fields, and its cancel / submit row. */

/** The name + description fields. */
export function RoleFormFields(props: {
  name: string;
  description: string;
  copy: RoleFormCopy;
  busy: boolean;
  template: boolean;
  namePlaceholder: string | undefined;
  nameError: string | null;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
}): JSX.Element {
  const field = useRef<ComponentRef<typeof Input>>(null);
  useEffect(() => {
    if (props.nameError) field.current?.focus();
  }, [props.nameError]);
  return (
    <>
      <Input
        fullWidth
        label={props.namePlaceholder === undefined ? undefined : props.copy.nameLabel}
        placeholder={props.namePlaceholder ?? props.copy.nameLabel}
        aria-label={props.copy.nameLabel}
        value={props.name}
        disabled={props.busy || props.template}
        error={props.nameError !== null}
        helperText={props.nameError ?? undefined}
        inputRef={field}
        data-testid="role-name"
        onChange={(event) => props.onName(event.target.value)}
      />
      <Input
        fullWidth
        placeholder={props.copy.descriptionPlaceholder}
        aria-label={props.copy.descriptionLabel}
        value={props.description}
        disabled={props.busy}
        data-testid="role-description"
        onChange={(event) => props.onDescription(event.target.value)}
      />
    </>
  );
}

/** The cancel / submit row — or, read-only, just the way out. */
export function RoleFormFooter(props: {
  copy: RoleFormCopy;
  editing: boolean;
  busy: boolean;
  submittable: boolean;
  readOnly: boolean;
  start: ReactNode;
  cancelable: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}): JSX.Element {
  // No disabled Save beside it: an affordance that can never become usable
  // reads as something the reader is failing to satisfy, rather than as
  // something that was never theirs to do.
  if (props.readOnly) {
    return (
      <Stack direction="row" gap={1} justify="end">
        <Button variant="text" onClick={props.onCancel} dataTestId="role-cancel">
          {props.copy.cancelAction}
        </Button>
      </Stack>
    );
  }
  return (
    <Stack direction="row" gap={1} justify="end">
      {props.start ? <LayoutBox mr="auto">{props.start}</LayoutBox> : null}
      {props.cancelable && (
        <Button
          variant="text"
          onClick={props.onCancel}
          disabled={props.busy}
          dataTestId="role-cancel"
        >
          {props.copy.cancelAction}
        </Button>
      )}
      <Button
        onClick={props.onSubmit}
        // Loading keeps the focus, which a disabled button drops while the save runs.
        loading={props.busy}
        disabled={!props.submittable}
        dataTestId="role-submit"
      >
        {props.editing ? props.copy.saveAction : props.copy.createAction}
      </Button>
    </Stack>
  );
}
