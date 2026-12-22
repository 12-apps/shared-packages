import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

// Loaded after the test file, never before it: react-native-web reads `NODE_ENV`
// as it loads, and a file that stubs it must be first.
beforeAll(async () => {
  (await import('./device-host.native')).measureAsADeviceDoes();
});

afterEach(() => {
  cleanup();
});
