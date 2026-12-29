import { fireEvent, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { ownGroundCases } from './__tests__/Box.own-ground.cases';
import { Box } from './Box.native';
import { EN_US_CODE_EDITOR_COPY } from '../../../en-US.form';
import { EN_US_SETTING_CARD_COPY } from '../../../en-US.layout';
import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { AlertDialog } from '../../data-display/AlertDialog/AlertDialog.native';
import { Chart } from '../../data-display/Chart/Chart.native';
import { EmptyState } from '../../data-display/EmptyState/EmptyState.native';
import { Popover } from '../../data-display/Popover/Popover.native';
import { Progress } from '../../data-display/Progress/Progress.native';
import { Sheet } from '../../data-display/Sheet/Sheet.native';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { DialogContent } from '../../feedback/Dialog/DialogParts.native';
import { Modal } from '../../feedback/Modal/Modal.native';
import { Button } from '../../form/Button/Button.native';
import { CodeEditor } from '../../form/CodeEditor/CodeEditor.native';
import { Command } from '../../form/Command/Command.native';
import { FormLabel, FormMessage } from '../../form/Form/Form.native';
import { Input } from '../../form/Input/Input.native';
import { Menubar } from '../../form/Menubar/Menubar.native';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup.native';
import { Select } from '../../form/Select/Select.native';
import { Breadcrumbs } from '../../navigation/Breadcrumbs/Breadcrumbs.native';
import { ContextMenu } from '../../navigation/ContextMenu/ContextMenu.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import { Tabs } from '../../navigation/Tabs/Tabs.native';
import { Code } from '../../typography/Code/Code.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep.native';
import { Card } from '../Card/Card.native';
import { Drawer } from '../Drawer/Drawer.native';
import { Panel } from '../Panel/Panel.native';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingGroup } from '../SettingCard/SettingGroup.native';
import { TargetCard } from '../TargetCard/TargetCard.native';

const noop = () => undefined;
const OPTIONS = [{ value: 'a', label: 'First', description: 'One' }, { value: 'b', label: 'Second', description: 'Two' }];
const STEPS = [{ id: 'a', title: 'Placed', status: 'current' as const, description: 'By phone' }, { id: 'b', title: 'Paid', status: 'pending' as const, description: 'By card' }];
const ITEMS = [{ id: 'a', label: 'Rename' }, { id: 'b', label: 'Copy' }];
const TABS = [{ id: 'a', label: 'First', content: 'One' }, { id: 'b', label: 'Second', content: 'Two' }];
const words = <><Text>Inside</Text><Text color="secondary">Quieter</Text></>;

/** A host's own paper: a `View` it paints itself, with words in the inks of the theme around. */
function HostPaper(): React.JSX.Element {
  const { background, text } = useUiTheme().palette;
  return (
    <View style={{ backgroundColor: background.paper }}>
      <RNText style={{ color: text.primary }}>Host</RNText>
      <RNText style={{ color: text.secondary }}>Quiet</RNText>
    </View>
  );
}

const press = (name: string) => () => void fireEvent.click(screen.getByRole('button', { name }));

ownGroundCases({
  name: 'native',
  boxed: (theme, children, fill) => (
    <UiProvider theme={theme}>
      <PortalHost>
        <Box {...fill} testID="box">{children}</Box>
      </PortalHost>
    </UiProvider>
  ),
  parts: {
    "a host's own paper": { part: <HostPaper /> },
    TargetCard: { part: <TargetCard heading="Heading" onClick={noop}>{words}</TargetCard> },
    CodeEditor: { part: <CodeEditor copy={EN_US_CODE_EDITOR_COPY} language="json" value="{}" onChange={noop} /> },
    Panel: { part: <Panel title={<Text>Title</Text>}>{words}</Panel> },
    SettingCard: { part: <SettingCard copy={EN_US_SETTING_CARD_COPY} title="Title" summary="Summary" defaultOpen onSave={noop}>{words}</SettingCard> },
    SettingGroup: { part: <SettingGroup copy={EN_US_SETTING_CARD_COPY} title="Title" inactiveHint="Hint" checked onChange={noop}>{words}</SettingGroup> },
    'the opaque Menubar': { part: <Menubar logo={<Text color="secondary">Logo</Text>} items={[{ id: 'a', label: 'File' }]} ariaLabel="Menu" /> },
    'the transparent Menubar': { part: <Menubar transparent logo="Logo" items={[]} ariaLabel="Menu" /> },
    'Input with a floating label': { part: <Input label="Name" floating value="Typed" onChange={noop} /> },
    'WorkflowStep, a step that waits,': { part: <WorkflowStep steps={STEPS} currentStep={0} /> },
    'the glass Chart': { part: <Chart variant="glass" glass title="Sales" subtitle="By day" data={[]} /> },
    'RadioGroup, pills,': { part: <RadioGroup variant="buttons" value="a" options={OPTIONS} /> },
    'RadioGroup, segments,': { part: <RadioGroup variant="segments" value="a" options={OPTIONS} /> },
    'RadioGroup, cards,': { part: <RadioGroup variant="cards" value="a" options={OPTIONS} /> },
    DropdownMenu: { part: <DropdownMenu items={ITEMS} trigger={<Button>Open</Button>} />, open: press('Open') },
    ContextMenu: { part: <ContextMenu items={ITEMS}><Button>Row</Button></ContextMenu>, open: () => void fireEvent.contextMenu(screen.getByRole('button', { name: 'Row' })) },
    Select: { part: <Select options={OPTIONS} value="a" />, open: () => void fireEvent.click(screen.getByTestId('select')) },
    Command: { part: <Command open items={ITEMS} placeholder="Search" clearLabel="Clear" />, open: noop },
    Dialog: { part: <Dialog open onClose={noop} title="Title"><DialogContent>{words}</DialogContent></Dialog>, open: noop },
    AlertDialog: { part: <AlertDialog open title="Title" description="Words" />, open: noop },
    Modal: { part: <Modal open onClose={noop}>{words}</Modal>, open: noop },
    Sheet: { part: <Sheet open title="Title">{words}</Sheet>, open: noop },
    Drawer: { part: <Drawer open onClose={noop}>{words}</Drawer>, open: noop },
    Popover: { part: <Popover nonModal open anchorEl={null}>{words}</Popover>, open: noop },
    Tooltip: { part: <Tooltip open title="Hint"><Button>Tip</Button></Tooltip>, open: noop },
  },
  onTheFill: {
    'Input, label and helper,': <Input label="Name" helperText="As on the card" value="Typed" onChange={noop} />,
    'Form label and message': <><FormLabel>Name</FormLabel><FormMessage>As on the card</FormMessage></>,
    Tabs: <Tabs closeTabLabel="Close" items={TABS} value="a" onChange={noop} />,
    'underlined Tabs': <Tabs closeTabLabel="Close" variant="underline" items={TABS} value="a" onChange={noop} />,
    'pill Tabs': <Tabs closeTabLabel="Close" variant="pills" items={TABS} value="a" onChange={noop} />,
    Breadcrumbs: <Breadcrumbs copy={{ showMore: 'More', moreItems: 'More items' }} items={[{ label: 'Home', href: '#' }, { label: 'Orders', href: '#' }, { label: 'Late', active: true }]} />,
    'a Progress label': <><Progress value={40} showLabel /><Progress variant="circular" value={40} showLabel /></>,
    EmptyState: <EmptyState title="Nothing yet" description="Come back later" />,
    'inline Code': <Code>const</Code>,
    'a glass Card': <Card variant="glass"><Text>Loud</Text><Text color="secondary">Quiet</Text></Card>,
    'the glass Chart': <Chart variant="glass" glass title="Sales" subtitle="By day" data={[]} />,
    'RadioGroup, pills,': <RadioGroup variant="buttons" value="a" options={OPTIONS} />,
    'RadioGroup, segments,': <RadioGroup variant="segments" value="a" options={OPTIONS} />,
  },
});
