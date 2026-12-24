import * as React from 'react';

import { Text } from './Text.native';
import { OnFill } from '../../../provider/OnFill.native';

/**
 * A library `Text` handed to a filled Button or Badge writes in the fill's ink, as the
 * web's inherits it (FUT-8028). Only the `Text` itself: a context round everything the
 * host puts there would reach into whatever it opens, a dialog or a menu.
 */
export const textOnFill =
  (ink: string) =>
  (child: React.ReactNode): React.ReactNode =>
    React.isValidElement(child) && child.type === Text ? (
      <OnFill key={child.key} ink={ink}>
        {child}
      </OnFill>
    ) : (
      child
    );
