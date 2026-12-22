import * as React from 'react';
import {
  StyleSheet,
  Text as RNText,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { errorTextInk } from './Form.ink.native';
import { FORM_LABEL_FONT_SIZE, FORM_LINE_HEIGHT, FORM_MESSAGE_FONT_SIZE, FORM_SPACING, FORM_TEXT_GAP } from './Form.metrics';
import type { FormControlProps, FormFieldProps, FormLabelProps, FormMessageProps, FormProps } from './Form.types.native';
import { FieldFocusProvider, useFieldLabel, useFieldMessage } from '../../../platform/field-focus.native';
import { flatChildren } from '../../../platform/flat-children';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * Whether a field sits in an inline form. There a field takes a whole line, the
 * block it is on the web, while a bare control shares its line with the next.
 */
const InlineFormContext = React.createContext(false);

/** What a child may say about its share of a line: as `style`, or as a `Box`'s own props. */
interface LineShare {
  style?: StyleProp<ViewStyle>;
  flex?: number;
  grow?: number;
  basis?: number | string;
}

const isAsked = (share: unknown): boolean => share !== undefined;

/** A child's `style` without its share of a line, or nothing when it names none. */
function styleWithoutShare(style: StyleProp<ViewStyle>): ViewStyle | undefined {
  // A `Pressable`'s style may be a function, which only it can read.
  if (typeof style === 'function') return undefined;
  const { flex, flexGrow, flexShrink: _shrink, flexBasis, ...rest } = StyleSheet.flatten(style) ?? {};
  return [flex, flexGrow, flexBasis].some(isAsked) ? rest : undefined;
}

/**
 * One child of an inline form. The web's inline form is a block, where a share
 * of a line (`flex: 1`) means nothing; here the children are flex items, and
 * one that starts from a basis of 0 is left no width beside a full-width one.
 * So a share in the child's `style` is taken off, and a box that asks for one
 * through its props takes a whole line, as a block does.
 */
function inlineItem(child: React.ReactNode, key: string): React.ReactNode {
  if (!React.isValidElement<LineShare>(child)) return child;
  const { style, flex, grow, basis } = child.props;
  if ([flex, grow, basis].some(isAsked)) {
    return (
      <View key={key} style={styles.fullWidth}>
        {child}
      </View>
    );
  }
  const own = styleWithoutShare(style);
  return <React.Fragment key={key}>{own ? React.cloneElement(child, { style: own }) : child}</React.Fragment>;
}

/**
 * The box round a field, which gives way beside another in a row, as a web
 * block does. React Native has no `min-height: auto`, so a view that may shrink
 * is also squashed in a column too short for it: the content's own height,
 * measured, is the floor.
 */
function ShrinkingBox({
  fullWidth,
  testID,
  children,
}: {
  fullWidth: boolean;
  testID: string | undefined;
  children: React.ReactNode;
}): React.JSX.Element {
  const [minHeight, setMinHeight] = React.useState(0);
  const measure = (event: LayoutChangeEvent): void => setMinHeight(Math.floor(event.nativeEvent.layout.height));
  return (
    <View testID={testID} style={[styles.shrinking, fullWidth ? styles.fullWidth : null, { minHeight }]}>
      <View onLayout={measure}>{children}</View>
    </View>
  );
}

/**
 * The native `Form`: the web form's column of fields, its width cap and its
 * spacing. Layout only; see `Form.types.native.ts` for the submit it has not.
 */
export const Form = React.forwardRef<View, FormProps>(
  ({ variant = 'vertical', maxWidth = 'full', spacing = 'md', children, style, ...others }, ref) => {
    const theme = useUiTheme();
    return (
      <View
        ref={ref}
        role="form"
        {...withoutTestIdProps(others)}
        testID={resolveTestId(others)}
        style={[styles.fullWidth, style]}
      >
        <View
          style={[
            styles.fullWidth,
            maxWidth === 'full' ? null : { maxWidth: theme.breakpoints[maxWidth] },
            variant === 'inline' ? styles.inline : { gap: theme.spacing(FORM_SPACING[spacing]) },
          ]}
        >
          <InlineFormContext.Provider value={variant === 'inline'}>
            {variant === 'inline' ? flatChildren(children).map(({ key, child }) => inlineItem(child, key)) : children}
          </InlineFormContext.Provider>
        </View>
      </View>
    );
  },
);

Form.displayName = 'Form';

/** A label over its control, and the error or the helper text under it. */
export function FormField({
  name,
  label,
  required,
  error,
  helperText,
  children,
  dataTestId,
}: FormFieldProps): React.JSX.Element {
  const inline = React.useContext(InlineFormContext);
  const idFor = (part: string): string | undefined =>
    dataTestId ? childTestId({ dataTestId }, part, dataTestId) : undefined;
  const message = error || helperText;
  return (
    <FieldFocusProvider>
      <ShrinkingBox testID={dataTestId} fullWidth={inline}>
        {label ? (
          <FormLabel required={required} error={Boolean(error)} htmlFor={name} dataTestId={idFor('label')}>
            {label}
          </FormLabel>
        ) : null}
        <View testID={idFor('control')} style={styles.fullWidth}>
          {children}
          {message ? (
            <FormMessage error={Boolean(error)} dataTestId={idFor('message')}>
              {message}
            </FormMessage>
          ) : null}
        </View>
      </ShrinkingBox>
    </FieldFocusProvider>
  );
}

/** Pressing it focuses the field whose `id` is `htmlFor`, which it also names. */
export function FormLabel({ required, error, children, htmlFor, dataTestId }: FormLabelProps): React.JSX.Element {
  const theme = useUiTheme();
  const focusField = useFieldLabel(htmlFor, textContent(children));
  const style: TextStyle = {
    color: error ? errorTextInk(theme) : theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: FORM_LABEL_FONT_SIZE,
    lineHeight: FORM_LABEL_FONT_SIZE * FORM_LINE_HEIGHT,
    fontWeight: '500',
    marginBottom: theme.spacing(FORM_TEXT_GAP),
  };
  return (
    <RNText testID={dataTestId} style={style} onPress={focusField} suppressHighlighting>
      {children}
      {required ? <RNText style={{ color: errorTextInk(theme) }}>{' *'}</RNText> : null}
    </RNText>
  );
}

/** The box a control and its message share. `error` draws nothing here, as on the web. */
export function FormControl({ fullWidth = true, children, dataTestId }: FormControlProps): React.JSX.Element {
  return (
    <FieldFocusProvider>
      <ShrinkingBox testID={dataTestId} fullWidth={fullWidth}>
        {children}
      </ShrinkingBox>
    </FieldFocusProvider>
  );
}

/** A field whose `aria-describedby` holds this `id` reads it as its hint. */
export function FormMessage({ error, children, dataTestId, id }: FormMessageProps): React.JSX.Element {
  const theme = useUiTheme();
  useFieldMessage(id, textContent(children));
  const style: TextStyle = {
    color: error ? errorTextInk(theme) : theme.palette.text.secondary,
    fontFamily: theme.typography.fontFamily,
    fontSize: FORM_MESSAGE_FONT_SIZE,
    lineHeight: FORM_MESSAGE_FONT_SIZE * FORM_LINE_HEIGHT,
    marginTop: theme.spacing(FORM_TEXT_GAP),
  };
  return (
    <RNText id={id} testID={dataTestId} style={style}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  shrinking: {
    flexShrink: 1,
  },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
