import * as React from 'react';

import { Card, CardContent, CardHeader } from './Card';
import { BUTTON_COLORS, gradientCardCases, SEE_THROUGH } from './__tests__/Card.gradient.cases';
import { ruleOf, WEB_CARD } from './__tests__/Card.gradient.web';
import { Icon } from '../../../icons/Icon';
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

gradientCardCases({
  ...WEB_CARD,
  words: (
    <>
      <CardHeader title="Title" subtitle="Subtitle" />
      <CardContent>Body</CardContent>
      <Heading level="h3">Heading</Heading>
      <Paragraph>Paragraph</Paragraph>
      <Link to="/a">Link</Link>
      <Text>Plain</Text>
      <Text color="secondary">Second</Text>
      <Text variant="caption" ink="onTint">Quiet</Text>
      {ROLES.map((role) => <React.Fragment key={role}><Text color={role} ink="main">{role}</Text><Paragraph color={role}>{`p ${role}`}</Paragraph><Heading level="h4" color={role}>{`h ${role}`}</Heading><Text color={role} ink="onFill">{`fill ${role}`}</Text><Text color={role} ink="onSolid">{`solid ${role}`}</Text></React.Fragment>)}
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
