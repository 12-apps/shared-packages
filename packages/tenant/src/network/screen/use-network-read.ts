/**
 * The tree's read and its live events (FUT-9278). The tree is read once; a
 * host that gives `live` then hands each event in, and it is applied to the
 * places held (`./live`), never re-read for. An event that comes while a read
 * is on its way waits for the answer and is applied over it. When an event
 * asks for a quiet read (a `resync`, or a change the event alone cannot tell
 * whole), that is decided against the places it was applied to, and the read
 * starts once no read is on its way: the tree stays on screen, with its panel
 * and what is folded, and only the places change; a quiet read that fails
 * keeps the tree as it is.
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';

import type { TenantNetworkLiveEvent, TenantNetworkTreePlace } from '../client-types';
import type { TenantNetworkLiveConfig, TenantNetworkWebConfig } from '../react-config';
import { applyLiveEvents } from './live';
import { readNetworkTree } from './read';

export type Read =
  | { readonly state: 'loading' }
  | {
      readonly state: 'failed';
      readonly message: string;
      readonly retry: boolean;
    }
  | {
      readonly state: 'ready';
      readonly places: readonly TenantNetworkTreePlace[];
      readonly truncated: boolean;
    };

export type Ready = Extract<Read, { state: 'ready' }>;

const LOADING: Read = { state: 'loading' };

/**
 * The read held in a ref as well as drawn: `set` applies a change to the ref
 * at once, so two events delivered before React draws each see the places
 * the other left.
 */
function useHeldState(): [Read, RefObject<Read>, Dispatch<SetStateAction<Read>>] {
  const [read, setView] = useState<Read>(LOADING);
  const state = useRef<Read>(LOADING);
  const set = useCallback((action: SetStateAction<Read>): void => {
    const next = typeof action === 'function' ? action(state.current) : action;
    if (next === state.current) return;
    state.current = next;
    setView(next);
  }, []);
  return [read, state, set];
}

/** The host's channel, subscribed once; `onEvent` is always the latest. */
function useLiveEvents(live: TenantNetworkLiveConfig | undefined, onEvent: (event: TenantNetworkLiveEvent) => void): void {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    if (!live) return undefined;
    return live.subscribe((event) => handler.current(event));
  }, [live]);
}

/** The tree's read: loading, failed (with or without a retry), or ready; kept current by `config.live`. */
export function useNetworkRead(config: TenantNetworkWebConfig): [Read, Dispatch<SetStateAction<Read>>, () => Promise<void>] {
  const { copy, live } = config;
  const [read, state, set] = useHeldState();
  const reading = useRef(0);
  const answered = useRef<((current: Read) => Read)[]>([]);
  const waiting = useRef<TenantNetworkLiveEvent[]>([]);
  const resyncDue = useRef(false);

  /** Events applied to the places held now; a quiet read asked for is kept until no read is on its way. */
  const apply = useCallback(
    (events: readonly TenantNetworkLiveEvent[]): void => {
      const current = state.current;
      if (current.state !== 'ready' || events.length === 0) return;
      const applied = applyLiveEvents(current.places, events);
      if (applied.places !== current.places) set({ ...current, places: applied.places });
      if (applied.resync) resyncDue.current = true;
    },
    [set],
  );

  const resyncRef = useRef<() => void>(() => undefined);

  // Each read's answer waits for the reads still on their way, then all are
  // applied in the order they came, then the events that waited, then a quiet
  // read if one was asked for: no answer is dropped and no read is skipped.
  const settle = useCallback(
    (next: (current: Read) => Read): void => {
      answered.current.push(next);
      reading.current -= 1;
      if (reading.current > 0) return;
      const steps = answered.current;
      const events = waiting.current;
      answered.current = [];
      waiting.current = [];
      set(steps.reduce((each, step) => step(each), state.current));
      apply(events);
      resyncRef.current();
    },
    [set, apply],
  );

  const load = useCallback(async (): Promise<void> => {
    reading.current += 1;
    set(LOADING);
    const outcome = await readNetworkTree(config, 'tenant-network.read');
    if (outcome.state === 'ready') settle(() => outcome);
    else if (outcome.state === 'forbidden') settle(() => ({ state: 'failed', message: copy.readForbidden, retry: false }));
    else settle(() => ({ state: 'failed', message: outcome.message, retry: true }));
  }, [config, copy, set, settle]);

  const resync = useCallback(async (): Promise<void> => {
    resyncDue.current = false;
    reading.current += 1;
    const outcome = await readNetworkTree(config, 'tenant-network.resync');
    settle((current) => (outcome.state === 'ready' && current.state === 'ready' ? outcome : current));
  }, [config, settle]);

  useEffect(() => {
    resyncRef.current = () => {
      if (resyncDue.current && reading.current === 0 && state.current.state === 'ready') void resync();
    };
  }, [resync]);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveEvents(live, (event) => {
    if (reading.current > 0) waiting.current.push(event);
    else {
      apply([event]);
      resyncRef.current();
    }
  });

  return [read, set, load];
}
