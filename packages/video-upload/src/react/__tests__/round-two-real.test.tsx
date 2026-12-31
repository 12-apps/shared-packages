/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation, test-flakiness/no-unconditional-wait --
   `net`, `host` and `log` are the locals of each test. These cases run outside act(), on real timers, with React's
   own scheduling: what they pin is the moment between a commit and the effects that follow it, which act() hides. */
// @vitest-environment jsdom
import { useLayoutEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBoundVideoUpload, type VideoAsset, type VideoUploadState } from '../use-video-upload';
import { FakeXhr, KEY_A, KEY_B, binding, fakeFetch, mp4File, processing, ready } from './harness';

/** R2-code-3 and R2-code-8: an answer in the gap between a commit and the effects after it. */

const wait = (ms = 60) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The upload has been asked for: `pick` reads the file first, and how long that takes is the machine's. */
const sent = () => vi.waitFor(() => expect(FakeXhr.all).toHaveLength(1));

interface Subject {
  id: string;
  asset: VideoAsset | null;
}
interface Host {
  log: string[];
  up: VideoUploadState;
  setSubject: (next: Subject) => void;
  onCommit: (() => void) | undefined;
  root: Root;
}

function host(net: ReturnType<typeof fakeFetch>, first: VideoAsset | null): Host {
  const out = { log: [] as string[] } as Host;
  function Screen() {
    const [subject, setSubject] = useState<Subject>({ id: 'p1', asset: first });
    out.setSubject = setSubject;
    out.up = useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), {
      subject: subject.id,
      initialAsset: subject.asset,
      onChange: (next) => {
        out.log.push(`${subject.id}:${next ? next.status : null}`);
        setSubject((now) => ({ ...now, asset: next }));
      },
    });
    // runs right after the hook's own layout effect, in the same commit
    useLayoutEffect(() => {
      if (subject.id === 'p2') out.onCommit?.();
    }, [subject.id]);
    return null;
  }
  out.root = createRoot(document.createElement('div'));
  out.root.render(<Screen />);
  return out;
}

describe('round 2, outside act()', () => {
  beforeEach(() => {
    FakeXhr.reset();
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = false;
  });
  afterEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('R2-code-3: an upload answered between the commit of another subject and its effects reaches no onChange', async () => {
    const h = host(fakeFetch(), { videoKey: KEY_A, status: 'ready' });
    await wait();
    h.up.pick(mp4File());
    await sent();
    h.onCommit = () => FakeXhr.last().respond(202, processing(KEY_A));
    h.setSubject({ id: 'p2', asset: { videoKey: KEY_B, status: 'ready' } });
    await wait();
    h.root.unmount();
    expect(h.log).toEqual([]);
  });

  it('R2-code-3: a status answered between the commit of another subject and its effects reaches no onChange', async () => {
    const net = fakeFetch();
    const give = net.defer();
    const h = host(net, { videoKey: KEY_A, status: 'processing' });
    await wait();
    h.onCommit = () => give(200, ready(KEY_A));
    h.setSubject({ id: 'p2', asset: { videoKey: KEY_B, status: 'ready' } });
    await wait();
    h.root.unmount();
    expect(h.log).toEqual([]);
  });

  it('R2-code-8: remove() right after the accept and before its commit still tells the host', async () => {
    const h = host(fakeFetch(), null);
    await wait();
    h.up.pick(mp4File());
    await sent();
    FakeXhr.last().respond(202, processing(KEY_A));
    for (let i = 0; i < 20 && h.log.length === 0; i += 1) await Promise.resolve();
    h.up.remove();
    await wait();
    const seen = [h.log, h.up.phase];
    h.root.unmount();
    expect(seen).toEqual([['p1:processing', 'p1:null'], 'empty']);
  });
});
