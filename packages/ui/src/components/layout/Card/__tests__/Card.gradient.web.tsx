import type { DrawnCard } from './Card.gradient.cases';
import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { Card } from '../Card';

type State = 'rest' | 'pressed';

const sheets = new WeakSet<Element>();
const written: Record<State, Map<string, Record<string, string>>> = { rest: new Map(), pressed: new Map() };

/** What the sheet writes for `element` itself, or under a pointer. */
export const ruleOf = (element: Element, state: State): Record<string, string> => {
  for (const sheet of document.querySelectorAll('style')) {
    if (sheets.has(sheet)) continue;
    sheets.add(sheet);
    for (const [, name = '', hover, body = ''] of (sheet.textContent ?? '').matchAll(/\.(css-[\w-]+)(:hover)?\{([^}]*)\}/g)) {
      const rules = written[hover ? 'pressed' : 'rest'];
      rules.set(name, { ...rules.get(name), ...Object.fromEntries([...body.matchAll(/([\w-]+):([^;]+);/g)].map(([, key, value]) => [key, value])) });
    }
  }
  return Object.assign({}, ...[...element.classList].map((name) => written[state].get(name))) as Record<string, string>;
};

const stopsIn = (background: string): string[] => background.match(/#[\da-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)/gi) ?? [];

export const WEB_CARD: DrawnCard = {
  name: 'web',
  boxed: (theme, children) => (
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
      <Card variant="gradient" interactive dataTestId="gradient">{children}</Card>
    </ThemeProvider>
  ),
  stopsOf: (card, _theme, state) => stopsIn(ruleOf(card, state).background ?? ''),
};
