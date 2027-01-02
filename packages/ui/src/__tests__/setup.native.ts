import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

/** Kept before any test fakes the timers. */
const nextTurn = setImmediate;

// Loaded after the test file, never before it: react-native-web reads `NODE_ENV`
// as it loads, and a file that stubs it must be first.
beforeAll(async () => {
  (await import('./device-host.native')).measureAsADeviceDoes();
});

/**
 * After each test, one turn of the event loop, as the web setup gives: a file of synchronous cases past 60 s
 * otherwise fails the run with every test green (`Timeout calling "onTaskUpdate"`).
 */
afterEach(async () => {
  cleanup();
  await new Promise<void>((resolve) => void nextTurn(resolve));
});
