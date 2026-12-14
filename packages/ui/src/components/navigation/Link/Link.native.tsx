import * as React from 'react';
import { Text as RNText, type GestureResponderEvent } from 'react-native';

import { useOpenLink } from './Link.open.native';
import type { LinkProps } from './Link.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native `Link`: text in the brand colour, announced as a link, that opens
 * its destination through the host's navigator (`LinkPortProvider`), or the
 * OS when it is `external` or no navigator is given. It is a `Text`, so it can
 * sit inside a sentence.
 */
export const Link = React.forwardRef<RNText, LinkProps>(function Link(
  { to, external = false, replace = false, underline = 'hover', dataTestId, onPress, style, children, ...rest },
  ref,
) {
  const theme = useUiTheme();
  const open = useOpenLink();

  const press = (event: GestureResponderEvent) => {
    onPress?.(event);
    open(to, { external, replace });
  };

  return (
    <RNText
      ref={ref}
      role="link"
      testID={dataTestId}
      onPress={press}
      style={[
        {
          color: theme.palette.primary.main,
          fontFamily: theme.typography.fontFamily,
          textDecorationLine: underline === 'always' ? 'underline' : 'none',
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
});

Link.displayName = 'Link';
