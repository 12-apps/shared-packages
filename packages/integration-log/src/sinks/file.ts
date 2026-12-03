/**
 * `@12-apps/integration-log/file` — the file sink: append-only JSONL.
 *
 * Its own subpath because it is the one sink that needs a Node builtin
 * (`node:fs/promises`); the root entry and `./sinks` stay runtime-neutral.
 *
 * ROTATION-SAFE by construction: every write opens the file in append mode,
 * writes one line and closes it (`appendFile`). Nothing holds a descriptor,
 * so when an external rotator (logrotate, a container's log driver) moves
 * the file away, the next write simply creates a fresh one. For rotation by
 * day, pass `path` as a function of the record's start time.
 *
 * Useful on a box with no database and in local development. Not queryable:
 * read the file with your own tools.
 */
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import type { IntegrationLogSink } from '../core/ports';
import type { IntegrationAttempt } from '../core/types';

export interface FileSinkOptions {
  /** A fixed path, or one per record (`(at) => \`logs/attempts-${day(at)}.jsonl\``). */
  readonly path: string | ((startedAt: Date) => string);
  /** Defaults to `integration-log-file`. */
  readonly name?: string;
  /** Injected for tests; defaults to `node:fs/promises` `appendFile`. */
  readonly append?: (path: string, line: string) => Promise<void>;
}

/** `2026-12-03`, in UTC — a ready-made day key for `path`. */
export function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

async function appendCreatingDir(path: string, line: string): Promise<void> {
  try {
    await appendFile(path, line, { encoding: 'utf8', flag: 'a' });
  } catch (error) {
    if ((error as { code?: string }).code !== 'ENOENT') throw error;
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, line, { encoding: 'utf8', flag: 'a' });
  }
}

export function createFileSink(options: FileSinkOptions): IntegrationLogSink {
  const append = options.append ?? appendCreatingDir;
  const pathFor = typeof options.path === 'function' ? options.path : () => options.path as string;
  return {
    name: options.name ?? 'integration-log-file',
    async write(record: IntegrationAttempt) {
      await append(pathFor(record.startedAt), `${JSON.stringify(record)}\n`);
    },
  };
}
