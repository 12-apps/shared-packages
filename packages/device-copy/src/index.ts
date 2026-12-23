/**
 * `@12-apps/device-copy` — a device's own offline copy of a server document.
 *
 * Domain-free and I/O-free: every read, write, socket and timer is handed in
 * by the host, which keeps its own endpoints, payloads and policy.
 */
export { clockWentBack, outOfTouchMs, serverNow, syncMark, type SyncMark } from "./clock";
export { isNewer } from "./freshness";
export { indexedDbCopyStore, type IndexedDbCopyStoreOptions } from "./indexeddb";
export { serialQueue, type SerialQueue } from "./serial";
export { memoryCopyStore, recovering, type CopyStore } from "./store";
export { DEFAULT_PARALLEL, syncCopy, type Copy, type SyncResult } from "./sync";
export { watchForChanges, type Every, type HintListener } from "./watch";
