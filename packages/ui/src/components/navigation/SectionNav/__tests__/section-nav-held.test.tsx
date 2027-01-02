/** The web `SectionNav` under a press and under the keyboard's focus: MUI's ripple takes no word of the create button, or of the menu it opens, under the theme's number (FUT-8241). */
import { useEffect, useRef } from 'react';

import { rail } from './section-nav-menus.cases';
import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';

/** The rail with its create menu open. */
function Opened(): React.ReactElement {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => void root.current?.querySelector('[data-testid="section-nav-primary"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })), []);
  return <div ref={root}>{rail({ more: undefined })}</div>;
}

readsWhileHeld({ 'create button': rail({ more: undefined }), 'compact create button': rail({ more: undefined, compact: true }), 'open menu': <Opened /> });
