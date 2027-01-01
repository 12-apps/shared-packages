/** A share bar reads at the contrast the theme declares, on native (FUT-8239). */
import { vi } from 'vitest';

import { shareBarInkCases } from './share-bar-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { ShareBar } from '../ShareBar.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

/** jsdom lays nothing out: the bar is told it is wide enough for every percent. */
vi.mock('../../../layout/WidthQuery/useMeasure.native', () => ({ useMeasure: () => ({ measureProps: {}, width: 2000 }) }));

shareBarInkCases({ ShareBar, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
