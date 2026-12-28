import { indexedDbCopyStore, recovering, syncCopy } from '@12-apps/device-copy';
import type { Copy } from '@12-apps/device-copy';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { useCallback, useEffect, useState } from 'react';

/**
 * `@12-apps/device-copy` through the PUBLISHED build, over the browser's own
 * IndexedDB: sync a newer or an older document, reload, and read what the
 * device kept. `db=<name>` in the hash picks the database, so
 * `device-copy.spec.ts` and a run gate each start from an empty one.
 */
type Board = { generatedAt: string; title: string };

const NEWER = '2026-02-01T00:00:00.000Z';
const OLDER = '2026-01-01T00:00:00.000Z';
const BLOB_KEY = 'logo-v1';

const isBoard = (raw: unknown): raw is Copy<Board> =>
  typeof raw === 'object' && raw !== null && typeof (raw as Board).generatedAt === 'string' && typeof (raw as Board).title === 'string';

export function DeviceCopyPage() {
  const db = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('db') ?? 'harness-device-copy';
  const [store] = useState(() => recovering(indexedDbCopyStore<Copy<Board>>({ name: db }), isBoard));
  const [held, setHeld] = useState('reading');
  const [blob, setBlob] = useState('reading');
  const [result, setResult] = useState('none');

  const show = useCallback(async () => {
    const copy = await store.loadCopy('main');
    const touch = await store.loadTouch('main');
    const kept = await store.blob(BLOB_KEY);
    setHeld(copy === null ? 'empty' : `${copy.title} ${copy.generatedAt} touched: ${touch === null ? 'never' : 'yes'}`);
    setBlob(kept === null ? 'none' : `${kept.size} bytes`);
  }, [store]);

  useEffect(() => {
    void show();
  }, [show]);

  const sync = async (title: string, generatedAt: string) => {
    const deviceAt = Date.now();
    try {
      const done = await syncCopy({
        key: 'main',
        read: { title, generatedAt },
        deviceAt,
        store,
        generatedAt: (doc) => doc.generatedAt,
        blobKeys: () => [BLOB_KEY],
        fetchBlob: async () => new Blob(['logo']),
      });
      await store.saveTouch('main', deviceAt);
      setResult(`fresh: ${done.fresh} held: ${done.copy.title} missing: ${done.missing.length}`);
    } catch (error) {
      setResult(`write failed: ${error instanceof Error ? error.name : 'unknown'}`);
    }
    await show();
  };

  return (
    <Box gap={2} p={2} bg="default" dataTestId="device-copy-page">
      <Text variant="heading" size="lg">Device copy</Text>
      <Text size="sm" dataTestId="dc-held">{`stored: ${held}`}</Text>
      <Text size="sm" dataTestId="dc-blob">{`blob: ${blob}`}</Text>
      <Text size="sm" dataTestId="dc-result">{`sync: ${result}`}</Text>
      <Box direction="row" gap={2} align="center">
        <Button size="sm" variant="solid" onClick={() => void sync('newer', NEWER)} dataTestId="dc-newer">
          Sync newer
        </Button>
        <Button size="sm" variant="solid" onClick={() => void sync('older', OLDER)} dataTestId="dc-older">
          Sync older
        </Button>
      </Box>
    </Box>
  );
}
