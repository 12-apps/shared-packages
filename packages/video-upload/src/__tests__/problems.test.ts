import { describe, expect, it } from 'vitest';

import { EN_US_VIDEO_UPLOAD_MESSAGES } from '../en-US';
import { VIDEO_UPLOAD_MESSAGES } from '../locales';
import {
  VIDEO_FAILURE_REASONS,
  VIDEO_UPLOAD_PROBLEMS,
  VIDEO_UPLOAD_PROBLEM_STATUS,
  VideoUploadProblemError,
  isVideoUploadProblem,
  megabytesOf,
} from '../problems';
import { PT_BR_VIDEO_UPLOAD_MESSAGES } from '../pt-BR';

const CONTEXT = { maxBytes: 50 * 1024 * 1024, maxSeconds: 60, maxPerScope: 10 };

describe('the refusal taxonomy', () => {
  it('gives every problem a status, and every failure reason is a problem', () => {
    expect(Object.keys(VIDEO_UPLOAD_PROBLEM_STATUS).sort()).toEqual([...VIDEO_UPLOAD_PROBLEMS].sort());
    for (const reason of VIDEO_FAILURE_REASONS) expect(VIDEO_UPLOAD_PROBLEMS).toContain(reason);
  });

  it('carries the problem and its status on the error', () => {
    const error = new VideoUploadProblemError('too_large', 'big');
    expect(error.status).toBe(413);
    expect(error.problem).toBe('too_large');
    expect(isVideoUploadProblem(error)).toBe(true);
    expect(isVideoUploadProblem(new Error('x'))).toBe(false);
  });
});

describe('the copy packs', () => {
  it('state every problem in both languages', () => {
    for (const pack of [PT_BR_VIDEO_UPLOAD_MESSAGES, EN_US_VIDEO_UPLOAD_MESSAGES]) {
      const messages = pack(CONTEXT);
      expect(Object.keys(messages).sort()).toEqual([...VIDEO_UPLOAD_PROBLEMS].sort());
      for (const sentence of Object.values(messages)) expect(sentence.length).toBeGreaterThan(10);
    }
    expect(VIDEO_UPLOAD_MESSAGES['pt-BR']).toBe(PT_BR_VIDEO_UPLOAD_MESSAGES);
    expect(VIDEO_UPLOAD_MESSAGES['en-US']).toBe(EN_US_VIDEO_UPLOAD_MESSAGES);
  });

  it("name the host's limits, never a fixed number", () => {
    const pt = PT_BR_VIDEO_UPLOAD_MESSAGES({ maxBytes: 1.5 * 1024 * 1024, maxSeconds: 45, maxPerScope: 3 });
    expect(pt.too_large).toContain('1,5 MB');
    expect(pt.too_long).toContain('45 segundos');
    expect(pt.too_many_videos).toContain('3 vídeos');
    const en = EN_US_VIDEO_UPLOAD_MESSAGES(CONTEXT);
    expect(en.too_large).toContain('50 MB');
    expect(en.too_long).toContain('60 seconds');
    expect(en.too_many_videos).toContain('10 videos');
  });

  it('rounds a size to one decimal', () => {
    expect(megabytesOf(50 * 1024 * 1024)).toBe(50);
    expect(megabytesOf(1_000_000)).toBe(1);
  });
});
