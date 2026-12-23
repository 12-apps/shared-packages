# @12-apps/device-copy

A device's own offline copy of a server document. The copy is drawn before any
network call, replaced only by a newer `generatedAt`, re-read on a realtime
hint, and carries the clock skew measured at each good sync.

The package reads no network, opens no socket and arms no timer. The host hands
in the read, the blob download, the hint subscription and the timer, and keeps
its own endpoints, payloads and policy. No framework, no runtime dependency.

## Exports

| export | what it does |
|---|---|
| `indexedDbCopyStore({ name })` | the copy, its last touch and its blobs in IndexedDB |
| `memoryCopyStore()` | the same calls over maps |
| `recovering(store, isCopy)` | reads an empty, corrupt or unreadable database as empty |
| `syncCopy(input)` | one sync: blobs first, then the copy, then the prune |
| `isNewer(next, held)` | whether a `generatedAt` is newer than the held one |
| `syncMark`, `serverNow`, `clockWentBack`, `outOfTouchMs` | the clock a good sync leaves |
| `serialQueue(onError)` | one sync at a time, in order |
| `watchForChanges(input)` | read at start, on every hint, when the channel opens, and on a timer only while it is down |

## Use

```ts
import { indexedDbCopyStore, recovering, serialQueue, syncCopy, watchForChanges, type Copy } from '@12-apps/device-copy';

type Board = { generatedAt: string; items: string[] };

const store = recovering(indexedDbCopyStore<Copy<Board>>({ name: 'board' }), isBoardCopy);
const queue = serialQueue(report);

const stop = watchForChanges({
  subscribe: (listener) => mySocket.subscribe(listener),
  every: (ms, run) => {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
  fallbackMs: 60_000,
  refetch: async () => {
    const read = await readBoard();
    const deviceAt = Date.now();
    queue.run(async () => {
      await syncCopy({ key: 'main', read, deviceAt, store, generatedAt: (doc) => doc.generatedAt });
    });
  },
});
```

## Storage layout

IndexedDB version 1, one database per host (the `name` the host gives), two
object stores, `copies` and `blobs` (both renameable). `copies` holds each key's
copy and, under `<key>#touch`, the instant the device was last in touch, so a key
never holds a `#`. A device that already holds a copy depends on this layout:
changing it loses the copy.

## Browsers

Compiled to `es2020`, `chrome87`, `edge88`, `firefox78`, `safari14`.

`dist` holds one JavaScript file per source module, and the root entry only
re-exports them: a host's bundler can leave a part a screen does not use out of
that screen's chunk.
