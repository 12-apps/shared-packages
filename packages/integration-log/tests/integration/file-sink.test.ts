/**
 * The file sink on a real disk: it creates the directory it needs, appends
 * one JSON line per record, and survives rotation — the file moved away
 * between two writes — because it holds no descriptor open.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IntegrationAttempt } from '../../src/core/types';
import { createFileSink } from '../../src/sinks/file';

const T0 = new Date(1_796_292_000_000);

function attempt(id: string): IntegrationAttempt {
  return {
    id,
    integration: 'acme-pay',
    operation: 'charge.create',
    correlation: { payment: 'pay_1' },
    tenantId: null,
    attempt: 1,
    direction: 'outbound',
    startedAt: T0,
    durationMs: 5,
    outcome: 'ok',
    expiresAt: new Date(T0.getTime() + 24 * 3600_000),
  };
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'integration-log-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('the file sink on disk', () => {
  it('creates missing directories and appends one JSON line per record', async () => {
    const path = join(dir, 'nested', 'deeper', 'attempts.jsonl');
    const sink = createFileSink({ path });
    await sink.write(attempt('a1'));
    await sink.write(attempt('a2'));
    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines.map((line) => (JSON.parse(line) as { id: string }).id)).toEqual(['a1', 'a2']);
  });

  it('survives rotation: after the file is moved away, the next write starts a fresh one', async () => {
    const path = join(dir, 'attempts.jsonl');
    const sink = createFileSink({ path });
    await sink.write(attempt('before-rotation'));
    await rm(path);
    await sink.write(attempt('after-rotation'));
    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ id: 'after-rotation' });
  });
});
