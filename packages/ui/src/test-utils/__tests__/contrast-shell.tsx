/** The web's own surfaces, for the cases both renderers run ({@link Shell}). */
import type { Shell } from './contrast-grid';
import { ForgetsItsRules } from '../../components/form/Button/__tests__/button-css';
import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import { Drawer } from '../../components/layout/Drawer/Drawer';
import { Panel } from '../../components/layout/Panel/Panel';
import { UiProvider } from '../../provider/UiProvider';

export const webShell: Shell = {
  wrap: (theme, children) => (
    <UiProvider theme={theme}>
      <ForgetsItsRules />
      {children}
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
  enter: () => undefined,
};
