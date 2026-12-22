import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import type { Readable } from 'node:stream';

import { VideoUploadConfigError } from '../../limits';
import type { VideoFailureCause } from '../../problems';

/**
 * Run ffmpeg or ffprobe: under a memory limit the kernel holds, with a deadline that
 * kills, and with output that cannot grow without bound however much a hostile file
 * makes it print.
 */

/**
 * The most memory one process may ask for, in KiB: 1500 MiB of address space. No option of
 * ffmpeg bounds its total, and a file within the upload limit can fill gigabytes with empty
 * tags. A 4K clip needs up to 1070 MiB, of which about 600 are really used.
 */
const MEMORY_LIMIT_KIB = 1500 * 1024;

const SHELL = '/bin/sh';
const SET_LIMIT = `ulimit -v ${MEMORY_LIMIT_KIB}`;

/**
 * Sets the limit, then becomes the command, so the process id is the command's own. The
 * command and its arguments are the shell's `$0` and `$@`: data, never read as shell text.
 * glibc otherwise reserves 64 MiB of address space for nearly every thread.
 */
const LIMITED = `${SET_LIMIT} && export MALLOC_ARENA_MAX=2 && exec "$0" "$@"`;

/** What a shell exits with when the command is not there, or cannot be run. */
const NOT_STARTED = [126, 127];

/**
 * How a process says it ran out: glibc's and musl's words for `ENOMEM`, x264's, what a
 * thread library says when it cannot make a thread (`EAGAIN`: "Resource temporarily
 * unavailable"), and what a decoder says when it gets no room for a picture. A damaged
 * picture prints none of them.
 */
const OUT_OF_MEMORY = /allocat|out of memory|malloc of size|get_buffer\(\) failed|temporarily unavailable/i;
/** Longer than any of those, to find one cut between two reads. */
const LONGEST_PHRASE = 64;

/** How much of stderr a failure keeps: its end, where the reason is. */
const STDERR_LIMIT = 4 * 1024;
/** Far above what a probe prints. A longer answer is cut, and then does not parse. */
const STDOUT_LIMIT = 64 * 1024;

/** The file could not be converted. The message is for the log, never for a person. */
export class ConversionError extends Error {
  /** Why, when what the process printed says so in words this package recognises. */
  readonly failureCause?: VideoFailureCause;

  constructor(message: string, failureCause?: VideoFailureCause) {
    super(message);
    this.name = 'ConversionError';
    if (failureCause) this.failureCause = failureCause;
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

/**
 * Throws a {@link VideoUploadConfigError} where the memory limit cannot be set. Only Linux
 * is taken: Windows has no such limit, and macOS does not hold a process to it.
 */
export function checkMemoryLimit(): void {
  const needs = 'The ffmpeg transcoder runs only where it can limit the memory of ffmpeg';
  if (process.platform !== 'linux') {
    throw new VideoUploadConfigError(`${needs}: on Linux, not on ${process.platform}.`);
  }
  const { status, error, stderr } = spawnSync(SHELL, ['-c', SET_LIMIT], { encoding: 'utf8' });
  if (status !== 0) {
    throw new VideoUploadConfigError(`${needs}. "${SET_LIMIT}" failed: ${error?.message ?? stderr.trim()}`);
  }
}

/** Read the stream to its end, keeping its last `limit` bytes. */
function keepTail(stream: Readable, limit: number): () => string {
  let kept: Buffer = Buffer.alloc(0);
  stream.on('data', (chunk: Buffer) => {
    kept = Buffer.concat([kept, chunk]).subarray(-limit);
  });
  return () => kept.toString('utf8').trim();
}

/** Watch the stream to its end for a sign that memory ran out. */
function watchMemory(stream: Readable): () => boolean {
  let last = '';
  let ranOut = false;
  stream.on('data', (chunk: Buffer) => {
    const text = last + chunk.toString('latin1');
    ranOut ||= OUT_OF_MEMORY.test(text);
    last = text.slice(-LONGEST_PHRASE);
  });
  return () => ranOut;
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

function describeEnding(code: number | null, signal: string | null, ranOut: boolean): string {
  if (code !== null && NOT_STARTED.includes(code)) return 'could not be started';
  return `ended with ${signal ?? `code ${code}`}${ranOut ? ', out of memory' : ''}`;
}

/**
 * Run `command` and answer its stdout. Rejects with a {@link ConversionError} when it
 * cannot start, exits with an error, runs out of memory or passes the deadline, and in
 * every case only once the process is gone, so its files can be removed safely.
 *
 * Running out of memory is looked for in what it prints: ffmpeg can lose most of the
 * pictures to it, write the rest and still exit with 0.
 */
export function runProcess(command: string, args: readonly string[], deadline: Deadline): Promise<string> {
  const timedOut = `passed the ${deadline.timeoutMs} ms timeout and was killed`;
  return new Promise((resolve, reject) => {
    const remaining = deadline.remaining();
    if (remaining <= 0) {
      reject(new ConversionError(`${command} was not started: the ${deadline.timeoutMs} ms timeout has passed`));
      return;
    }
    const limited = ['-c', LIMITED, command, ...args];
    const child = spawn(SHELL, limited, { detached: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = keepTail(child.stdout, STDOUT_LIMIT);
    const stderr = keepTail(child.stderr, STDERR_LIMIT);
    const ranOut = watchMemory(child.stderr);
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
      if (code === 0 && !killed && !ranOut()) {
        resolve(stdout());
        return;
      }
      const ending = killed ? timedOut : describeEnding(code, signal, ranOut());
      reject(new ConversionError(`${command} ${ending}: ${stderr() || 'it printed no error'}`));
    });
  });
}
