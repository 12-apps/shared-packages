import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { InfiniteScroll } from './InfiniteScroll.native';
import type { InfiniteScrollVariant } from './InfiniteScroll.types.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import { UI_LABELS } from '../../../locales';

/**
 * The native list in a view of bounded height, as a screen gives it: it owns
 * its scroll, so the shared stories (an ancestor `Box` that scrolls, as on the
 * web) never bound it. Each state the tail can show, each variant, and long
 * pt-BR copy at 320.
 */
const meta: Meta<typeof InfiniteScroll> = {
  title: 'Utility/InfiniteScroll/Native',
  component: InfiniteScroll,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:InfiniteScroll'],
};

export default meta;
type Story = StoryObj;

const LOADING = 'Carregando mais pedidos…';
const END = 'Não há mais pedidos';
const PAGE = 10;
const LAST = 30;

const order = (n: number): React.JSX.Element => (
  <Box key={n} px={2} py={1.5} bordered="bottom">
    <Text weight="medium">Pedido #{1040 + n}</Text>
    <Text size="sm" color="secondary">
      Mesa {(n % 12) + 1} · 2 itens
    </Text>
  </Box>
);

/** A list that fetches a page of ten after a short wait, up to thirty. */
function Paged({
  variant = 'default',
  failFirst = false,
}: {
  variant?: InfiniteScrollVariant;
  failFirst?: boolean;
}) {
  const [count, setCount] = React.useState(PAGE);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);
  const failed = React.useRef(!failFirst);
  const loadMore = React.useCallback(async () => {
    setLoading(true);
    await new Promise((resolve) => setTimeout(resolve, 400));
    setLoading(false);
    if (!failed.current) {
      failed.current = true;
      setError(new Error(''));
      return;
    }
    setCount((now) => Math.min(now + PAGE, LAST));
  }, []);
  const horizontal = variant === 'horizontal';
  return (
    <Box gap={1}>
      <Box height={horizontal ? 96 : 360} bordered radius="md" overflow="hidden">
        <InfiniteScroll
          testID="native-infinite-list"
          variant={variant}
          hasMore={count < LAST}
          loading={loading}
          error={error}
          errorText={UI_LABELS['pt-BR'].infiniteScroll.loadFailed}
          loadMore={loadMore}
          loadingText={LOADING}
          endText={END}
        >
          {Array.from({ length: count }, (_, i) =>
            horizontal ? (
              <Box key={i} width={120} p={2} bordered="right">
                <Text weight="medium">Pedido #{1040 + i}</Text>
              </Box>
            ) : (
              order(i)
            ),
          )}
        </InfiniteScroll>
      </Box>
      <Text size="sm">{count} pedidos</Text>
      {error ? (
        <Button size="sm" onClick={() => setError(null)}>
          Tentar de novo
        </Button>
      ) : null}
    </Box>
  );
}

/** The theme's own ground, so night mode is drawn on night. */
const Page = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <Box bg="default" p={2} gap={2} minHeight={720}>
    {children}
  </Box>
);

const scrollToEnd = (canvas: HTMLElement): void => {
  const list = within(canvas).getByTestId('native-infinite-list');
  list.scrollTop = list.scrollHeight;
  list.scrollLeft = list.scrollWidth;
  list.dispatchEvent(new Event('scroll'));
};

export const Default: Story = {
  render: () => (
    <Page>
      <Paged />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('10 pedidos')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 600));
    // A full first page asks for nothing until the end comes within reach.
    await expect(canvas.getByText('10 pedidos')).toBeInTheDocument();
    scrollToEnd(canvasElement);
    await waitFor(() => expect(canvas.getByText('20 pedidos')).toBeInTheDocument());
    scrollToEnd(canvasElement);
    await waitFor(() => expect(canvas.getByText('30 pedidos')).toBeInTheDocument());
    scrollToEnd(canvasElement);
    await waitFor(() => expect(canvas.getByText(END)).toBeInTheDocument());
  },
};

export const Reverse: Story = {
  render: () => (
    <Page>
      <Paged variant="reverse" />
    </Page>
  ),
};

export const Horizontal: Story = {
  render: () => (
    <Page>
      <Paged variant="horizontal" />
    </Page>
  ),
};

export const ErrorAndRetry: Story = {
  render: () => (
    <Page>
      <Paged failFirst />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    scrollToEnd(canvasElement);
    await waitFor(() =>
      expect(canvas.getByText(UI_LABELS['pt-BR'].infiniteScroll.loadFailed)).toBeInTheDocument(),
    );
    canvas.getByText('Tentar de novo').click();
    scrollToEnd(canvasElement);
    await waitFor(() => expect(canvas.getByText('20 pedidos')).toBeInTheDocument());
  },
};

const still = (props: Partial<React.ComponentProps<typeof InfiniteScroll>>): React.JSX.Element => (
  <Box bordered radius="md" overflow="hidden">
    <InfiniteScroll
      hasMore
      loading={false}
      loadMore={() => undefined}
      loadingText={LOADING}
      endText={END}
      testMode
      {...props}
    >
      {[0, 1].map(order)}
    </InfiniteScroll>
  </Box>
);

/** The tail's four faces, standing still: the sentinel, the spinner, the error, the end; and a long pt-BR line. */
export const States: Story = {
  render: () => (
    <Page>
      {still({})}
      {still({ loading: true })}
      {still({ error: new Error('Falha de rede ao buscar a próxima página de pedidos') })}
      {still({ hasMore: false })}
      {still({
        loading: true,
        loadingText:
          'Carregando mais pedidos do histórico da loja, aguarde enquanto buscamos a próxima página',
      })}
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('progressbar')).toHaveLength(2);
    await expect(canvas.getByText(END)).toBeInTheDocument();
    await expect(canvas.getAllByTestId('infinite-scroll-sentinel')).toHaveLength(1);
  },
};
