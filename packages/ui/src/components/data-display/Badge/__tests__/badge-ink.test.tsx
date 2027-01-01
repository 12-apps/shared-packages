/** A drawn Badge reads at the contrast the theme declares, on the web (FUT-8232). */
import { screen } from '@testing-library/react';

import { badgeInkCases } from './badge-ink.cases';
import { Badge } from '../Badge';
import { Avatar } from '../../Avatar/Avatar';
import { Chip } from '../../Chip/Chip';
import { Button } from '../../../form/Button/Button';
import { Box } from '../../../layout/Box/Box';
import { UiProvider } from '../../../../provider/UiProvider';

const painted = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(`${id}-content-wrapper`));

badgeInkCases({
  Badge,
  Chip,
  Avatar,
  Button,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  words: (id) => painted(id).color,
  chip: (id) => {
    const { backgroundColor, backgroundImage, borderTopColor } = painted(id);
    // A run from one shade to another is an image: its two ends are the ground then.
    const ends = backgroundImage.match(/#[\da-f]{3,8}|rgba?\([^)]*\)/giu);
    return { grounds: ends ?? [backgroundColor], line: borderTopColor };
  },
});
