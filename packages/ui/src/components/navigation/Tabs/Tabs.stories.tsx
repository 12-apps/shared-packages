import Analytics from '@mui/icons-material/Analytics';
import BugReport from '@mui/icons-material/BugReport';
import Cancel from '@mui/icons-material/Cancel';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Code from '@mui/icons-material/Code';
import Dashboard from '@mui/icons-material/Dashboard';
import Edit from '@mui/icons-material/Edit';
import Email from '@mui/icons-material/Email';
import Error from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import LocationOn from '@mui/icons-material/LocationOn';
import Notifications from '@mui/icons-material/Notifications';
import Palette from '@mui/icons-material/Palette';
import Person from '@mui/icons-material/Person';
import Phone from '@mui/icons-material/Phone';
import PieChart from '@mui/icons-material/PieChart';
import Save from '@mui/icons-material/Save';
import Security from '@mui/icons-material/Security';
import Settings from '@mui/icons-material/Settings';
import Timeline from '@mui/icons-material/Timeline';
import Warning from '@mui/icons-material/Warning';
import Avatar from '@mui/material/Avatar/index.js';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Card from '@mui/material/Card/index.js';
import CardContent from '@mui/material/CardContent/index.js';
import Checkbox from '@mui/material/Checkbox/index.js';
import Chip from '@mui/material/Chip/index.js';
import FormControl from '@mui/material/FormControl/index.js';
import FormControlLabel from '@mui/material/FormControlLabel/index.js';
import FormLabel from '@mui/material/FormLabel/index.js';
import Grid from '@mui/material/Grid/index.js';
import List from '@mui/material/List/index.js';
import ListItem from '@mui/material/ListItem/index.js';
import ListItemText from '@mui/material/ListItemText/index.js';
import Paper from '@mui/material/Paper/index.js';
import Radio from '@mui/material/Radio/index.js';
import RadioGroup from '@mui/material/RadioGroup/index.js';
import TextField from '@mui/material/TextField/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Tabs } from './Tabs';
import type { TabItem } from './Tabs.types';
import { PT_BR_CHROME_COPY } from '../../../pt-BR';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Tabs> = {
  title: 'Navigation/Tabs',
  component: Tabs,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A comprehensive tabs component with multiple variants including default, pills, underline, and enclosed styles.',
      },
    },
  },
  tags: ['autodocs', 'component:Tabs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['default', 'pills', 'underline', 'enclosed'],
      description: 'The visual variant of the tabs',
    },
    size: {
      control: 'select',
      options: SIZE_VALUES,
      description: 'Size of the tabs',
    },
    color: {
      control: 'select',
      options: COLOR_VALUES,
      description: 'Color theme for the tabs',
    },
    orientation: {
      control: 'select',
      options: ['horizontal', 'vertical'],
      description: 'Orientation of the tabs',
    },
    fullWidth: {
      control: 'boolean',
      description: 'Whether tabs should fill the full width',
    },
    centered: {
      control: 'boolean',
      description: 'Whether tabs are centered',
    },
    showDividers: {
      control: 'boolean',
      description: 'Whether to show dividers between tabs',
    },
    animateContent: {
      control: 'boolean',
      description: 'Whether to animate content transitions',
    },
    disabled: {
      control: 'boolean',
      description: 'Whether the tabs are disabled',
    },
    loading: {
      control: 'boolean',
      description: 'Whether to show loading state',
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Sample content components
const DashboardContent = () => (
  <Box sx={{ p: 3 }}>
    <Typography variant="h5" gutterBottom>
      Dashboard Overview
    </Typography>
    <Grid container spacing={3}>
      {[
        { title: 'Total Users', value: '12,345', icon: <Person />, color: 'primary.main' },
        { title: 'Revenue', value: '$45,678', icon: <Analytics />, color: 'success.main' },
        { title: 'Orders', value: '1,234', icon: <Timeline />, color: 'warning.main' },
        { title: 'Growth', value: '+12.5%', icon: <PieChart />, color: 'info.main' },
      ].map((item, i) => (
        <Grid item xs={6} md={3} key={i}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Box sx={{ color: item.color, mr: 1 }}>{item.icon}</Box>
                <Typography variant="subtitle2" color="text.secondary">
                  {item.title}
                </Typography>
              </Box>
              <Typography variant="h4" component="div">
                {item.value}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  </Box>
);

const SettingsContent = () => (
  <Box sx={{ p: 3, maxWidth: 600 }}>
    <Typography variant="h5" gutterBottom>
      Settings
    </Typography>
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <TextField fullWidth label="Application Name" defaultValue="My Application" />
      <TextField fullWidth label="Description" multiline rows={3} />
      <FormControl component="fieldset">
        <FormLabel component="legend">Theme</FormLabel>
        <RadioGroup defaultValue="light" row>
          <FormControlLabel value="light" control={<Radio />} label="Light" />
          <FormControlLabel value="dark" control={<Radio />} label="Dark" />
          <FormControlLabel value="auto" control={<Radio />} label="Auto" />
        </RadioGroup>
      </FormControl>
      <Box>
        <FormControlLabel control={<Checkbox defaultChecked />} label="Enable notifications" />
        <FormControlLabel control={<Checkbox />} label="Auto-save changes" />
        <FormControlLabel control={<Checkbox defaultChecked />} label="Show advanced options" />
      </Box>
      <Box sx={{ display: 'flex', gap: 2 }}>
        <Button variant="contained" startIcon={<Save />}>
          Save Changes
        </Button>
        <Button variant="outlined" startIcon={<Cancel />}>
          Cancel
        </Button>
      </Box>
    </Box>
  </Box>
);

const ProfileContent = () => (
  <Box sx={{ p: 3, maxWidth: 600 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
      <Avatar sx={{ width: 80, height: 80, mr: 2 }}>
        <Person fontSize="large" />
      </Avatar>
      <Box>
        <Typography variant="h5">John Doe</Typography>
        <Typography variant="body2" color="text.secondary">
          Senior Developer
        </Typography>
        <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
          <Chip size="small" label="Admin" color="primary" />
          <Chip size="small" label="Verified" color="success" />
        </Box>
      </Box>
    </Box>

    <List>
      <ListItem>
        <Email sx={{ mr: 2, color: 'text.secondary' }} />
        <ListItemText primary="john.doe@example.com" secondary="Primary email" />
      </ListItem>
      <ListItem>
        <Phone sx={{ mr: 2, color: 'text.secondary' }} />
        <ListItemText primary="+1 (555) 123-4567" secondary="Mobile phone" />
      </ListItem>
      <ListItem>
        <LocationOn sx={{ mr: 2, color: 'text.secondary' }} />
        <ListItemText primary="San Francisco, CA" secondary="Current location" />
      </ListItem>
    </List>

    <Button variant="contained" startIcon={<Edit />} sx={{ mt: 2 }}>
      Edit Profile
    </Button>
  </Box>
);

const NotificationsContent = () => (
  <Box sx={{ p: 3 }}>
    <Typography variant="h5" gutterBottom>
      Recent Notifications
    </Typography>
    <List>
      {[
        {
          icon: <Info color="info" />,
          title: 'System Update',
          message: 'New features are available',
          time: '2 minutes ago',
        },
        {
          icon: <CheckCircle color="success" />,
          title: 'Task Completed',
          message: 'Your report has been generated',
          time: '1 hour ago',
        },
        {
          icon: <Warning color="warning" />,
          title: 'Storage Warning',
          message: '80% of storage is used',
          time: '3 hours ago',
        },
        {
          icon: <Error color="error" />,
          title: 'Failed Login',
          message: 'Someone tried to access your account',
          time: '1 day ago',
        },
      ].map((notification, i) => (
        <ListItem key={i} alignItems="flex-start">
          <Box sx={{ mr: 2, mt: 0.5 }}>{notification.icon}</Box>
          <ListItemText
            primary={notification.title}
            secondary={
              <Box>
                <Typography variant="body2" color="text.secondary">
                  {notification.message}
                </Typography>
                <Typography variant="caption" color="text.disabled">
                  {notification.time}
                </Typography>
              </Box>
            }
          />
        </ListItem>
      ))}
    </List>
  </Box>
);

// Interactive wrapper component
const TabsWrapper = ({
  initialTab = 'dashboard',
  items,
  closeTabLabel = PT_BR_CHROME_COPY.closeTab,
  ...props
}: {
  initialTab?: string;
  items: TabItem[];
  closeTabLabel?: string;
  [key: string]: unknown;
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);

  const handleChange = (event: React.SyntheticEvent, tabId: string) => {
    setActiveTab(tabId);
  };

  return (
    <Tabs {...props} value={activeTab} onChange={handleChange} items={items} closeTabLabel={closeTabLabel} />
  );
};

// Named, not just indexed, so a story that wants "the profile tab, disabled"
// doesn't index into an array TypeScript can't prove has that many elements.
const dashboardTab: TabItem = {
  id: 'dashboard',
  label: 'Dashboard',
  icon: <Dashboard />,
  content: <DashboardContent />,
};
const settingsTab: TabItem = {
  id: 'settings',
  label: 'Settings',
  icon: <Settings />,
  content: <SettingsContent />,
};
const profileTab: TabItem = {
  id: 'profile',
  label: 'Profile',
  icon: <Person />,
  content: <ProfileContent />,
};
const notificationsTab: TabItem = {
  id: 'notifications',
  label: 'Notifications',
  icon: <Notifications />,
  badge: 3,
  content: <NotificationsContent />,
};

const basicTabItems: TabItem[] = [dashboardTab, settingsTab, profileTab, notificationsTab];

export const Default: Story = {
  args: {
    variant: 'default',
    size: 'md',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 500 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Paper>
  ),
};

export const Pills: Story = {
  args: {
    variant: 'pills',
    size: 'md',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 500, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Paper>
  ),
};

export const Underline: Story = {
  args: {
    variant: 'underline',
    size: 'md',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 500, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Paper>
  ),
};

export const Enclosed: Story = {
  args: {
    variant: 'enclosed',
    size: 'md',
  },
  render: (args) => (
    <Box sx={{ width: 800, minHeight: 500 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Box>
  ),
};

export const SmallSize: Story = {
  args: {
    variant: 'pills',
    size: 'sm',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 600, minHeight: 400, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 3)} />
    </Paper>
  ),
};

export const LargeSize: Story = {
  args: {
    variant: 'default',
    size: 'lg',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 900, minHeight: 600 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 3)} />
    </Paper>
  ),
};

export const WithBadges: Story = {
  args: {
    variant: 'default',
  },
  render: (args) => {
    const items = [
      {
        id: 'home',
        label: 'Home',
        badge: 2,
        content: <Typography sx={{ p: 2 }}>Home content</Typography>,
      },
      {
        id: 'messages',
        label: 'Messages',
        badge: 12,
        content: <Typography sx={{ p: 2 }}>Messages content</Typography>,
      },
      {
        id: 'notifications',
        label: 'Notifications',
        badge: 99,
        content: <Typography sx={{ p: 2 }}>Notifications content</Typography>,
      },
    ];
    return (
      <Paper elevation={2} sx={{ width: 700, minHeight: 400 }}>
        <TabsWrapper {...args} items={items} initialTab="home" />
      </Paper>
    );
  },
  parameters: {
    test: {
      timeout: 30000, // 30 second timeout
      dangerouslyIgnoreUnhandledErrors: true,
    },
  },
};

const ClosableTabsComponent = () => {
  const [tabs, setTabs] = useState([
    {
      id: 'file1',
      label: 'Component.tsx',
      icon: <Code />,
      closable: true,
      content: (
        <Box sx={{ p: 3, fontFamily: 'monospace' }}>
          <Typography variant="body2" component="pre">
            {`import React from 'react';

const Component = () => {
  return <div>Hello World</div>;
};`}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'file2',
      label: 'styles.css',
      icon: <Palette />,
      closable: true,
      content: (
        <Box sx={{ p: 3, fontFamily: 'monospace' }}>
          <Typography variant="body2" component="pre">
            {`.container {
  display: flex;
  align-items: center;
}`}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'file3',
      label: 'README.md',
      icon: <BugReport />,
      closable: true,
      content: (
        <Box sx={{ p: 3 }}>
          <Typography variant="h6"># Project Title</Typography>
          <Typography variant="body2" sx={{ mt: 2 }}>
            This is a sample README file for the project documentation.
          </Typography>
        </Box>
      ),
    },
  ]);
  const [activeTab, setActiveTab] = useState('file1');

  const handleTabClose = (tabId: string) => {
    const newTabs = tabs.filter((tab) => tab.id !== tabId);
    setTabs(newTabs);
    const firstRemaining = newTabs[0];
    if (activeTab === tabId && firstRemaining) {
      setActiveTab(firstRemaining.id);
    }
  };

  const handleChange = (event: React.SyntheticEvent, tabId: string) => {
    setActiveTab(tabId);
  };

  return (
    <Paper elevation={2} sx={{ width: 700, minHeight: 400 }}>
      <Tabs
        variant="enclosed"
        value={activeTab}
        onChange={handleChange}
        items={tabs}
        onTabClose={handleTabClose}
        closeTabLabel={PT_BR_CHROME_COPY.closeTab}
      />
    </Paper>
  );
};

export const ClosableTabs: Story = {
  render: () => <ClosableTabsComponent />,
  args: {},
};

export const WithAnimations: Story = {
  args: {
    variant: 'pills',

    animateContent: true,
    animationDuration: 500,
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 500, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Paper>
  ),
};

export const SecondaryColor: Story = {
  args: {
    variant: 'default',
    color: 'secondary',
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 700, minHeight: 400 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 3)} />
    </Paper>
  ),
};

export const FullWidth: Story = {
  args: {
    variant: 'underline',
    fullWidth: true,
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 400 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 3)} />
    </Paper>
  ),
};

export const Centered: Story = {
  args: {
    variant: 'pills',
    centered: true,
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 400, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 3)} />
    </Paper>
  ),
};

export const WithDividers: Story = {
  args: {
    variant: 'underline',
    showDividers: true,
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 800, minHeight: 400, p: 2 }}>
      <TabsWrapper {...args} items={basicTabItems} />
    </Paper>
  ),
};

export const ScrollableTabs: Story = {
  args: {
    variant: 'default',
    scrollable: true,
  },
  render: (args) => {
    const items = [
      ...basicTabItems,
      {
        id: 'analytics',
        label: 'Analytics',
        content: <Typography sx={{ p: 2 }}>Analytics content</Typography>,
      },
      {
        id: 'reports',
        label: 'Reports',
        content: <Typography sx={{ p: 2 }}>Reports content</Typography>,
      },
      {
        id: 'security',
        label: 'Security',
        content: <Typography sx={{ p: 2 }}>Security content</Typography>,
      },
      {
        id: 'logs',
        label: 'System Logs',
        content: <Typography sx={{ p: 2 }}>System logs content</Typography>,
      },
    ];
    return (
      <Paper elevation={2} sx={{ width: 600, minHeight: 400 }}>
        <TabsWrapper {...args} items={items} />
      </Paper>
    );
  },
  parameters: {
    test: {
      timeout: 30000, // 30 second timeout
      dangerouslyIgnoreUnhandledErrors: true,
    },
  },
};

/** A 30px strip for a band above a list; with no tab content, no panel is drawn. */
export const Compact: Story = {
  args: {
    density: 'compact',
    scrollable: true,
    scrollButtons: false,
  },
  render: (args) => {
    const items = basicTabItems.map((item) => ({ ...item, content: null }));
    return (
      <Box sx={{ width: 360, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
        {(['default', 'pills', 'underline', 'enclosed'] as const).map((variant) => (
          <TabsWrapper key={variant} {...args} variant={variant} items={items} />
        ))}
      </Box>
    );
  },
};

/**
 * A scrollable strip with NO scroll buttons (FUT-4408): the tabs run edge to
 * edge, the strip scrolls by swipe, wheel and keyboard, and nothing shifts when
 * it leaves its start. A host that wants arrows overlays its own.
 */
export const ScrollableWithoutButtons: Story = {
  args: {
    variant: 'pills',
    scrollable: true,
    scrollButtons: false,
  },
  render: (args) => {
    const items = Array.from({ length: 14 }, (_, i) => ({
      id: `category-${i}`,
      label: `Category ${i + 1}`,
      content: <Typography sx={{ p: 2 }}>Category {i + 1} content</Typography>,
    }));
    return (
      <Paper elevation={2} sx={{ width: 360, minHeight: 200 }}>
        <TabsWrapper {...args} initialTab="category-0" items={items} />
      </Paper>
    );
  },
};

export const StickyScrollable: Story = {
  args: {
    variant: 'underline',
    scrollable: true,
    sticky: true,
    stickyOffset: 0,
  },
  render: (args) => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      id: `cat-${i}`,
      label: `Category ${i + 1}`,
      content: (
        <Typography sx={{ p: 2 }}>
          {Array.from({ length: 20 }, (_, n) => `Row ${n + 1} of category ${i + 1}. `).join('')}
        </Typography>
      ),
    }));
    return (
      <Paper elevation={2} sx={{ width: 480, height: 320, overflowY: 'auto' }}>
        <TabsWrapper {...args} items={items} />
      </Paper>
    );
  },
};

export const LoadingState: Story = {
  args: {
    variant: 'default',
    loading: true,
  },
  render: (args) => (
    <Paper elevation={2} sx={{ width: 700, minHeight: 400 }}>
      <TabsWrapper {...args} items={basicTabItems.slice(0, 2)} />
    </Paper>
  ),
};

export const DisabledTabs: Story = {
  args: {
    variant: 'pills',
  },
  render: (args) => {
    const items = [
      ...basicTabItems.slice(0, 2),
      {
        ...profileTab,
        disabled: true,
      },
      notificationsTab,
    ];
    return (
      <Paper elevation={2} sx={{ width: 700, minHeight: 400, p: 2 }}>
        <TabsWrapper {...args} items={items} />
      </Paper>
    );
  },
};

export const AllVariantsComparison: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, width: 900 }}>
      {[
        { title: 'Default', variant: 'default' },
        { title: 'Pills', variant: 'pills' },
        { title: 'Underline', variant: 'underline' },
        { title: 'Enclosed', variant: 'enclosed' },
      ].map(({ title, variant }) => (
        <Box key={variant}>
          <Typography variant="h6" gutterBottom>
            {title}
          </Typography>
          <Paper elevation={1} sx={{ minHeight: 300 }}>
            <TabsWrapper
              variant={variant}
              items={basicTabItems.slice(0, 3)}
              initialTab="dashboard"
            />
          </Paper>
        </Box>
      ))}
    </Box>
  ),
};

export const AdminDashboard: Story = {
  render: () => {
    const adminTabs = [
      {
        id: 'overview',
        label: 'Overview',
        icon: <Dashboard />,
        content: <DashboardContent />,
      },
      {
        id: 'users',
        label: 'Users',
        icon: <Person />,
        badge: 1250,
        content: (
          <Box sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              User Management
            </Typography>
            <Typography>Manage user accounts, roles, and permissions.</Typography>
          </Box>
        ),
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings />,
        content: <SettingsContent />,
      },
      {
        id: 'security',
        label: 'Security',
        icon: <Security />,
        badge: 3,
        content: (
          <Box sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              Security Center
            </Typography>
            <Typography>Monitor security events and configure security settings.</Typography>
          </Box>
        ),
      },
      {
        id: 'logs',
        label: 'Logs',
        icon: <Code />,
        content: (
          <Box sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              System Logs
            </Typography>
            <Typography>View and analyze system activity logs.</Typography>
          </Box>
        ),
      },
    ];

    return (
      <Box sx={{ width: 1000, minHeight: 600 }}>
        <TabsWrapper
          variant="default"
          items={adminTabs}
          initialTab="overview"
          scrollable
          showDividers
        />
      </Box>
    );
  },
};
// Required story exports for validation
export const AllVariants: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, width: 900 }}>
      {[
        { title: 'Default', variant: 'default' },
        { title: 'Pills', variant: 'pills' },
        { title: 'Underline', variant: 'underline' },
        { title: 'Enclosed', variant: 'enclosed' },
      ].map(({ title, variant }) => (
        <Box key={variant}>
          <Typography variant="h6" gutterBottom>
            {title}
          </Typography>
          <Paper elevation={1} sx={{ minHeight: 300 }}>
            <TabsWrapper
              variant={variant as 'default' | 'pills' | 'underline' | 'enclosed'}
              items={basicTabItems.slice(0, 3)}
              initialTab="dashboard"
            />
          </Paper>
        </Box>
      ))}
    </Box>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, width: 800 }}>
      {[
        { title: 'Small', size: 'sm' },
        { title: 'Medium', size: 'md' },
        { title: 'Large', size: 'lg' },
      ].map(({ title, size }) => (
        <Box key={size}>
          <Typography variant="h6" gutterBottom>
            {title}
          </Typography>
          <Paper elevation={1} sx={{ minHeight: 300, p: size === 'sm' ? 1 : 2 }}>
            <TabsWrapper
              variant="pills"
              size={size as 'sm' | 'md' | 'lg'}
              items={basicTabItems.slice(0, 3)}
              initialTab="dashboard"
            />
          </Paper>
        </Box>
      ))}
    </Box>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, width: 800 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Normal State
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper variant="pills" items={basicTabItems.slice(0, 3)} initialTab="dashboard" />
        </Paper>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Disabled Tabs
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper
            variant="pills"
            items={[
              dashboardTab,
              { ...settingsTab, disabled: true },
              { ...profileTab, disabled: true },
            ]}
            initialTab="dashboard"
          />
        </Paper>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Loading State
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper
            variant="pills"
            items={basicTabItems.slice(0, 3)}
            initialTab="dashboard"
            loading
          />
        </Paper>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          With Badges
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper
            variant="pills"
            items={[
              dashboardTab,
              { ...settingsTab, badge: 5 },
              { ...profileTab, badge: 99 },
            ]}
            initialTab="dashboard"
          />
        </Paper>
      </Box>
    </Box>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, width: 800 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Hover & Focus States
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Hover over tabs to see hover states, use Tab key to navigate and see focus states
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper variant="default" items={basicTabItems.slice(0, 4)} initialTab="dashboard" />
        </Paper>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Active & Selected States
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Click tabs to see active/selected states with different variants
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300, p: 2 }}>
          <TabsWrapper
            variant="underline"
            items={basicTabItems.slice(0, 4)}
            initialTab="settings"
          />
        </Paper>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Closable Tabs
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Tabs with close buttons - click X to close tabs
        </Typography>
        <Paper elevation={1} sx={{ minHeight: 300 }}>
          <ClosableTabsComponent />
        </Paper>
      </Box>
    </Box>
  ),
};

export const Responsive: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Mobile (320px)
        </Typography>
        <Box sx={{ width: 320, border: '1px solid #ddd', borderRadius: 1 }}>
          <TabsWrapper
            variant="pills"
            items={basicTabItems.slice(0, 3)}
            initialTab="dashboard"
            fullWidth
          />
        </Box>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Tablet (768px)
        </Typography>
        <Box sx={{ width: 768, border: '1px solid #ddd', borderRadius: 1 }}>
          <TabsWrapper variant="underline" items={basicTabItems} initialTab="dashboard" centered />
        </Box>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Desktop (1200px)
        </Typography>
        <Box sx={{ width: 1200, border: '1px solid #ddd', borderRadius: 1 }}>
          <TabsWrapper
            variant="default"
            items={[
              ...basicTabItems,
              ...basicTabItems.map((item) => ({
                ...item,
                id: `${item.id  }_2`,
                label: `${item.label  } 2`,
              })),
            ]}
            initialTab="dashboard"
            scrollable
            showDividers
          />
        </Box>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Vertical Layout (Responsive)
        </Typography>
        <Box
          sx={{
            display: 'flex',
            width: 800,
            minHeight: 400,
            border: '1px solid #ddd',
            borderRadius: 1,
          }}
        >
          <TabsWrapper
            variant="pills"
            orientation="vertical"
            items={basicTabItems.slice(0, 4)}
            initialTab="dashboard"
          />
        </Box>
      </Box>
    </Box>
  ),
};
