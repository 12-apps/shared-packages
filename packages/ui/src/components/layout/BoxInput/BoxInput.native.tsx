import * as React from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import type { BoxInputProps } from './BoxInput.types.native';
import { webAria, webDisabled } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { textChangeHandler } from '../../../platform/text-change.native';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldValueRead, typeProps } from '../../form/Input/Input.native';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';

/** The field, inked by the theme it stands in: on a paper `BoxInput` lays it is the page's again. */
const InkedInput = React.forwardRef<TextInput, TextInputProps>(({ style, ...props }, ref) => {
  const { text } = useUiTheme().palette;
  return <TextInput ref={ref} placeholderTextColor={text.secondary} {...props} style={[{ color: text.primary }, style]} />;
});
InkedInput.displayName = 'InkedInput';

/**
 * The native `BoxInput`: a `TextInput` laid out with `Box`'s resolver, with no
 * look of its own but a readable ink. A device inherits no colour, so the text
 * takes the theme's, as `Text` does, not React Native's fixed black, and the
 * page's where the field lays a paper of its own (`bg="paper"`). `type` picks
 * the keyboard and the secure entry, as `Input` does; the caller's own
 * `inputMode` wins. It keeps the focus on Enter, as an `<input>` does.
 */
export const BoxInput = React.forwardRef<TextInput, BoxInputProps>(({ style: own, type, ...props }, ref) => {
  const { style, rest, common, inert, ground } = useFixedElement(props);
  const { disabled, required, onChange, editable = true, ...others } = rest;
  const off = disabled === true || inert;
  return (
    <OnPageTheme paper={ground.paper}>
      <InkedInput
        ref={ref}
        {...common}
        {...typeProps(type)}
        {...(off ? { 'aria-disabled': true } : {})}
        {...deviceProps({ ...webAria({ 'aria-required': required }), ...others })}
        {...deviceProps(webDisabled(off))}
        blurOnSubmit={others.blurOnSubmit ?? false}
        editable={editable && !off}
        onChange={textChangeHandler(onChange)}
        style={[style, own]}
      />
    </OnPageTheme>
  );
});

(BoxInput as KeepsTouch).keepsItsTouch = true;
BoxInput.displayName = 'BoxInput';
(BoxInput as NoPressRuled<BoxInputProps>).readsWhenOffAs = fieldValueRead;
(BoxInput as RowReadable).rowReadable = true;
(BoxInput as InlineLevel).inlineLevel = (props) => sharesLine(props, true);
