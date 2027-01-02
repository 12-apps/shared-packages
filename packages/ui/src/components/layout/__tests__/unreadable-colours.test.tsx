import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

import { EVERY_ROLE, partsOf, unreadableColourCases } from './unreadable-colours.cases';
import { UiProvider } from '../../../provider/UiProvider';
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
import { Box } from '../Box/Box';
import { Card } from '../Card/Card';
import { Collapsible } from '../Collapsible/Collapsible';
import { Dashboard } from '../Dashboard/Dashboard';
import { DashboardFilterToggle, DashboardInfo, DashboardSettings } from '../Dashboard/DashboardParts';
import { RowButton } from '../RowButton/RowButton';
import { Separator } from '../Separator/Separator';
import { Skeleton } from '../Skeleton/Skeleton';
import { TargetCard } from '../TargetCard/TargetCard';
import { styled } from '../../../mui/styles';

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
const ON_MAIN = {
  'AnimatedIcon glass': ['background.paper', 'divider'],
  'AnimatedIcon glow': ['primary.main'],
  'Avatar bordered': ['divider'],
  'Avatar glow': [...EVERY_ROLE],
  'Avatar interactive': [...EVERY_ROLE],
  'Avatar loading': [...EVERY_ROLE, 'background.paper'],
  'Box done': ['success.main'],
  'Dashboard filters shown': [...EVERY_ROLE],
  'Progress held': [...EVERY_ROLE],
  'Progress timed on a role': [...EVERY_ROLE],
  'Button ghost': [...EVERY_ROLE, 'background.paper'],
  'Button outline': [...EVERY_ROLE, 'background.paper'],
  'Button solid': [...EVERY_ROLE],
  'Card glass': ['background.paper', 'primary.main'],
  'Card glow': ['primary.main'],
  'Card gradient': ['primary.main'],
  Dashboard: [...EVERY_ROLE],
  'Dashboard filters': [...EVERY_ROLE],
  EmptyState: [...EVERY_ROLE, 'text.secondary'],
  ErrorState: [...EVERY_ROLE],
  InstallPrompt: ['primary.main'],
  SequenceResolver: [...EVERY_ROLE],
  'SequenceResolver step': [...EVERY_ROLE, 'background.paper', 'divider'],
};

unreadableColourCases(
  'web',
  ON_MAIN,
  (role) => ({ ...partsOf(kit, role), ...webOnly }),
  (theme, parts, around) => {
    render(<UiProvider theme={theme}><Box {...around}>{parts}</Box></UiProvider>);
    for (const picture of screen.queryAllByRole('img', { hidden: true })) fireEvent.error(picture);
    cleanup();
  },
);
