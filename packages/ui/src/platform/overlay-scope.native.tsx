import * as React from 'react';

import { FormScopeProvider, useFormScope } from './form-scope.native';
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
 * it any more: no pull refreshes that page, no field here scrolls it, and, where
 * the web's overlay is in a portal, no button here sends a form of that page.
 */
export function OverlayScope({ when, inPage = false, children }: OverlayScopeProps): React.JSX.Element {
  const form = useFormScope();
  const over = when ?? true;
  return (
    <NoRefreshScope when={when}>
      <FormScopeProvider value={over && !inPage ? null : form}>
        <NoScrollScope when={over}>{children}</NoScrollScope>
      </FormScopeProvider>
    </NoRefreshScope>
  );
}
