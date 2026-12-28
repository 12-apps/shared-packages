/**
 * The tree's read and its live events (FUT-9278). The tree is read once; a
 * host that gives `live` then hands each event in, and it is applied to the
 * places held (`./live`), never re-read for. An event that comes while a read
 * is on its way waits for the answer and is applied over it. A `resync` (the
 * host's channel came back after a gap) reads again quietly: the tree stays on
 * screen, with its panel and what is folded, and only the places change; a
 * quiet read that fails keeps the tree as it is. A place that comes into reach
 * not created (moved in, with what is below it) is added and read again for
 * quietly the same way.
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

import type { TenantNetworkLiveEvent, TenantNetworkTreePlace } from '../client-types';
import type { TenantNetworkWebConfig } from '../react-config';
import { applyLiveEvent, comesIntoReach } from './live';
import { readNetworkTree } from './read';

export type Read =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly message: string; readonly retry: boolean }
  | { readonly state: 'ready'; readonly places: readonly TenantNetworkTreePlace[]; readonly truncated: boolean };

export type Ready = Extract<Read, { state: 'ready' }>;

type Places = readonly TenantNetworkTreePlace[];

const applyAll = (places: Places, events: readonly TenantNetworkLiveEvent[]): Places => events.reduce(applyLiveEvent, places);

function withEvents(read: Read, events: readonly TenantNetworkLiveEvent[]): Read {
  if (read.state !== 'ready' || events.length === 0) return read;
  const places = applyAll(read.places, events);
  return places === read.places ? read : { ...read, places };
}

/** The tree's read: loading, failed (with or without a retry), or ready; kept current by `config.live`. */
export function useNetworkRead(config: TenantNetworkWebConfig): [Read, Dispatch<SetStateAction<Read>>, () => Promise<void>] {
  const { copy, live } = config;
  const [read, setRead] = useState<Read>({ state: 'loading' });
  const reading = useRef(0);
  const answered = useRef<((current: Read) => Read)[]>([]);
  const waiting = useRef<TenantNetworkLiveEvent[]>([]);
  const latest = useRef(read);

  useEffect(() => {
    latest.current = read;
  }, [read]);

  // Each read's answer waits for the reads still on their way, then all are
  // applied in the order they came, and the events after them: no answer is
  // dropped, so a resync during the first read cannot leave it loading.
  const settle = useCallback((next: (current: Read) => Read): void => {
    answered.current.push(next);
    reading.current -= 1;
    if (reading.current > 0) return;
    const steps = answered.current;
    const events = waiting.current;
    answered.current = [];
    waiting.current = [];
    setRead((current) => withEvents(steps.reduce((each, step) => step(each), current), events));
  }, []);

  const load = useCallback(async (): Promise<void> => {
    reading.current += 1;
    setRead({ state: 'loading' });
    const outcome = await readNetworkTree(config, 'tenant-network.read');
    if (outcome.state === 'ready') settle(() => outcome);
    else if (outcome.state === 'forbidden') settle(() => ({ state: 'failed', message: copy.readForbidden, retry: false }));
    else settle(() => ({ state: 'failed', message: outcome.message, retry: true }));
  }, [config, copy, settle]);

  const resync = useCallback(async (): Promise<void> => {
    reading.current += 1;
    const outcome = await readNetworkTree(config, 'tenant-network.resync');
    settle((current) => (outcome.state === 'ready' && current.state === 'ready' ? outcome : current));
  }, [config, settle]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!live) return undefined;
    return live.subscribe((event) => {
      if (event.kind === 'resync') return void resync();
      const held = latest.current;
      if (reading.current > 0) waiting.current.push(event);
      else setRead((current) => withEvents(current, [event]));
      if (held.state === 'ready' && comesIntoReach(held.places, event)) void resync();
    });
  }, [live, resync]);

  return [read, setRead, load];
}
