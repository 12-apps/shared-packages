import type { DrawnCard } from './Card.gradient.cases';
import { UiThemeContext } from '../../../../provider/ui-theme-context';
import { Card } from '../Card';
import { cardLook } from '../Card.look.native';

export const NATIVE_CARD: DrawnCard = {
  name: 'native',
  boxed: (theme, children) => (
    <UiThemeContext.Provider value={theme}>
      <Card variant="gradient" interactive dataTestId="gradient">{children}</Card>
    </UiThemeContext.Provider>
  ),
  stopsOf: (card, theme, state) => {
    const look = cardLook(theme, { variant: 'gradient', interactive: true, glow: false, pulse: false, loading: false, borderRadius: 'md' });
    return state === 'rest' ? [getComputedStyle(card).backgroundColor] : [look.pressed.backgroundColor as string];
  },
};
