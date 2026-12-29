import * as React from 'react';

import { Card, CardContent, CardHeader } from './Card';
import { BUTTON_COLORS, gradientCardCases, SEE_THROUGH } from './__tests__/Card.gradient.cases';
import { Icon } from '../../../icons/Icon';
import { ThemeProvider, createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Alert } from '../../data-display/Alert/Alert';
import { Button } from '../../form/Button/Button';
import { Calendar } from '../../form/Calendar/Calendar';
import { Textarea } from '../../form/Textarea/Textarea';
import { Link } from '../../navigation/Link/Link';
import { Code } from '../../typography/Code/Code';
import { Heading } from '../../typography/Heading/Heading';
import { Paragraph } from '../../typography/Paragraph/Paragraph';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;

type State = 'rest' | 'pressed';

const sheets = new WeakSet<Element>();
const written: Record<State, Map<string, Record<string, string>>> = { rest: new Map(), pressed: new Map() };

/** What the sheet writes for `element` itself, or under a pointer. */
const ruleOf = (element: Element, state: State): Record<string, string> => {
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

gradientCardCases({
  name: 'web',
  boxed: (theme, children) => (
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
      <Card variant="gradient" interactive dataTestId="gradient">{children}</Card>
    </ThemeProvider>
  ),
  stopsOf: (card, _theme, state) => stopsIn(ruleOf(card, state).background ?? ''),
  words: (
    <>
      <CardHeader title="Title" subtitle="Subtitle" />
      <CardContent>Body</CardContent>
      <Heading level={3}>Heading</Heading>
      <Paragraph>Paragraph</Paragraph>
      <Link to="/a">Link</Link>
      <Text>Plain</Text>
      <Text color="secondary">Second</Text>
      <Text variant="caption" ink="muted">Quiet</Text>
      {ROLES.map((role) => <React.Fragment key={role}><Text color={role} ink="main">{role}</Text><Paragraph color={role}>{`p ${role}`}</Paragraph><Heading level={4} color={role}>{`h ${role}`}</Heading><Text color={role} ink="onFill">{`fill ${role}`}</Text><Text color={role} ink="onSolid">{`solid ${role}`}</Text></React.Fragment>)}
    </>
  ),
  wordCount: 44,
  icons: <>{[undefined, ...ROLES].map((role) => <Icon key={role ?? 'none'} name="ArrowBack" color={role} />)}</>,
  iconCount: 8,
  buttons: () => <>{SEE_THROUGH.flatMap((variant) => BUTTON_COLORS.map((color) => <Button key={`${variant}-${color}`} variant={variant} color={color} dataTestId={`${variant}-${color}`}>go</Button>))}</>,
  buttonOf: (card, id, _theme, state) => {
    const button = card.querySelector(`[data-testid="${id}"]`) as Element;
    const rest = ruleOf(button, 'rest');
    const rule = state === 'rest' ? rest : { ...rest, ...ruleOf(button, 'pressed') };
    const lined = rest.border !== undefined && !/^(0|none)/.test(rest.border);
    return { ink: rule.color ?? '', edge: lined ? rule['border-color'] : undefined, wash: rule['background-color'] };
  },
  papers: {
    'Box paper': <Box bg="paper"><Text>Inside</Text><Text color="secondary">Quieter</Text><Text color="primary" ink="main">Brand</Text><Button variant="outline" color="danger">Off</Button></Box>,
    'plain Card': <Card><CardHeader title="Title" subtitle="Subtitle" /><Text color="danger" ink="main">Inside</Text></Card>,
    Alert: <Alert title="Note" description="Its own ground" animate={false} />,
    Calendar: <Calendar ariaLabel="Dates" />,
    Code: <Code variant="block">const a = 1;</Code>,
    Textarea: <Textarea value="Typed" onChange={() => undefined} />,
  },
});
