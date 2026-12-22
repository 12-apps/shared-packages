import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

import { measureAsADeviceDoes } from './device-host.native';

measureAsADeviceDoes();

afterEach(() => {
  cleanup();
});
