import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

import { EVERY_ROLE, partsOf, type Thrown, thrownBy, unreadableColourCases } from './unreadable-colours.cases';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Avatar } from '../../data-display/Avatar';
import { Fact, Ledger, TagList } from '../../data-display/CardKit/list-card-parts';
import { EmptyState } from '../../data-display/EmptyState/EmptyState';
import { ErrorState } from '../../data-display/ErrorState/ErrorState';
import { LazyImage } from '../../data-display/LazyImage/LazyImage';
import { LoadingState } from '../../data-display/LoadingState/LoadingState';
import { Progress } from '../../data-display/Progress';
import { SectionOnboarding } from '../../data-display/SectionOnboarding/SectionOnboarding';
import { StatCard } from '../../data-display/StatCard';
import { StatusMark } from '../../data-display/StatusMark/StatusMark';
import { StepCardList } from '../../data-display/StepCardList/StepCardList';
import { SequenceResolver } from '../../feedback/SequenceResolver';
import { Button } from '../../form/Button';
import { AnimatedIcon } from '../../utility/AnimatedIcon/AnimatedIcon';
import { installPromptStyles } from '../../utility/InstallPrompt/InstallPrompt.styles';
import { clearStyles, FreshStyles } from '../Box/__tests__/FreshStyles';
import { Box } from '../Box/Box';
import { Card } from '../Card/Card';
import { Collapsible } from '../Collapsible/Collapsible';
import { Dashboard } from '../Dashboard/Dashboard';
import { DashboardFilterToggle, DashboardInfo, DashboardSettings } from '../Dashboard/DashboardParts';
import { RowButton } from '../RowButton/RowButton';
import { Separator } from '../Separator/Separator';
import { Skeleton } from '../Skeleton/Skeleton';
import { TargetCard } from '../TargetCard/TargetCard';
import { createTheme, styled, ThemeProvider } from '../../../mui/styles';

beforeEach(() => void vi.spyOn(console, 'error').mockReturnValue(undefined));
afterEach(() => vi.restoreAllMocks());

const InstallPromptFrame = styled('div')(({ theme }) => installPromptStyles(theme));

const kit = {
  AnimatedIcon, Avatar, Box, Button, Card, Collapsible, Dashboard, DashboardInfo, EmptyState, ErrorState, Fact, LazyImage, Ledger, LoadingState, Progress, RowButton,
  SectionOnboarding, Separator, SequenceResolver, Skeleton, StatCard, StatusMark, StepCardList, TagList, TargetCard,
};

const webOnly = {
  'Dashboard filters': (
    <Dashboard defaultFiltersVisible={false}>
      <DashboardFilterToggle hideLabel="h" showLabel="s" />
      <DashboardSettings title="t" closeLabel="c" ariaLabel="settings">a</DashboardSettings>
    </Dashboard>
  ),
  'Dashboard filters shown': <Dashboard><DashboardFilterToggle hideLabel="h" showLabel="s" /></Dashboard>,
  InstallPrompt: <InstallPromptFrame><i className="install-prompt-icon" /></InstallPromptFrame>,
};

/** A light, a shadow or a fade of the colour, calculated by `alpha`, which reads only what it can. */
const ON_COLOR: Thrown = {
  'AnimatedIcon glass': ['background.paper', 'divider'],
  'AnimatedIcon glow': ['primary.main'],
  'Avatar bordered': ['divider'],
  'Avatar glow': [...EVERY_ROLE],
  'Avatar interactive': [...EVERY_ROLE],
  'Avatar loading': [...EVERY_ROLE, 'background.paper'],
  'Box done': ['success.main'],
  'Button ghost': [...EVERY_ROLE, 'background.paper'],
  'Button outline': [...EVERY_ROLE, 'background.paper'],
  'Button solid': [...EVERY_ROLE],
  'Card glass': ['background.paper', 'primary.main'],
  'Card glow': ['primary.main'],
  InstallPrompt: ['primary.main'],
  SequenceResolver: ['primary.main'],
  'SequenceResolver step': ['background.paper', 'divider'],
};

/** What MUI cannot read either, where it mixes a colour itself. */
const ON_WORDS: Thrown = {
  ...ON_COLOR,
  'Card gradient': ['primary.main'],
  Dashboard: [...EVERY_ROLE, 'action.active'],
  'Dashboard filters': [...EVERY_ROLE, 'action.active'],
  'Dashboard filters shown': [...EVERY_ROLE, 'action.active'],
  EmptyState: [...EVERY_ROLE, 'text.secondary'],
  ErrorState: [...EVERY_ROLE],
  'Progress held': [...EVERY_ROLE],
  'Progress timed': [...EVERY_ROLE],
  'Progress timed on a role': [...EVERY_ROLE],
  SequenceResolver: [...EVERY_ROLE, 'action.active'],
  'SequenceResolver step': [...EVERY_ROLE, 'action.active', 'background.paper', 'divider'],
};

/** The same under CSS variables, where MUI leaves most of its mixing to the browser. */
const ON_WORDS_AS_VARIABLES: Thrown = {
  ...ON_COLOR,
  'Card gradient': ['primary.main'],
  'Progress held': ['info.main'],
  'Progress timed': [...EVERY_ROLE],
  'Progress timed on a role': ['info.main'],
  SequenceResolver: ['primary.main', 'warning.main'],
  'SequenceResolver step': ['background.paper', 'divider', 'warning.main'],
};

const THEMES = {
  web: [ON_WORDS, false],
  'web with CSS variables': [ON_WORDS_AS_VARIABLES, true],
} as const;

for (const [renderer, [onWords, cssVariables]] of Object.entries(THEMES)) {
  unreadableColourCases(
    renderer,
    thrownBy(onWords, ON_COLOR),
    (role) => ({ ...partsOf(kit, role), ...webOnly }),
    (theme, parts, around) => {
      const mui = createTheme({ ...muiThemeOptionsFrom(theme), cssVariables });
      render(<FreshStyles><ThemeProvider theme={mui}><Box {...around}>{parts}</Box></ThemeProvider></FreshStyles>);
      for (const picture of screen.queryAllByRole('img', { hidden: true })) fireEvent.error(picture);
      cleanup();
      clearStyles();
    },
  );
}
