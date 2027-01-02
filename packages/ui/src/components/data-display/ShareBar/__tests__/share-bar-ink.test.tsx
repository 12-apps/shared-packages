/** A share bar reads at the contrast the theme declares, on the web (FUT-8239). */
import { vi } from 'vitest';

import { shareBarInkCases } from './share-bar-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { ShareBar } from '../ShareBar';
import { UiProvider } from '../../../../provider/UiProvider';

/** jsdom lays nothing out: the bar is told it is wide enough for every percent. */
vi.mock('../../../utility/Overflow/overflow', async (original) => ({
  ...(await original<object>()),
  useMeasuredWidth: () => ({ ref: () => {}, width: 2000 }),
}));

shareBarInkCases({ ShareBar, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
