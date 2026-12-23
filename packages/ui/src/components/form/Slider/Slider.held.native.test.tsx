/**
 * The end a person holds after it passes the other one, beside the web Slider.
 *
 * The host takes the value, rounds it or caps it, at once or late, and the next
 * key must still move the end the person was moving.
 */
import { describe, it, vi } from 'vitest';

import { accepts, ANSWERS, each, expectLikeWeb, notingAdjust, runHostClock, type Host } from './__tests__/like-web.fixture';
import { Slider } from './Slider.native';

vi.mock('react-native', async (importOriginal) => notingAdjust(await importOriginal<typeof import('react-native')>()));

const HOSTS: Record<string, Host> = {
  accepts,
  'rounds up to 5': each((value) => Math.ceil(value / 5) * 5),
  'caps at 42': each((value) => Math.min(42, value)),
};

describe('Slider (native) keeps the end the person holds', () => {
  runHostClock();

  describe.each(Object.keys(ANSWERS))('answering %s', (when) => {
    it.each(Object.entries(HOSTS))('under a host that %s', async (_host, host) => {
      await expectLikeWeb(Slider, host, when);
    });
  });
});
