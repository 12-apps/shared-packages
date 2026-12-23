import * as React from 'react';
import { Text, View } from 'react-native';

import { rowLabelStyle } from './CreatableSelect.look.native';
import { CreatableSelectField } from './CreatableSelect.parts.native';
import type { CreatableSelectProps } from './CreatableSelect.types.native';
import { useCreatableSelect, type CreatableSelectRules } from './useCreatableSelect.native';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { FieldWithList } from '../field-list/FieldWithList.native';
import type { FieldListMessage, FieldListRow } from '../field-list/FieldWithList.types.native';
import { FormControl, FormLabel, FormMessage } from '../Form/Form.native';
import { fieldValueRead } from '../Input/Input.native';

function RowLabel({ label, depth }: { label: string; depth: number }): React.JSX.Element {
  return <Text style={rowLabelStyle(useUiTheme(), depth)}>{label}</Text>;
}

function listRows(rules: CreatableSelectRules, rowId: (index: number) => string, testId: string): FieldListRow[] {
  return rules.rows.map((row, index) => {
    const chosen = row.option !== undefined && row.option === rules.selected;
    return {
      key: row.key,
      id: rowId(index),
      content: <RowLabel label={row.label} depth={row.depth} />,
      selected: chosen,
      chosen,
      disabled: row.creates !== undefined && rules.creating,
      onPick: () => rules.pick(row),
      testID: row.option === undefined ? `${testId}-create` : `${testId}-option-${row.option.value}`,
    };
  });
}

/** The line of a list with no row: never "nothing found" while the options are still on their way. */
function messageOf(
  { loading, loadingLabel, noOptionsText }: Pick<CreatableSelectProps, 'loading' | 'loadingLabel' | 'noOptionsText'>,
  rowCount: number,
): FieldListMessage | undefined {
  const text = loading ? loadingLabel : noOptionsText;
  return rowCount > 0 || !text ? undefined : { text, busy: loading };
}

/** How many there are, then the one under the cursor. */
function spokenOf({ rows, activeIndex }: CreatableSelectRules, countLabel: CreatableSelectProps['countLabel']): string {
  const count = countLabel?.(rows.length) ?? String(rows.length);
  const active = rows[activeIndex];
  return active === undefined ? count : `${count}, ${active.label}`;
}

/**
 * The native `CreatableSelect`: the web's search-or-create rules on a device's
 * field, with the list drawn by the nearest `PortalHost`.
 */
export function CreatableSelect({
  options,
  value,
  onChange,
  onCreate,
  label,
  error,
  placeholder,
  createOptionLabel,
  noOptionsText,
  disabled = false,
  loading = false,
  fullWidth = true,
  size = 'md',
  dataTestId = 'creatable-select',
  clearLabel,
  countLabel,
  loadingLabel,
  accessibilityHint,
}: CreatableSelectProps): React.JSX.Element {
  const inputId = React.useId();
  const listId = `${inputId}-list`;
  const messageId = `${inputId}-message`;
  const rowId = (index: number): string => `${inputId}-row-${index}`;
  const rules = useCreatableSelect({ options, value, onChange, onCreate, createOptionLabel, disabled });
  const message = messageOf({ loading, loadingLabel, noOptionsText }, rules.rows.length);
  // With no option and nothing to say there is no list to draw, nor to name.
  const listed = rules.open && (rules.rows.length > 0 || message !== undefined);
  return (
    <FormControl fullWidth={fullWidth}>
      {label ? (
        <FormLabel htmlFor={inputId} error={Boolean(error)}>
          {label}
        </FormLabel>
      ) : null}
      <View testID={dataTestId}>
        <FieldWithList
          open={listed}
          onDismiss={() => rules.setOpen(false)}
          listId={listId}
          label={label}
          rows={listRows(rules, rowId, dataTestId)}
          activeIndex={rules.activeIndex}
          onHover={rules.highlight}
          message={message}
          spoken={message?.text ?? spokenOf(rules, countLabel)}
          paperTestID={`${dataTestId}-list`}
        >
          <CreatableSelectField
            rules={rules}
            listed={listed}
            inputId={inputId}
            listId={listId}
            activeId={rules.activeIndex === -1 ? undefined : rowId(rules.activeIndex)}
            messageId={messageId}
            placeholder={placeholder}
            error={error}
            disabled={disabled}
            loading={loading}
            fullWidth={fullWidth}
            size={size}
            clearLabel={clearLabel}
            loadingLabel={loadingLabel}
            accessibilityHint={accessibilityHint}
            testId={dataTestId}
          />
        </FieldWithList>
      </View>
      {error ? (
        <FormMessage error id={messageId} dataTestId={`${dataTestId}-message`}>
          {error}
        </FormMessage>
      ) : null}
    </FormControl>
  );
}

(CreatableSelect as NoPressRuled<CreatableSelectProps>).readsWhenOffAs = ({ options, value, placeholder }) =>
  fieldValueRead({ value: options.find((option) => option.value === value)?.label ?? '', placeholder });
(CreatableSelect as KeepsTouch).keepsItsTouch = true;
CreatableSelect.displayName = 'CreatableSelect';
(CreatableSelect as InlineLevel).inlineLevel = false;
