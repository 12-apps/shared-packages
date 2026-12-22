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
import type { InlineLevel } from '../../../platform/inline-level';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * Whether a field is drawn by a child of an inline form that shares its line
 * (`<Campo>Nome</Campo>`, which holds words): the field asks for a whole one
 * itself. A field deeper down is laid out by the box that holds it.
 */
const InlineFormContext = React.createContext(false);

/** What a child may say about its share of a line (as `style`, or as a `Box`'s own props), and what says how it is laid out. */
interface InlineChild {
  style?: StyleProp<ViewStyle>;
  flex?: number;
  grow?: number;
  basis?: number | string;
  position?: string;
  children?: React.ReactNode;
}

const NO_SHARE = { flex: undefined, grow: undefined, basis: undefined } as const;

const isAsked = (share: unknown): boolean => share !== undefined;

/** A child's own `style`, or nothing where only a `Pressable` can read it: there it may be a function. */
const styleOf = ({ style }: InlineChild): ViewStyle =>
  typeof style === 'function' ? {} : (StyleSheet.flatten(style) ?? {});

/** A child's `style` without its share of a line, or nothing when it names none. */
function styleWithoutShare(props: InlineChild): ViewStyle | undefined {
  const { flex, flexGrow, flexShrink: _shrink, flexBasis, ...rest } = styleOf(props);
  return [flex, flexGrow, flexBasis].some(isAsked) ? rest : undefined;
}

/** Whether a child holds words, as a button, a chip or a link does; the space JSX keeps between two elements is none. */
const holdsWords = ({ children }: InlineChild): boolean =>
  [children].flat(Infinity).some((node) => typeof node === 'number' || (typeof node === 'string' && node.trim() !== ''));

/** A provider, a Suspense or a Fragment, which draws nothing of its own. Its `$$typeof` is how React tells a provider. */
const isSeenThrough = (type: unknown): boolean =>
  typeof type === 'symbol' ||
  (type as { $$typeof?: symbol }).$$typeof === (InlineFormContext.Provider as unknown as { $$typeof: symbol }).$$typeof;

/**
 * Whether a child shares its line with the next, as an inline box does on the
 * web. The library's own controls say so themselves (`inlineLevel`). What a
 * component of the caller's draws cannot be seen from here: it shares its line
 * only when it holds words, as a button does, because one that draws a box of
 * fields is only as wide as their labels when it shares.
 */
function sharesLine({ type, props }: React.ReactElement<InlineChild>): boolean {
  // Out of the flow there is no line to take.
  if (props.position === 'absolute' || styleOf(props).position === 'absolute') return true;
  if ([props.flex, props.grow, props.basis].some(isAsked)) return false;
  if (isSeenThrough(type)) {
    return React.Children.toArray(props.children).every((held) => React.isValidElement<InlineChild>(held) && sharesLine(held));
  }
  const { inlineLevel = holdsWords(props) } = type as InlineLevel;
  return typeof inlineLevel === 'function' ? inlineLevel({ ...props }) : inlineLevel;
}

/**
 * One child of an inline form. The web's inline form is a block, where a share
 * of a line (`flex: 1`) means nothing; here the children are flex items, and
 * one that starts from a basis of 0 is left no width beside a full-width one.
 * So the share is taken off, and what the web gives a line takes a whole one.
 * The line is a column: a share left on the child would be one of its height.
 */
function inlineItem(child: React.ReactNode, key: string): React.ReactNode {
  if (!React.isValidElement<InlineChild>(child)) return child;
  const own = styleWithoutShare(child.props);
  const styled = own ? { style: own } : {};
  if (sharesLine(child)) {
    return (
      <InlineFormContext.Provider key={key} value>
        {React.cloneElement(child, styled)}
      </InlineFormContext.Provider>
    );
  }
  return (
    <View key={key} style={styles.line}>
      {React.cloneElement(child, { ...NO_SHARE, ...styled })}
    </View>
  );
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
          <InlineFormContext.Provider value={false}>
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
  // Static, so what a container places over the form is still placed against the form.
  line: {
    width: '100%',
    position: 'static',
  },
  shrinking: {
    flexShrink: 1,
  },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
