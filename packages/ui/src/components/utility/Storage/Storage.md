# Storage

The small values a screen keeps across reloads (the last answer it read, a
choice the person made), on the web and on React Native, without a screen
touching `localStorage` itself.

```tsx
import { useStorage } from '@12-apps/ui/utility/Storage';

function useLastAnswer(key: string, answer: Answer | undefined): Answer | null {
  const storage = useStorage();
  // Synchronous: read at mount, before the first paint.
  const [saved] = useState(() => parse(storage.getItem(key)));
  useEffect(() => {
    if (answer !== undefined) storage.setItem(key, JSON.stringify(answer));
  }, [storage, key, answer]);
  return saved;
}
```

## API

| export | |
|---|---|
| `useStorage(): FollowedStorage` | The bound store, else the platform default (below). |
| `StorageProvider` | `binding: UiStorage`: the host's own store for every screen below. Mount it once. |
| `UiStorage` | `getItem(key): string \| null`, `setItem(key, value): void`, `removeItem(key): void`, and `subscribe?` for a bound store that tells of its own changes. |
| `FollowedStorage` | A `UiStorage` whose `subscribe(key, onChange): () => void` is always there (below). |

Every call is synchronous and **never throws**: a store that refuses (a browser
in private mode, a full quota, no store at all, or a host binding that throws)
reads `null` and writes nothing, so a screen needs no try/catch.

## Following a key

`subscribe(key, onChange)` calls `onChange` with the value after each write of
that key, or `null` once it is forgotten, and returns the function that ends it:

```tsx
function useDraftMode(): 'auto' | 'manual' {
  const storage = useStorage();
  const follow = useCallback((onChange: () => void) => storage.subscribe('draft-mode', onChange), [storage]);
  return useSyncExternalStore(follow, () => (storage.getItem('draft-mode') === 'manual' ? 'manual' : 'auto'));
}
```

It tells of every write made through `useStorage()` in this tab and, on the web,
of the ones another tab makes. A `localStorage.setItem` called directly in this
tab is not told: write through the store. A value the store **refused** is told
too, though `getItem` never returns it: keep what `onChange` got when the choice
must hold until the page reloads. A bound store with a `subscribe` of its own is
followed through that one alone, and the paragraph below is then up to it.

A listener may write the key again, end itself or start another one while it is
called: one ended meanwhile is not called, and nobody hears an older value after
a newer one. A listener that throws stops neither the write nor the others. Its
error is not swallowed: it is thrown again just after, uncaught, so the page's
`error` event has it on the web and the app's global error handler on React
Native, as with an error in a press handler.

## Web

With no provider: the browser's `localStorage`, read on every call (a page that
gains or loses it later is met as it is then). A bound provider wins.

## React Native

With no provider: a map that lives as long as the process. React Native has no
synchronous store of its own, so a value outlives a restart only when the host
binds one, for example an MMKV instance:

```tsx
const storage = new MMKV();
const binding = { getItem: (k) => storage.getString(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) };

<StorageProvider binding={binding}>{app}</StorageProvider>
```

The binding must be a stable object (module scope or `useMemo`).
