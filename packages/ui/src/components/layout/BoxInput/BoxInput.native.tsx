import * as React from 'react';
import { TextInput } from 'react-native';

import type { BoxInputProps } from './BoxInput.types.native';
import { webAria, webDisabled } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { textChangeHandler } from '../../../platform/text-change.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { wordHere } from '../../../tokens/words-on-fill';
import { fieldValueRead, typeProps } from '../../form/Input/Input.native';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';

/**
 * The native `BoxInput`: a `TextInput` laid out with `Box`'s resolver, with no
 * look of its own but a readable ink. A device inherits no colour, so the text
 * takes the theme's, as `Text` does, not React Native's fixed black. `type`
 * picks the keyboard and the secure entry, as `Input` does; the caller's own
 * `inputMode` wins. It keeps the focus on Enter, as an `<input>` does. With no
 * `bg` of its own its words are held on the filled `Box` around, as a
 * `Paragraph`'s are; on its own `bg` they are the theme's.
 */
export const BoxInput = React.forwardRef<TextInput, BoxInputProps>(({ style: own, type, ...props }, ref) => {
  const theme = useUiTheme();
  const { style, rest, common, inert } = useFixedElement(props);
  const { disabled, required, onChange, editable = true, ...others } = rest;
  const off = disabled === true || inert;
  const wordOf = (ink: 'primary' | 'secondary') => (off || props.bg ? theme.palette.text[ink] : wordHere(theme, ink));
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={wordOf('secondary')}
      {...common}
      {...typeProps(type)}
      {...(off ? { 'aria-disabled': true } : {})}
      {...deviceProps({ ...webAria({ 'aria-required': required }), ...others })}
      {...deviceProps(webDisabled(off))}
      blurOnSubmit={others.blurOnSubmit ?? false}
      editable={editable && !off}
      onChange={textChangeHandler(onChange)}
      style={[{ color: wordOf('primary') }, style, own]}
    />
  );
});

(BoxInput as KeepsTouch).keepsItsTouch = true;
(BoxInput as NoPressRuled<BoxInputProps>).coveredWhenOffWith = () => true;
BoxInput.displayName = 'BoxInput';
(BoxInput as NoPressRuled<BoxInputProps>).readsWhenOffAs = fieldValueRead;
(BoxInput as RowReadable).rowReadable = true;
(BoxInput as InlineLevel).inlineLevel = (props) => sharesLine(props, true);
