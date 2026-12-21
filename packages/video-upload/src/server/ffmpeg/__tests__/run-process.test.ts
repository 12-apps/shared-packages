import { describe, expect, it } from 'vitest';

import { ConversionError, runProcess, startDeadline } from '../run-process';

/** Run a script in this same Node, as the child process. */
function node(script: string, timeoutMs = 10_000): Promise<string> {
  return runProcess(process.execPath, ['-e', script], startDeadline(timeoutMs));
}

describe('runProcess', () => {
  it('answers what the process printed', async () => {
    await expect(node("console.log('hello')")).resolves.toBe('hello');
  });

  it('hands every argument over as it is, through no shell', async () => {
    const hostile = '$(touch /tmp/never); `id` | cat > x';
    const printed = await runProcess(
      process.execPath,
      ['-e', 'console.log(process.argv[1])', hostile],
      startDeadline(10_000),
    );
    expect(printed).toBe(hostile);
  });

  it('keeps the end of a long stderr, and no more than 4 KB of it', async () => {
    const script = "process.stderr.write('x'.repeat(300000) + 'the reason', () => process.exit(3))";
    const failure = await node(script).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ConversionError);
    const { message } = failure as ConversionError;
    expect(message).toContain('ended with code 3');
    expect(message.endsWith('the reason')).toBe(true);
    expect(message.length).toBeLessThan(4 * 1024 + 200);
  });

  it('says which binary could not be started', async () => {
    await expect(runProcess('/nowhere/ffmpeg', [], startDeadline(1000))).rejects.toThrow(
      /\/nowhere\/ffmpeg could not be started: .*ENOENT/,
    );
  });

  it('starts nothing once the deadline has passed', async () => {
    const late = { timeoutMs: 5, remaining: () => 0 };
    await expect(runProcess('/nowhere/ffmpeg', [], late)).rejects.toThrow(/was not started: the 5 ms timeout/);
  });
});
