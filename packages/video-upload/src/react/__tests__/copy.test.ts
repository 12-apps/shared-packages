import { describe, expect, it } from 'vitest';

import { VIDEO_FAILURE_CAUSES, VIDEO_UPLOAD_PROBLEMS } from '../../problems';
import { failureOf, failureOfState, problemOf } from '../failures';
import { webVideoUploadMessages } from '../locales';
import { MB } from './harness';

const context = { maxBytes: 50 * MB, maxSeconds: 20, maxPerScope: 10 };
const WEB_ONLY = ['network_lost', 'offline', 'session_expired', 'unavailable', 'unreadable_file', 'video_gone', 'status_unreachable', 'conversion_slow'] as const;
const kinds = () => [...VIDEO_UPLOAD_PROBLEMS, ...VIDEO_FAILURE_CAUSES, ...WEB_ONLY];

describe('the sentences of the browser half', () => {
  it.each(['pt-BR', 'en-US'] as const)('%s: every refusal, cause and web-only failure has its own sentence', (locale) => {
    const messages = webVideoUploadMessages(locale, context);
    const sentences = kinds().map((kind) => messages[kind]);
    for (const sentence of sentences) expect(sentence.trim().length).toBeGreaterThan(10);
    expect(new Set(sentences).size).toBe(kinds().length);
  });

  it('the two languages differ for every kind', () => {
    const pt = webVideoUploadMessages('pt-BR', context);
    const en = webVideoUploadMessages('en-US', context);
    for (const kind of kinds()) expect(pt[kind]).not.toBe(en[kind]);
  });

  it('names the host limits, never a number of its own', () => {
    const pt = webVideoUploadMessages('pt-BR', { maxBytes: 7 * MB, maxSeconds: 13, maxPerScope: 3 });
    expect(pt.too_large).toContain('7');
    expect(pt.too_long).toContain('13');
    expect(pt.too_many_videos).toContain('3');
  });

  it("the host's own words win over the package's", () => {
    const messages = webVideoUploadMessages('en-US', context, { offline: 'No signal.' });
    expect(messages.offline).toBe('No signal.');
    expect(messages.network_lost).not.toBe('No signal.');
  });
});

describe('failures', () => {
  const messages = webVideoUploadMessages('pt-BR', context);

  it('only what may pass by itself can be retried', () => {
    const retryable = kinds().filter((kind) => failureOf(kind, messages).retryable).sort();
    expect(retryable).toEqual(['conversion_slow', 'network_lost', 'offline', 'session_expired', 'source_unreachable', 'status_unreachable', 'unavailable']);
  });

  it('a slow conversion is told as one: no server out of reach, and no notification promised', () => {
    for (const locale of ['pt-BR', 'en-US'] as const) {
      const sentence = webVideoUploadMessages(locale, context).conversion_slow;
      expect(sentence).not.toMatch(/servidor|server|notific|avis|notify|let you know/i);
      expect(sentence).not.toBe(webVideoUploadMessages(locale, context).unavailable);
    }
  });

  it('a known cause gives its sentence, an unknown or absent one the reason sentence', () => {
    expect(failureOfState({ reason: 'conversion_failed', cause: 'format_unsupported' }, messages).message).toBe(
      messages.format_unsupported,
    );
    expect(failureOfState({ reason: 'conversion_failed', cause: 'a_cause_from_a_newer_server' }, messages).message).toBe(
      messages.conversion_failed,
    );
    expect(failureOfState({ reason: 'conversion_failed' }, messages).kind).toBe('conversion_failed');
  });

  it('reads a refusal body only when its problem is one it knows', () => {
    expect(problemOf({ error: 'x', problem: 'too_large' }, VIDEO_UPLOAD_PROBLEMS)).toBe('too_large');
    expect(problemOf({ error: 'x', problem: 'brand_new' }, VIDEO_UPLOAD_PROBLEMS)).toBeNull();
    expect(problemOf(null, VIDEO_UPLOAD_PROBLEMS)).toBeNull();
    expect(problemOf('text', VIDEO_UPLOAD_PROBLEMS)).toBeNull();
  });
});
