/** The native surfaces, for the cases both renderers run ({@link Shell}). */
import { act, fireEvent } from '@testing-library/react';

import type { Shell } from './contrast-grid';
import type { State } from './painted-words';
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

/** The keyboard's focus on one part. jsdom matches no `:focus-visible` on a focus it did not give, which is what the renderer asks. */
const focusByKeyboard = (part: Element): void => {
  const own = part.matches.bind(part);
  part.matches = (selector) => selector === ':focus-visible' || own(selector);
  // eslint-disable-next-line test-flakiness/no-focus-check -- the event that draws the focused look, not where the focus is.
  fireEvent.focus(part);
  Reflect.deleteProperty(part, 'matches');
};

const enterPart = (state: State, part: Element): void => {
  if (state === 'hover') {
    fireEvent.pointerEnter(part);
    fireEvent.mouseEnter(part);
  } else if (state === 'focus-visible') focusByKeyboard(part);
  else {
    fireEvent.blur(part);
    // The key a screen reader or a keyboard presses with: a finger presses one part at a time, and only after a while.
    fireEvent.keyDown(part, { key: 'Enter' });
  }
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
  // One act for the whole page: each event alone would draw it again.
  enter: (state, root) =>
    act(() => {
      for (const part of root.querySelectorAll('[role], [tabindex]')) enterPart(state, part);
    }),
};
