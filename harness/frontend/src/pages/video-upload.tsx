import { createVideoUploadCore } from '@12-apps/video-upload';
import { createWebVideoUpload } from '@12-apps/video-upload/react';
import type { VideoAsset } from '@12-apps/video-upload/react';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { useMemo, useState, type JSX } from 'react';

/**
 * `@12-apps/video-upload/react` through the PUBLISHED build: the tile a store owner
 * sees in a row of photo tiles, and the failure piece below the row.
 *
 * The host's whole wiring is the factory call below: where the API is mounted, the
 * SAME core the server is built with, and where a poster is served. Every product word
 * on the tile is this page's.
 *
 * `#/video-upload?state=...` opens a state without a request:
 * - `empty` (default),
 * - `converting`, `ready`, `failed`: the asset a host saved, so the screen reopens on it,
 * - `reason=<failure reason>` and `cause=<cause>` for `failed`,
 * - `mode=dark` for the night palette, as a host's own theme switch would,
 * - `scoped=1` for a host that scopes its uploads with the factory's `query`.
 * Two controls stand for what a host does around the tile: "Descartar alterações" puts the
 * opening video back with `reset`, and "Mesmo vídeo, outro produto" saves under a new id with the
 * same video, so `subject` changes while `initialAsset` stays.
 * The sending, offline and refused states come from a pick, which the spec drives
 * against stubbed routes.
 */
const core = createVideoUploadCore({
  limits: { maxBytes: 50 * 1024 * 1024, maxSeconds: 30, outputMaxHeight: 720, maxPerScope: 10 },
  keyPrefix: 'videos',
});

const config = { apiBase: '/api', core, mediaUrl: () => '/video-upload/poster.png' };
const plainUpload = createWebVideoUpload(config);
/** The same host, scoping every request; the value holds characters a URL must encode. */
const scopedUpload = createWebVideoUpload({ ...config, query: { tenant: 'loja & café' } });

const TILE_LABELS = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
};

function assetOf(params: URLSearchParams): VideoAsset | null {
  const state = params.get('state');
  const { videoKey } = core.mintKeys('store');
  if (state === 'converting') return { videoKey, status: 'processing' };
  if (state === 'ready') return { videoKey, status: 'ready', durationSeconds: 20 };
  if (state === 'failed') {
    const reason = params.get('reason') === 'too_long' ? 'too_long' : 'conversion_failed';
    const cause = params.get('cause') ?? undefined;
    return { videoKey, status: 'failed', reason, cause };
  }
  return null;
}

export function VideoUploadPage(): JSX.Element {
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const dark = params.get('mode') === 'dark';
  const theme = useMemo(
    () => (dark ? createTheme({ palette: { mode: 'dark', primary: { main: '#818CF8' }, secondary: { main: '#A78BFA' } } }) : null),
    [dark],
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <VideoUploadScreen params={params} />
    </ThemeProvider>
  ) : (
    <VideoUploadScreen params={params} />
  );
}

function VideoUploadScreen({ params }: { params: URLSearchParams }): JSX.Element {
  // Read once: the hook of one factory must not be swapped for the other's while mounted.
  const [{ useVideoUpload, VideoUploadTile, VideoUploadActions }] = useState(() =>
    params.get('scoped') === '1' ? scopedUpload : plainUpload,
  );
  const [opening] = useState<VideoAsset | null>(() => assetOf(params));
  const [saved, setSaved] = useState<VideoAsset | null>(opening);
  const [subject, setSubject] = useState('harness');
  const upload = useVideoUpload({ subject, initialAsset: saved, onChange: setSaved });
  const discard = (): void => {
    setSaved(opening);
    upload.reset(opening);
  };
  return (
    <Box gap={2} p={2} bg="default" dataTestId="video-upload-page">
      <Text variant="heading" size="lg">Fotos e vídeo</Text>
      <Box direction="row" gap={1} align="start" dataTestId="vu-row">
        <Box width={96} height={72} bg="paper" bordered radius="md" />
        <VideoUploadTile upload={upload} labels={TILE_LABELS} dataTestId="vu-tile" />
      </Box>
      <VideoUploadActions upload={upload} />
      <Box direction="row" gap={1}>
        <Button variant="outline" size="sm" dataTestId="vu-discard" onClick={discard}>
          Descartar alterações
        </Button>
        <Button variant="outline" size="sm" dataTestId="vu-new-subject" onClick={() => setSubject((now) => `${now}-saved`)}>
          Mesmo vídeo, outro produto
        </Button>
      </Box>
      <Text size="sm" dataTestId="vu-phase">{`phase: ${upload.phase}`}</Text>
      <Text size="sm" dataTestId="vu-subject">{`subject: ${subject}`}</Text>
      <Text size="sm" dataTestId="vu-saved">{`saved: ${saved ? `${saved.status ?? 'none'}` : 'none'}`}</Text>
    </Box>
  );
}
