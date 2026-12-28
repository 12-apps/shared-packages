import { describe, expect, it } from 'vitest';

import { ConversionError, runProcess, startDeadline } from '../run-process';

/** Run a shell script as the child process. Node itself needs more memory than the limit. */
function sh(script: string, ...args: string[]): Promise<string> {
  return runProcess('sh', ['-c', script, 'sh', ...args], startDeadline(10_000));
}

describe('runProcess', () => {
  it('answers what the process printed', async () => {
    await expect(sh('echo hello')).resolves.toBe('hello');
  });

  it('hands every argument over as it is, never as shell text', async () => {
    const hostile = ['$(touch /tmp/never); `id` | cat > x', '', "a 'b' \"c\"\n*", '-c'];
    const printed = await sh('printf "[%s]" "$@"', ...hostile);
    expect(printed).toBe(hostile.map((arg) => `[${arg}]`).join(''));
  });

  it('runs a command whose path is hostile, as a name and never as shell text', async () => {
    const path = '/nowhere/$(echo ran >&2); echo ran; "x';
    const failure = await runProcess(path, [], startDeadline(10_000)).catch((error: unknown) => error);
    expect((failure as Error).message.replaceAll(path, 'PATH')).toMatch(/^PATH could not be started: .*exec: PATH: not found$/);
  });

  it('starts the process with 1500 MiB of address space, soft and hard, and two arenas', async () => {
    const limits = await sh('ulimit -Sv; ulimit -Hv; echo "$MALLOC_ARENA_MAX"');
    expect(limits).toBe('1536000\n1536000\n2');
  });

  it.each([
    'Error submitting packet to decoder: Cannot allocate memory',
    'x264 [error]: malloc of size 9000000 failed',
    '[h264 @ 0x55] get_buffer() failed',
    'pthread_create failed: Resource temporarily unavailable',
  ])('fails a process that says "%s" and still exits with 0', async (said) => {
    // Said early, in two halves, and buried under more than is kept.
    const script = 'printf "%s" "$1" >&2; sleep 0.1; echo "$2" >&2; head -c 300000 /dev/zero | tr "\\0" x >&2';
    await expect(sh(script, said.slice(0, -12), said.slice(-12))).rejects.toThrow(/ended with code 0, out of memory/);
  });

  it('takes what a process wrote when it complains of a damaged picture alone', async () => {
    const script = 'echo "[h264 @ 0x55] error while decoding MB 3 4, bytestream -5" >&2; echo done';
    await expect(sh(script)).resolves.toBe('done');
  });

  it('keeps the end of a long stderr, and no more than 4 KB of it', async () => {
    const script = 'head -c 300000 /dev/zero | tr "\\0" x >&2; printf "the reason" >&2; exit 3';
    const failure = await sh(script).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ConversionError);
    const { message } = failure as ConversionError;
    expect(message).toContain('ended with code 3');
    expect(message.endsWith('the reason')).toBe(true);
    expect(message.length).toBeLessThan(4 * 1024 + 200);
  });

  it('says which binary could not be started', async () => {
    await expect(runProcess('/nowhere/ffmpeg', [], startDeadline(1000))).rejects.toThrow(
      /\/nowhere\/ffmpeg could not be started: .*not found/,
    );
  });

  it('starts nothing once the deadline has passed', async () => {
    const late = { timeoutMs: 5, remaining: () => 0 };
    await expect(runProcess('/nowhere/ffmpeg', [], late)).rejects.toThrow(/was not started: the 5 ms timeout/);
  });
});
