import * as React from 'react';

import { FormScopeProvider, useFormScope } from './form-scope.native';
import { HolderTypeContext } from './holder-type.native';
import { NoRefreshScope } from './refresh-scope.native';
import { NoScrollScope } from './scroll-scope.native';

interface OverlayScopeProps {
  /** For a piece that is an overlay only at times. Left out, it always is one. */
  when?: boolean;
  /** The web draws it in the page all the same, not in a portal: a form around it is still its form. */
  inPage?: boolean;
  children: React.ReactNode;
}

/**
 * What an overlay draws a caller's content in. The page behind it is not around
 * it any more: no pull refreshes that page and no field here scrolls it. Where
 * the web's overlay is in a portal, no button here sends a form of that page,
 * and no words here take the type of the box the overlay was opened in.
 */
export function OverlayScope({ when, inPage = false, children }: OverlayScopeProps): React.JSX.Element {
  const form = useFormScope();
  const holder = React.useContext(HolderTypeContext);
  const over = when ?? true;
  const elsewhere = over && !inPage;
  return (
    <NoRefreshScope when={when}>
      <FormScopeProvider value={elsewhere ? null : form}>
        <HolderTypeContext.Provider value={elsewhere ? null : holder}>
          <NoScrollScope when={over}>{children}</NoScrollScope>
        </HolderTypeContext.Provider>
      </FormScopeProvider>
    </NoRefreshScope>
  );
}
