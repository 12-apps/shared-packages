/**
 * The console sink — the development default. One line per attempt (or one
 * JSON object with `format: 'json'`), on `info` for an `ok` and `warn` for
 * everything else. Not queryable.
 */
import type { IntegrationLogSink } from '../core/ports';
import type { IntegrationAttempt } from '../core/types';

export interface ConsoleLike {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
}

export interface ConsoleSinkOptions {
  /** Defaults to the global `console`. */
  readonly logger?: ConsoleLike;
  /** `line` (default) for people, `json` for a log collector. */
  readonly format?: 'line' | 'json';
  /** Defaults to `integration-log-console`. */
  readonly name?: string;
}

/** `[integration-log] stripe charge.create #2 failure 503 812ms order=o_1 HttpStatus: HTTP 503` */
export function formatAttemptLine(record: IntegrationAttempt): string {
  const correlation = Object.entries(record.correlation)
    .map(([kind, value]) => `${kind}=${value}`)
    .join(' ');
  const parts = [
    '[integration-log]',
    record.direction === 'inbound' ? `<- ${record.integration}` : record.integration,
    record.operation,
    `#${record.attempt}`,
    record.outcome,
    record.response?.status !== undefined ? String(record.response.status) : null,
    `${record.durationMs}ms`,
    correlation || null,
    record.error ? `${record.error.class}: ${record.error.message}` : null,
  ];
  return parts.filter((part): part is string => part !== null).join(' ');
}

export function createConsoleSink(options: ConsoleSinkOptions = {}): IntegrationLogSink {
  const logger = options.logger ?? console;
  const format = options.format ?? 'line';
  return {
    name: options.name ?? 'integration-log-console',
    write(record) {
      const line = format === 'json' ? JSON.stringify(record) : formatAttemptLine(record);
      if (record.outcome === 'ok') logger.info(line);
      else logger.warn(line);
    },
  };
}
