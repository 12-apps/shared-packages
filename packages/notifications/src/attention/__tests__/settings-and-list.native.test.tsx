import { describe } from 'vitest';

import { settingsAndListCases } from './settings-and-list.cases';

describe('the attention list and settings on a phone', () => {
  settingsAndListCases({ chosen: 'aria-selected', vibrates: true });
});
