import * as React from 'react';
import { Pressable, type GestureResponderEvent, type View } from 'react-native';

import type { BoxButtonProps } from './BoxButton.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';
import { FormSubmitContext } from '../BoxForm/BoxForm.submit.native';

/**
 * A button unless the caller says otherwise, by either name. React Native
 * reads `role` over `accessibilityRole`, so the default steps aside for both;
 * one passed as `undefined` says nothing, as on the web.
 */
const roleProps = ({ role, accessibilityRole }: Pick<BoxButtonProps, 'role' | 'accessibilityRole'>): object => {
  if (role !== undefined) return { role };
  return accessibilityRole === undefined ? { role: 'button' } : { accessibilityRole };
};

/** Bare text in the body ink of what the button paints under it. */
function Words({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { text } = useUiTheme().palette;
  return <>{renderTextChildren(children, { color: text.primary })}</>;
}

/**
 * The native `BoxButton`: a `Pressable` laid out with `Box`'s resolver, with
 * no look of its own, pressed or not, but a readable ink: a device inherits no
 * colour, so bare text takes the theme's, not React Native's fixed black.
 */
export const BoxButton = React.forwardRef<View, BoxButtonProps>(({ children, style: own, type, ...props }, ref) => {
  const { style, rest, common, inert, ground } = useFixedElement(props);
  const { role, accessibilityRole, disabled, onClick, onPress, 'aria-pressed': pressed, 'aria-selected': selected = pressed, ...others } = rest;
  const submit = React.useContext(FormSubmitContext);
  const press = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
    // The field, not `isDefaultPrevented()`: react-native-web's key press hands over the browser's own event.
    if (type !== 'button' && !event.defaultPrevented) submit?.(event);
  };
  const off = disabled === true || inert;
  return (
    <OnPageTheme {...ground}>
      <Pressable
        ref={ref}
        {...roleProps({ role, accessibilityRole })}
        {...common}
        {...(selected === undefined ? {} : { 'aria-selected': selected })}
        {...(off ? { 'aria-disabled': true } : {})}
        {...deviceProps({ 'aria-pressed': pressed, ...others })}
        disabled={off}
        onPress={press}
        style={[style, own]}
      >
        <Words>{children}</Words>
      </Pressable>
    </OnPageTheme>
  );
});

BoxButton.displayName = 'BoxButton';
(BoxButton as RowReadable).rowReadable = true;
(BoxButton as InlineLevel).inlineLevel = (props) => sharesLine(props, true);
