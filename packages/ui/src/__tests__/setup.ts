import "@testing-library/jest-dom/vitest";

import { afterEach } from "vitest";

/** Kept before any test fakes the timers. */
const nextTurn = setImmediate;

/**
 * One turn of the event loop after each test. A file of synchronous cases never
 * gives one, so past 60 s on a slow runner the worker misses vitest's own
 * replies and the run fails with every test green (`Timeout calling "onTaskUpdate"`).
 */
afterEach(() => new Promise<void>((resolve) => void nextTurn(resolve)));
