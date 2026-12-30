import * as React from 'react';
import { afterEach } from 'vitest';

import { quietFillCases } from './__tests__/Box.quiet-fill.cases';
import { clearStyles, FreshStyles } from './__tests__/FreshStyles';
import { Box } from './Box';
import { ThemeProvider, createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Banner } from '../../data-display/Banner/Banner';
import { Checkbox } from '../../form/Checkbox/Checkbox';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup';
import { Select } from '../../form/Select/Select';
import { Switch } from '../../form/Switch/Switch';
import { Textarea } from '../../form/Textarea/Textarea';
import { Text } from '../../typography/Text/Text';
import { Card } from '../Card/Card';
import { Sidebar, SidebarHeader } from '../Sidebar/Sidebar';

const OPTIONS = [{ value: 'a', label: 'First', description: 'One' }, { value: 'b', label: 'Second', description: 'Two' }];
const NOTE = 'As on the card';

afterEach(clearStyles);

quietFillCases({
  name: 'web',
  boxed: (theme, children, fill) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...(fill === 'inverse' ? { bg: 'inverse' } : { bg: 'primary', bgStep: fill })} dataTestId="box">{children}</Box>
      </ThemeProvider>
    </FreshStyles>
  ),
  quiet: {
    'RadioGroup, cards,': { part: <RadioGroup variant="cards" value="a" options={OPTIONS} showDescriptions helperText={NOTE} />, says: ['First', 'One', 'Two', NOTE] },
    'RadioGroup, compact cards,': { part: <RadioGroup variant="cards" size="sm" value="a" options={OPTIONS} showDescriptions />, says: ['First', 'One', 'Two'] },
    'RadioGroup, glass cards,': { part: <RadioGroup variant="cards" glass value="a" options={OPTIONS} showDescriptions />, says: ['First', 'One', 'Second', 'Two'] },
    'RadioGroup, gradient cards,': { part: <RadioGroup variant="cards" gradient value="a" options={OPTIONS} showDescriptions />, says: ['First', 'One', 'Two'] },
    'the helper of a Textarea': { part: <Textarea value="Typed" helperText={NOTE} onChange={() => undefined} />, says: [NOTE] },
    'the helper of a Checkbox': { part: <Checkbox label="Label" helperText={NOTE} />, says: [NOTE] },
    'the helper of a Switch': { part: <Switch label="Label" helperText={NOTE} />, says: [NOTE] },
    'the helper of a Select': { part: <Select value="a" options={OPTIONS} helperText={NOTE} />, says: [NOTE] },
    'a section Card': { part: <Card variant="section"><Text>Loud</Text><Text color="secondary">Quiet</Text></Card>, says: ['Loud', 'Quiet'] },
    'words with no ink of their own in a section Card': { part: <Card variant="section"><p>Plain</p></Card>, says: ['Plain'] },
    'a glass Sidebar': { part: <Sidebar open variant="glass"><SidebarHeader><Text>Head</Text></SidebarHeader><p>Plain</p><Text>Loud</Text><Text color="secondary">Quiet</Text></Sidebar>, says: ['Head', 'Plain', 'Loud', 'Quiet'] },
    Banner: { part: <Banner title="Title" description="Told" dismissLabel="Dismiss" />, says: ['Title', 'Told'] },
    'a critical Banner': { part: <Banner variant="critical" title="Title" description="Told" dismissLabel="Dismiss" />, says: ['Title', 'Told'] },
  },
});
