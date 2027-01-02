import * as React from 'react';
import { Platform, Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { fieldLabel, filterText, slotText, useCovering } from './TableFilter.look.native';
import { TABLE_FILTER } from './TableFilter.metrics';
import { isRangeInverted, parseTypedBound } from './TableFilter.range';
import type {
  TableFilterCheckboxFieldProps,
  TableFilterCheckboxOption,
  TableFilterKeywordProps,
  TableFilterRangeFieldProps,
  TableFilterSectionProps,
} from './TableFilter.props.native';
import { useTableFilterContext } from './TableFilterContext';
import { useBlurOnClose, useDraft } from './TableFilterDraft.native';
import { EN_US_TABLE_FILTER_LABELS } from '../../../copy/en-US.table-filter';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { CHECKBOX_GLYPH, CHECKBOX_PADDING, glyphSize } from '../../form/Checkbox/Checkbox.metrics';
import { Input } from '../../form/Input/Input.native';

const idOf = (testId: string | undefined, part: string): string | undefined =>
  testId ? `${testId}-${part}` : undefined;

/** The browser would blur the field, and so commit its draft, before the clear button's press. */
const keepFieldFocus = { onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() };

const keywordText = (value: string): string => value;

export const TableFilterKeyword = ({
  value,
  onChange,
  placeholder = EN_US_TABLE_FILTER_LABELS.keywordPlaceholder,
  label = EN_US_TABLE_FILTER_LABELS.keywordLabel,
  testId,
}: TableFilterKeywordProps): React.JSX.Element => {
  const { copy } = useTableFilterContext();
  const theme = useUiTheme();
  const field = useBlurOnClose();
  const [draft, setDraft] = useDraft(value, keywordText);

  const commit = (): void => {
    if (draft !== value) onChange(draft);
  };
  const clearKeyword = (): void => {
    setDraft('');
    if (value !== '') onChange('');
  };

  return (
    <View style={{ gap: theme.spacing(1) }}>
      <RNText style={fieldLabel(theme)}>{label}</RNText>
      <Input
        ref={field}
        size="sm"
        aria-label={label}
        testID={testId}
        placeholder={placeholder}
        value={draft}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={(event) => {
          // It filters the table, and sends no form around it.
          event.preventDefault();
          commit();
        }}
        returnKeyType="search"
        startAdornment={<Icon name="Search" size={TABLE_FILTER.iconSize} color={theme.palette.text.secondary} />}
        endAdornment={
          draft === '' ? null : (
            <Pressable
              role="button"
              aria-label={copy.clearKeyword}
              testID={idOf(testId, 'clear')}
              onPress={clearKeyword}
              hitSlop={9}
              style={styles.clear}
              {...keepFieldFocus}
            >
              <Icon name="Close" size={TABLE_FILTER.iconSize} color={theme.palette.text.secondary} />
            </Pressable>
          )
        }
      />
    </View>
  );
};
(TableFilterKeyword as KeepsTouch).keepsItsTouch = true;
TableFilterKeyword.displayName = 'TableFilter.Keyword';
(TableFilterKeyword as InlineLevel).inlineLevel = false;

export const TableFilterSection = ({ title, children }: TableFilterSectionProps): React.JSX.Element => {
  const theme = useUiTheme();
  return (
    <View>
      <View style={{ height: 1, marginBottom: theme.spacing(2.5), backgroundColor: theme.palette.divider }} />
      <View style={{ gap: theme.spacing(1.5) }}>
        <RNText role="heading" {...webAria({ 'aria-level': 2 })} style={filterText(theme, TABLE_FILTER.titleFont, theme.palette.text.primary, '600')}>
          {title}
        </RNText>
        <View style={{ gap: theme.spacing(2) }}>{renderTextChildren(children, slotText(theme))}</View>
      </View>
    </View>
  );
};
TableFilterSection.displayName = 'TableFilter.Section';
(TableFilterSection as InlineLevel).inlineLevel = false;

/** One option: the glyph and its words are one target, as the web's `<label>` makes them. */
function CheckboxRow({
  option, checked, testId, onToggle,
}: {
  option: TableFilterCheckboxOption;
  checked: boolean;
  testId?: string;
  onToggle: (checked: boolean) => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { primary, text } = theme.palette;
  const covering = useCovering();
  const toggle = (): void => onToggle(!checked);
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      testID={testId}
      onPress={toggle}
      {...webKeyDown((event) => {
        // A held Space sends a keydown per repeat; the press is the first one.
        if (event.key === ' ' && event.repeat !== true) toggle();
      })}
      style={[styles.option, covering ? styles.touchOption : null]}
    >
      {/* On the web an svg shrinks beside long words; a view keeps its size. */}
      <View>
        <Icon
          name={checked ? CHECKBOX_GLYPH.checked : CHECKBOX_GLYPH.unchecked}
          size={glyphSize('small')}
          color={checked ? primary.main : text.secondary}
        />
      </View>
      <RNText style={[filterText(theme, TABLE_FILTER.optionFont, text.primary), styles.optionText]}>
        {option.count == null ? option.label : `${option.label} `}
        {option.count == null ? null : <RNText style={{ color: text.secondary }}>{`(${option.count})`}</RNText>}
      </RNText>
    </Pressable>
  );
}

export function TableFilterCheckboxField<TValue extends string = string>({
  label, options, selected, onToggle, testId,
}: TableFilterCheckboxFieldProps<TValue>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testId} style={{ gap: theme.spacing(1) }}>
      <RNText style={fieldLabel(theme)}>{label}</RNText>
      <View>
        {options.map((option) => (
          <CheckboxRow
            key={option.value}
            option={option}
            checked={selected.has(option.value)}
            testId={idOf(testId, option.value)}
            onToggle={(checked) => onToggle(option.value, checked)}
          />
        ))}
      </View>
    </View>
  );
}
TableFilterCheckboxField.displayName = 'TableFilter.CheckboxField';
(TableFilterCheckboxField as InlineLevel).inlineLevel = false;

const boundText = (bound: number | undefined): string => (bound == null ? '' : String(bound));
const isBound = (draft: string, bound: number | undefined): boolean => parseTypedBound(draft) === bound;

/**
 * One bound. It keeps the text as typed, because `1.` and `-` are on the way to
 * a number and `String(bound)` would erase them; a bound changed from outside
 * replaces it, and text that is no number is dropped when the field is left.
 */
function RangeBound({
  bound, onChange, ...field
}: {
  bound: number | undefined;
  onChange: (next: number | undefined) => void;
  error: boolean;
  placeholder: string;
  'aria-label': string;
  testID?: string;
}): React.JSX.Element {
  const input = useBlurOnClose();
  const [draft, setDraft] = useDraft(bound, boundText, isBound);
  return (
    <Input
      ref={input}
      size="sm"
      style={styles.bound}
      // iOS's numeric pads have no minus; this is the keyboard Safari gives `<input type="number">`.
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
      value={draft}
      onChangeText={(text) => {
        setDraft(text);
        onChange(parseTypedBound(text));
      }}
      onBlur={() => {
        if (!isBound(draft, bound) || bound === undefined) setDraft(boundText(bound));
      }}
      {...field}
    />
  );
}

export const TableFilterRangeField = ({
  label, value, onChange, unit, minPlaceholder, maxPlaceholder, invalidLabel, testId,
}: TableFilterRangeFieldProps): React.JSX.Element => {
  const { copy } = useTableFilterContext();
  const theme = useUiTheme();
  const invalid = isRangeInverted(value);
  const minText = minPlaceholder ?? copy.rangeMin;
  const maxText = maxPlaceholder ?? copy.rangeMax;
  return (
    <View testID={testId} style={{ gap: theme.spacing(1) }}>
      <RNText style={fieldLabel(theme)}>{unit ? `${label} (${unit})` : label}</RNText>
      <View style={[styles.range, { gap: theme.spacing(1) }]}>
        <RangeBound
          bound={value.min}
          error={invalid}
          placeholder={minText}
          aria-label={`${label} ${minText}`}
          testID={idOf(testId, 'min')}
          onChange={(min) => onChange({ ...value, min })}
        />
        <RNText style={filterText(theme, TABLE_FILTER.dashFont)}>–</RNText>
        <RangeBound
          bound={value.max}
          error={invalid}
          placeholder={maxText}
          aria-label={`${label} ${maxText}`}
          testID={idOf(testId, 'max')}
          onChange={(max) => onChange({ ...value, max })}
        />
      </View>
      {invalid ? (
        <RNText
          role="alert"
          aria-live="polite"
          testID={idOf(testId, 'error')}
          style={filterText(theme, TABLE_FILTER.errorFont, theme.palette.danger.main)}
        >
          {invalidLabel ?? copy.invalidRange}
        </RNText>
      ) : null}
    </View>
  );
};
(TableFilterRangeField as KeepsTouch).keepsItsTouch = true;
TableFilterRangeField.displayName = 'TableFilter.RangeField';
(TableFilterRangeField as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  clear: { padding: 5, marginRight: -5 },
  // The web's row: 24px, the glyph 5px in from the label's edge and 9px from its words.
  option: { flexDirection: 'row', alignItems: 'center', gap: CHECKBOX_PADDING, minHeight: 24, paddingLeft: 5 },
  touchOption: { minHeight: 44 },
  optionText: { flexShrink: 1 },
  range: { flexDirection: 'row', alignItems: 'center' },
  bound: { flex: 1, width: 0, minWidth: 0 },
});
