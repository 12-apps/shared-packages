/** A chart's lines read at the contrast the theme declares, on the web (FUT-8239). */
import type * as Recharts from 'recharts';
import { vi } from 'vitest';

import { chartInkCases } from './chart-ink.cases';
import { WEB_CHART } from './chart-ink.web.renderer';

vi.mock('recharts', async (importOriginal) => (await import('./sized-recharts')).sized(await importOriginal<typeof Recharts>()));

chartInkCases(WEB_CHART, ['lines']);
