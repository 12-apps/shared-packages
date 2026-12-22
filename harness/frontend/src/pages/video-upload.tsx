import { createVideoUploadCore } from '@12-apps/video-upload';
import { createWebVideoUpload } from '@12-apps/video-upload/react';
import type { VideoAsset } from '@12-apps/video-upload/react';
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
 * - `mode=dark` for the night palette, as a host's own theme switch would.
 * The sending, offline and refused states come from a pick, which the spec drives
 * against stubbed routes.
 */
const core = createVideoUploadCore({
  limits: { maxBytes: 50 * 1024 * 1024, maxSeconds: 30, outputMaxHeight: 720, maxPerScope: 10 },
  keyPrefix: 'videos',
});

const { useVideoUpload, VideoUploadTile, VideoUploadFailure } = createWebVideoUpload({
  apiBase: '/api',
  core,
  mediaUrl: () => '/video-upload/poster.png',
});

const TILE_LABELS = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
  remove: 'Remover o vídeo',
};
const FAILURE_LABELS = { retry: 'Tentar de novo', dismiss: 'Dispensar' };

function initialAsset(params: URLSearchParams): VideoAsset | null {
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
  const [saved, setSaved] = useState<VideoAsset | null>(() => initialAsset(params));
  const upload = useVideoUpload({ asset: saved, onChange: setSaved });
  return (
    <Box gap={2} p={2} bg="default" dataTestId="video-upload-page">
      <Text variant="heading" size="lg">Fotos e vídeo</Text>
      <Box direction="row" gap={1} align="start" dataTestId="vu-row">
        <Box width={96} height={72} bg="paper" bordered radius="md" />
        <VideoUploadTile upload={upload} labels={TILE_LABELS} dataTestId="vu-tile" />
      </Box>
      <VideoUploadFailure upload={upload} labels={FAILURE_LABELS} />
      <Text size="sm" dataTestId="vu-phase">{`phase: ${upload.phase}`}</Text>
      <Text size="sm" dataTestId="vu-saved">{`saved: ${saved ? `${saved.status ?? 'none'}` : 'none'}`}</Text>
    </Box>
  );
}
