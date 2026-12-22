import { describe, expect, it } from 'vitest';

import { VIDEO_FAILURE_CAUSE_MESSAGES } from '../locales';
import { videoStateSchema, videoStatusReadSchema } from '../lifecycle';
import { VIDEO_FAILURE_CAUSES } from '../problems';

describe('a failure cause', () => {
  it('rides beside the reason, and a 1.2.0 body with none still reads', () => {
    expect(videoStateSchema.parse({ status: 'failed', reason: 'conversion_failed' })).toEqual({
      status: 'failed',
      reason: 'conversion_failed',
    });
    for (const cause of VIDEO_FAILURE_CAUSES) {
      expect(
        videoStateSchema.parse({
          status: 'failed',
          reason: 'conversion_failed',
          cause,
        }),
      ).toMatchObject({ cause });
    }
  });

  it('is refused when it is not one this package knows, so a typo never reaches a host store', () => {
    expect(
      videoStateSchema.safeParse({
        status: 'failed',
        reason: 'conversion_failed',
        cause: 'x',
      }).success,
    ).toBe(false);
    expect(
      videoStatusReadSchema('videos').safeParse({
        data: {
          videoKey: 'k',
          status: 'failed',
          reason: 'conversion_failed',
          cause: 'x',
        },
      }).success,
    ).toBe(false);
  });

  it('has a sentence of its own in each language, none empty and none the same', () => {
    const spoken = {
      'pt-BR': VIDEO_FAILURE_CAUSE_MESSAGES['pt-BR'](),
      'en-US': VIDEO_FAILURE_CAUSE_MESSAGES['en-US'](),
    };
    for (const messages of Object.values(spoken)) {
      expect(Object.keys(messages).sort()).toEqual([...VIDEO_FAILURE_CAUSES].sort());
      expect(new Set(Object.values(messages)).size).toBe(VIDEO_FAILURE_CAUSES.length);
      for (const sentence of Object.values(messages)) expect(sentence.length).toBeGreaterThan(20);
    }
    expect(spoken['pt-BR'].resolution_too_high).not.toBe(spoken['en-US'].resolution_too_high);
  });
});
