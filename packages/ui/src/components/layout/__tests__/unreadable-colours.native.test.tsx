import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

import { EVERY_ROLE, partsOf, type Thrown, unreadableColourCases } from './unreadable-colours.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Avatar } from '../../data-display/Avatar/index.native';
import { Fact, Ledger, TagList } from '../../data-display/CardKit/list-card-parts.native';
import { EmptyState } from '../../data-display/EmptyState/EmptyState.native';
import { ErrorState } from '../../data-display/ErrorState/ErrorState.native';
import { LazyImage } from '../../data-display/LazyImage/LazyImage.native';
import { LoadingState } from '../../data-display/LoadingState/LoadingState.native';
import { Progress } from '../../data-display/Progress/index.native';
import { SectionOnboarding } from '../../data-display/SectionOnboarding/SectionOnboarding.native';
import { StatCard } from '../../data-display/StatCard/StatCard.native';
import { StatusMark } from '../../data-display/StatusMark/StatusMark.native';
import { StepCardList } from '../../data-display/StepCardList/StepCardList.native';
import { SequenceResolver } from '../../feedback/SequenceResolver/index.native';
import { Button } from '../../form/Button/index.native';
import { AnimatedIcon } from '../../utility/AnimatedIcon/AnimatedIcon.native';
import { Box } from '../Box/Box.native';
import { Card } from '../Card/Card.native';
import { Collapsible } from '../Collapsible/Collapsible.native';
import { Dashboard } from '../Dashboard/Dashboard.native';
import { DashboardInfo } from '../Dashboard/DashboardParts.native';
import { RowButton } from '../RowButton/RowButton.native';
import { Separator } from '../Separator/Separator.native';
import { Skeleton } from '../Skeleton/Skeleton.native';
import { TargetCard } from '../TargetCard/TargetCard.native';

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockReturnValue(undefined);
  // jsdom never answers that a keyboard gave the focus, and the ring is drawn only then.
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function asked(this: Element, selector: string) {
    return selector === ':focus-visible' || matches.call(this, selector);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const kit = {
  AnimatedIcon, Avatar, Box, Button, Card, Collapsible, Dashboard, DashboardInfo, EmptyState, ErrorState, Fact, LazyImage, Ledger, LoadingState, Progress, RowButton,
  SectionOnboarding, Separator, SequenceResolver, Skeleton, StatCard, StatusMark, StepCardList, TagList, TargetCard,
};

/** A light, a shadow or a fade of the colour, calculated by `alpha`, which reads only what it can. */
const ON_MAIN: Thrown = {
  'AnimatedIcon glass': ['background.paper', 'divider'],
  'AnimatedIcon glow': ['primary.main'],
  'Avatar bordered': ['divider'],
  'Avatar glow': [...EVERY_ROLE],
  'Avatar loading': ['background.paper', 'primary.main'],
  'Button ghost': [...EVERY_ROLE],
  'Button outline': [...EVERY_ROLE, 'background.paper'],
  'Button solid': [...EVERY_ROLE],
  'Card glass': ['background.paper', 'primary.main'],
  'Card glow': ['primary.main'],
  'Card gradient': ['primary.main'],
  ErrorState: ['background.paper', 'danger.main'],
  'LazyImage spinner': ['background.paper'],
  'Progress timed': [...EVERY_ROLE],
  SequenceResolver: ['primary.main', 'warning.main'],
  'SequenceResolver step': ['background.paper', 'divider', 'warning.main'],
};

unreadableColourCases(
  'native',
  () => ON_MAIN,
  (role) => partsOf(kit, role),
  (theme, parts, around) => {
    render(<UiProvider theme={theme}><Box {...around}>{parts}</Box></UiProvider>);
    for (const button of screen.queryAllByRole('button', { hidden: true })) {
      fireEvent.focusIn(button);
      fireEvent.mouseDown(button, { button: 0, buttons: 1 });
    }
    act(() => void vi.advanceTimersByTime(200));
    cleanup();
  },
);
