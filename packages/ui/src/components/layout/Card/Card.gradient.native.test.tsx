import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card, CardContent, CardHeader } from './Card';
import { BUTTON_COLORS, gradientCardCases, SEE_THROUGH } from './__tests__/Card.gradient.cases';
import { Icon } from '../../../icons/Icon';
import { cardGround, insideCard } from './Card.helpers';
import { cardLook, cardRun } from './Card.look.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { READS_FOR_SURE } from '../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert';
import type { ButtonVariant } from '../../form/Button/Button.base';
import { Button, paintFor } from '../../form/Button/Button.native';
import { Calendar } from '../../form/Calendar/Calendar';
import { Textarea } from '../../form/Textarea/Textarea';
import { Link } from '../../navigation/Link/Link';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { Code } from '../../typography/Code/Code';
import { HERE } from '../../typography/__tests__/family-ink.cases';
import { Heading } from '../../typography/Heading/Heading';
import { Paragraph } from '../../typography/Paragraph/Paragraph';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;

/** The theme inside the Card, as `Card.native.tsx` hands it down. */
const insideOf = (theme: UiTheme): UiTheme => insideCard(theme, cardGround({ variant: 'gradient' }), cardRun(theme));

const colorOf = (color: unknown): string | undefined => (typeof color === 'string' && color !== 'transparent' ? color : undefined);

gradientCardCases({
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
  words: (
    <>
      <CardHeader title="Title" subtitle="Subtitle" />
      <CardContent>Body</CardContent>
      <Heading level={3}>Heading</Heading>
      <Paragraph>Paragraph</Paragraph>
      <NavigationProvider binding={HERE}><Link to="/a">Link</Link></NavigationProvider>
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
  buttonOf: (card, id, theme, state) => {
    const [variant, color] = id.split('-') as [ButtonVariant, (typeof BUTTON_COLORS)[number]];
    const { container, pressed, label } = paintFor(insideOf(theme), variant, color, theme.palette[color], false);
    // What is painted at rest is what the DOM carries: the calculated look is only trusted for the press, which jsdom cannot hold.
    const drawn = getComputedStyle(card.querySelector(`[data-testid="${id}"]`) as Element);
    if (container.backgroundColor !== 'transparent') expect(drawn.backgroundColor.replace(/\s/g, '')).toBe((container.backgroundColor as string).replace(/\s/g, ''));
    const painted = state === 'rest' ? container : { ...container, ...pressed };
    return { ink: label.color as string, edge: colorOf(painted.borderColor), wash: colorOf(painted.backgroundColor) };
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

describe('two colours of a gradient Card that read low on native (FUT-8193)', () => {
  it('draws an outline danger Button by night at the 7 the theme declares, at rest and pressed', () => {
    const theme = createUiTheme({ mode: 'dark', contrast: { text: 7 } });
    const { container, pressed, label } = paintFor(insideOf(theme), 'outline', 'danger', theme.palette.danger, false);
    const run = cardRun(theme);
    for (const [ground, paint] of [[run.rest[0], container], [run.lifted[0], { ...container, ...pressed }]] as const) {
      const under = [paint.backgroundColor as string].reduce<string>((below, wash) => (decomposeColor(wash).values[3] === 0 ? below : blend(below, alpha(wash, 1), decomposeColor(wash).values[3] ?? 1)), ground as string);
      expect(exactSeen(label.color as string, under) * READS_FOR_SURE).toBeGreaterThanOrEqual(7);
    }
  });

  it('writes the page\'s ink on a gradient Card with an accent, which paints paper', () => {
    const theme = createUiTheme({ mode: 'light', palette: { primary: '#1b2a4a' } });
    render(<UiThemeContext.Provider value={theme}><Card variant="gradient" accent="error">Words</Card></UiThemeContext.Provider>);
    expect(exactSeen(getComputedStyle(screen.getByText('Words')).color, theme.palette.background.paper)).toBeGreaterThanOrEqual(7);
  });
});
