/** A drawn Badge reads at the contrast the theme declares, on native (FUT-8232). */
import { screen } from '@testing-library/react';

import { badgeInkCases } from './badge-ink.cases';
import { Badge } from '../Badge.native';
import { Avatar } from '../../Avatar/Avatar.native';
import { Chip } from '../../Chip/Chip.native';
import { Button } from '../../../form/Button/Button.native';
import { Box } from '../../../layout/Box/Box.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

const painted = (id: string): CSSStyleDeclaration => screen.getByTestId(`${id}-content-wrapper`).style;

badgeInkCases({
  Badge,
  Chip,
  Avatar,
  Button,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  words: (id) => (screen.getByTestId(`${id}-content`).firstElementChild as HTMLElement).style.color,
  chip: (id) => ({ grounds: [painted(id).backgroundColor], line: painted(id).borderTopColor }),
});
