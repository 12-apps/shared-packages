import { spawn, type ChildProcess } from 'node:child_process';
import type { Readable } from 'node:stream';

/**
 * Run ffmpeg or ffprobe: an argument array and no shell, a deadline that kills, and
 * output that cannot grow without bound however much a hostile file makes it print.
 */

/** How much of stderr a failure keeps: its end, where the reason is. */
const STDERR_LIMIT = 4 * 1024;
/** Far above what a probe prints. A longer answer is cut, and then does not parse. */
const STDOUT_LIMIT = 64 * 1024;

/** The file could not be converted. The message is for the log, never for a person. */
export class ConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConversionError';
  }
}

/** One time limit, shared by every process of a conversion. */
export interface Deadline {
  readonly timeoutMs: number;
  /** Milliseconds left; zero or less once it has passed. */
  remaining(): number;
}

export function startDeadline(timeoutMs: number): Deadline {
  const endsAt = performance.now() + timeoutMs;
  return { timeoutMs, remaining: () => endsAt - performance.now() };
}

/** Read the stream to its end, keeping its last `limit` bytes. */
function keepTail(stream: Readable, limit: number): () => string {
  let kept: Buffer = Buffer.alloc(0);
  stream.on('data', (chunk: Buffer) => {
    kept = Buffer.concat([kept, chunk]).subarray(-limit);
  });
  return () => kept.toString('utf8').trim();
}

/**
 * Kill the child and whatever it started. It leads its own process group, so an
 * `ffmpegPath` that is a wrapper script does not leave the real encoder running.
 */
function killGroup(child: ChildProcess): void {
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    // No such group: it has just ended, or the platform has none (Windows).
    child.kill('SIGKILL');
  }
}

/**
 * Run `command` and answer its stdout. Rejects with a {@link ConversionError} when it
 * cannot start, exits with an error or passes the deadline, and in every case only
 * once the process is gone, so its files can be removed safely.
 */
export function runProcess(command: string, args: readonly string[], deadline: Deadline): Promise<string> {
  const timedOut = `passed the ${deadline.timeoutMs} ms timeout and was killed`;
  return new Promise((resolve, reject) => {
    const remaining = deadline.remaining();
    if (remaining <= 0) {
      reject(new ConversionError(`${command} was not started: the ${deadline.timeoutMs} ms timeout has passed`));
      return;
    }
    const child = spawn(command, args, { detached: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = keepTail(child.stdout, STDOUT_LIMIT);
    const stderr = keepTail(child.stderr, STDERR_LIMIT);
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      killGroup(child);
    }, remaining);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new ConversionError(`${command} could not be started: ${error.message}`));
    });
    // `close`, not `exit`: every process holding the pipes has ended by then.
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0 && !killed) {
        resolve(stdout());
        return;
      }
      const ending = killed ? timedOut : `ended with ${signal ?? `code ${code}`}`;
      reject(new ConversionError(`${command} ${ending}: ${stderr() || 'it printed no error'}`));
    });
  });
}
