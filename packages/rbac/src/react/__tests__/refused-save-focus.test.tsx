// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom';

import { describeRefusedSaveFocus } from './refused-save-focus.shared';

describeRefusedSaveFocus((node) => <MemoryRouter>{node}</MemoryRouter>);
