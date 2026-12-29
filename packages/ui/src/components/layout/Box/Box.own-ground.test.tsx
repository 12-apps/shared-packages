import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import * as React from 'react';
import { afterEach } from 'vitest';

import { ownGroundCases } from './__tests__/Box.own-ground.cases';
import { clearStyles, FreshStyles } from './__tests__/FreshStyles';
import { OWN_PAPERS } from './__tests__/own-papers';
import { Box } from './Box';
import { ThemeProvider, createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Chart } from '../../data-display/Chart/Chart';
import { EmptyState } from '../../data-display/EmptyState/EmptyState';
import { Progress } from '../../data-display/Progress/Progress';
import { FormLabel, FormMessage } from '../../form/Form/Form';
import { Input } from '../../form/Input/Input';
import { Menubar } from '../../form/Menubar/Menubar';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup';
import { Textarea } from '../../form/Textarea/Textarea';
import { Breadcrumbs } from '../../navigation/Breadcrumbs/Breadcrumbs';
import { Tabs } from '../../navigation/Tabs/Tabs';
import { Code } from '../../typography/Code/Code';
import { Text } from '../../typography/Text/Text';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep';
import { Card } from '../Card/Card';

const OPTIONS = [{ value: 'a', label: 'First', description: 'One' }, { value: 'b', label: 'Second', description: 'Two' }];
const STEPS = [{ id: 'a', title: 'Placed', status: 'current' as const, description: 'By phone' }, { id: 'b', title: 'Paid', status: 'pending' as const, description: 'By card' }];

const TABS = [{ id: 'a', label: 'First', content: 'One' }, { id: 'b', label: 'Second', content: 'Two' }];

afterEach(clearStyles);

ownGroundCases({
  name: 'web',
  boxed: (theme, children, fill) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        {/* The page's body ink, which MUI's baseline gives the document. */}
        <div style={{ color: theme.palette.text.primary }}>
          <Box {...fill} dataTestId="box">{children}</Box>
        </div>
      </ThemeProvider>
    </FreshStyles>
  ),
  parts: {
    ...OWN_PAPERS,
    "a host's own Paper": { part: <Paper><Typography color="text.primary">Host</Typography><Typography color="text.secondary">Quiet</Typography></Paper> },
    'words with no ink of their own on a Paper': { part: <Paper>Plain</Paper> },
    'words with no ink of their own in a Card': { part: <Card>Plain</Card> },
    'words with no ink of their own on a Box of paper': { part: <Box bg="paper">Plain</Box> },
    'the opaque Menubar': { part: <Menubar logo={<Text color="secondary">Logo</Text>} endContent="End" items={[{ id: 'a', label: 'File' }]} ariaLabel="Menu" /> },
    'the minimal Menubar': { part: <Menubar variant="minimal" logo="Logo" items={[{ id: 'a', label: 'File' }]} ariaLabel="Menu" /> },
    'the elevated Menubar': { part: <Menubar variant="elevated" logo="Logo" items={[{ id: 'a', label: 'File' }]} ariaLabel="Menu" /> },
    'the bordered Menubar': { part: <Menubar variant="bordered" logo="Logo" items={[{ id: 'a', label: 'File' }]} ariaLabel="Menu" /> },
    'the glass Menubar': { part: <Menubar variant="glass" glass orientation="vertical" logo="Logo" items={[]} ariaLabel="Menu" /> },
    'the transparent Menubar': { part: <Menubar transparent logo="Logo" items={[]} ariaLabel="Menu" /> },
    'Input with a floating label': { part: <Input label="Name" floating value="Typed" onChange={() => undefined} /> },
    'WorkflowStep, a step that waits,': { part: <WorkflowStep steps={STEPS} currentStep={0} /> },
    'the glass Chart': { part: <Chart variant="glass" glass title="Sales" subtitle="By day" data={[]} /> },
    'the glass Textarea': { part: <Textarea glass label="Note" value="Typed" onChange={() => undefined} /> },
    'RadioGroup with a glass label': { part: <RadioGroup glassLabel label="Pick" value="a" options={OPTIONS} /> },
    'RadioGroup, pills,': { part: <RadioGroup variant="buttons" value="a" options={OPTIONS} /> },
    'RadioGroup, glass pills,': { part: <RadioGroup variant="buttons" glass value="a" options={OPTIONS} /> },
    'RadioGroup, segments,': { part: <RadioGroup variant="segments" value="a" options={OPTIONS} /> },
    'RadioGroup, glass segments,': { part: <RadioGroup variant="segments" glass value="a" options={OPTIONS} /> },
    'RadioGroup, glass cards,': { part: <RadioGroup variant="cards" glass value="a" options={OPTIONS} /> },
  },
  onTheFill: {
    'words with no ink of their own': <p>Plain</p>,
    'Input, label and helper,': <Input label="Name" helperText="As on the card" value="Typed" onChange={() => undefined} />,
    'Form label and message': <><FormLabel>Name</FormLabel><FormMessage>As on the card</FormMessage></>,
    Tabs: <Tabs closeTabLabel="Close" items={TABS} value="a" onChange={() => undefined} />,
    'underlined Tabs': <Tabs closeTabLabel="Close" variant="underline" items={TABS} value="a" onChange={() => undefined} />,
    'pill Tabs': <Tabs closeTabLabel="Close" variant="pills" items={TABS} value="a" onChange={() => undefined} />,
    Breadcrumbs: <Breadcrumbs copy={{ showMore: 'More', moreItems: 'More items' }} items={[{ label: 'Home', href: '#' }, { label: 'Orders', href: '#' }, { label: 'Late', active: true }]} />,
    'a Progress label': <><Progress value={40} showLabel /><Progress variant="circular" value={40} showLabel /></>,
    EmptyState: <EmptyState title="Nothing yet" description="Come back later" />,
    'inline Code': <Code>const</Code>,
    'a glass Card': <Card variant="glass"><Text>Loud</Text><Text color="secondary">Quiet</Text></Card>,
    'the glass Chart': <Chart variant="glass" glass title="Sales" subtitle="By day" data={[]} />,
    'RadioGroup, pills,': <RadioGroup variant="buttons" value="a" options={OPTIONS} />,
    'RadioGroup, segments,': <RadioGroup variant="segments" value="a" options={OPTIONS} />,
    'RadioGroup, glass segments,': <RadioGroup variant="segments" glass value="a" options={OPTIONS} />,
  },
});
