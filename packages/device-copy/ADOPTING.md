# Adopting @12-apps/device-copy

A **leaf library**, not a plugin: no manifest, no routes, no tables, no env.
Adopting it is an import and a few injected ports.

| Surface | Export | What the host does |
|---|---|---|
| **Store** | `indexedDbCopyStore`, `memoryCopyStore`, `recovering` | names the database and says what a copy looks like |
| **Sync** | `syncCopy`, `serialQueue`, `isNewer` | hands in the document it read, its stamp and the blob download |
| **Watch** | `watchForChanges` | hands in its hint subscription, its read and its timer |
| **Clock** | `syncMark`, `serverNow`, `clockWentBack`, `outOfTouchMs` | decides what to do when the copy cannot be trusted |
| **Prisma / manifest** | none | deliberate: nothing to mount or migrate; an argued exemption in `.wiring-conformance.json` |

## Host rules

1. **Name your own database.** One per screen kind. Keep the name: a new name
   leaves the old copy behind.
2. **Say what a copy is.** Wrap the store in `recovering` with your `isCopy`
   guard, so a corrupt or old record reads as empty.
3. **Storage can be missing.** A private window or a locked-down browser may
   refuse IndexedDB. `recovering` reads that as empty; a write still rejects, so
   catch it (the `serialQueue` `onError` does). Where the `indexedDB` global
   does not exist at all (a server render), creating the store throws.
4. **Ship `generatedAt` from the server.** Without a readable stamp every read
   counts as new.
5. **Bound your blob download.** The package sets no timeout.
