/** The native surfaces, for the cases both renderers run ({@link Shell}). */
import { fireEvent } from '@testing-library/react';

import type { Shell } from './contrast-grid';
import { Box } from '../../components/layout/Box/Box.native';
import { Card } from '../../components/layout/Card/Card.native';
import { Drawer } from '../../components/layout/Drawer/Drawer.native';
import { Panel } from '../../components/layout/Panel/Panel.native';
import type { NavigationBinding } from '../../components/navigation/Link/Link.base';
import { NavigationProvider } from '../../components/navigation/Link/navigation-context';
import { UiProvider } from '../../provider/UiProvider.native';

/** A router that goes nowhere: a native link asks for one. */
const NOWHERE: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to) => (typeof to === 'string' ? to : '/'),
};

export const nativeShell: Shell = {
  wrap: (theme, children) => (
    <UiProvider theme={theme}>
      <NavigationProvider binding={NOWHERE}>{children}</NavigationProvider>
    </UiProvider>
  ),
  places: {
    page: (children) => <div>{children}</div>,
    card: (children) => <Card>{children}</Card>,
    drawer: (children) => <Drawer open onClose={() => undefined}>{children}</Drawer>,
    panel: (children) => <Panel title="Panel">{children}</Panel>,
    'filled Box': (children) => <Box bg="primary">{children}</Box>,
    'tinted Box': (children) => <Box tint={{ color: 'primary', alpha: 0.12 }}>{children}</Box>,
    'danger Box': (children) => <Box bg="danger">{children}</Box>,
    'danger tint Box': (children) => <Box tint={{ color: 'danger', alpha: 0.12 }}>{children}</Box>,
  },
  enter: (state, root) => {
    for (const part of root.querySelectorAll('[role], [tabindex]')) {
      if (state === 'hover') {
        fireEvent.pointerEnter(part);
        fireEvent.mouseEnter(part);
      }
      // eslint-disable-next-line test-flakiness/no-focus-check -- the event that draws the focused look, not where the focus is.
      else if (state === 'focus-visible') fireEvent.focus(part);
      // The key a screen reader or a keyboard presses with: a finger presses one part at a time, and only after a while.
      else fireEvent.keyDown(part, { key: 'Enter' });
    }
  },
};
