import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../../tokens/theme';
import { Link, type NavigationBinding, NavigationProvider } from '../../../navigation/Link/index.native';
import { Heading } from '../../../typography/Heading/Heading.native';
import { Paragraph } from '../../../typography/Paragraph/Paragraph.native';
import { cardGradient } from '../Card.gradient';
import { Card } from '../Card.native';

afterEach(cleanup);

const router: NavigationBinding = { useNavigate: () => () => undefined, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), useHref: (to) => String(to) };

const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger'] as const;

/** A role's word is calculated on the Card's stops, whatever theme its component hands the calculation (FUT-8028). */
describe.each(['light', 'dark'] as const)('role-coloured words in a clickable gradient Card, %s (native)', (mode) => {
  const theme = createUiTheme({ mode });
  const { rest, hover } = cardGradient(theme, [theme.palette.primary], true);

  it.each(COLORS)('Paragraph and Heading in %s', (color) => {
    render(
      <UiProvider theme={theme}>
        <Card variant="gradient" interactive>
          <Paragraph color={color}>parágrafo</Paragraph>
          <Heading color={color}>título</Heading>
        </Card>
      </UiProvider>,
    );
    for (const word of ['parágrafo', 'título']) {
      for (const stop of [...rest, ...hover]) expect(exactSeen(screen.getByText(word).style.color, stop), word).toBeGreaterThanOrEqual(theme.contrast.text);
    }
  });

  it('Link', () => {
    render(<UiProvider theme={theme}><NavigationProvider binding={router}><Card variant="gradient" interactive><Link to="/a">ver</Link></Card></NavigationProvider></UiProvider>);
    for (const stop of [...rest, ...hover]) expect(exactSeen(screen.getByText('ver').style.color, stop)).toBeGreaterThanOrEqual(theme.contrast.text);
  });
});
