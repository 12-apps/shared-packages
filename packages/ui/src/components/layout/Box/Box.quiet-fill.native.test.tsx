import * as React from 'react';

import { quietFillCases } from './__tests__/Box.quiet-fill.cases';
import { Box } from './Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Banner } from '../../data-display/Banner/Banner.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Textarea } from '../../form/Textarea/Textarea.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { Card } from '../Card/Card.native';
import { Sidebar, SidebarHeader } from '../Sidebar/Sidebar.native';

const OPTIONS = [{ value: 'a', label: 'First', description: 'One' }, { value: 'b', label: 'Second', description: 'Two' }];
const NOTE = 'As on the card';
const noop = (): void => undefined;

quietFillCases({
  name: 'native',
  boxed: (theme, children, fill) => (
    <UiProvider theme={theme}>
      <PortalHost>
        <Box {...(fill === 'inverse' ? { bg: 'inverse' } : { bg: 'primary', bgStep: fill })} dataTestId="box">{children}</Box>
      </PortalHost>
    </UiProvider>
  ),
  quiet: {
    'RadioGroup, rows,': { part: <RadioGroup value="a" options={OPTIONS} showDescriptions helperText={NOTE} />, says: ['First', 'One', 'Second', 'Two', NOTE] },
    'the helper of a Textarea': { part: <Textarea value="Typed" helperText={NOTE} onChange={noop} />, says: [NOTE] },
    'the helper of a Checkbox': { part: <Checkbox label="Label" helperText={NOTE} />, says: [NOTE] },
    'the helper of a Switch': { part: <Switch label="Label" helperText={NOTE} />, says: [NOTE] },
    'the helper of a Select': { part: <Select value="a" options={OPTIONS} helperText={NOTE} />, says: [NOTE] },
    'a section Card': { part: <Card variant="section"><Text>Loud</Text><Text color="secondary">Quiet</Text></Card>, says: ['Loud', 'Quiet'] },
    'bare words in a section Card': { part: <Card variant="section">Plain</Card>, says: ['Plain'] },
    'a glass Sidebar': { part: <Sidebar open variant="glass"><SidebarHeader><Text>Head</Text></SidebarHeader>Plain<Text>Loud</Text><Text color="secondary">Quiet</Text></Sidebar>, says: ['Head', 'Plain', 'Loud', 'Quiet'] },
    Banner: { part: <Banner title="Title" description="Told" dismissLabel="Dismiss" />, says: ['Title', 'Told'] },
    'a critical Banner': { part: <Banner variant="critical" title="Title" description="Told" dismissLabel="Dismiss" />, says: ['Title', 'Told'] },
  },
});
