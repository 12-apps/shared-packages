import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Lightbox } from './Lightbox.native';
import type { LightboxItem, LightboxProps } from './Lightbox.types.native';
import { PT_BR_LIGHTBOX_COPY as copy } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';

/**
 * The native photo viewer at a phone's width, open over a page as a host opens
 * it: the product gallery, the filmstrip, and what cannot be drawn.
 */
const meta: Meta<typeof Lightbox> = {
  title: 'Overlays/Lightbox/Native',
  component: Lightbox,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Lightbox'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({
  page: { padding: 16, alignItems: 'flex-start' },
});

// `charset=utf-8`, not `utf8`: react-native-web encodes a `;utf8,` address a second time and draws nothing.
const photo = (fill: string, [width, height]: readonly [number, number] = [800, 600]): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/><circle cx="50%" cy="50%" r="150" fill="#808080" fill-opacity="0.35"/></svg>`,
  )}`;

const DISHES: LightboxItem[] = [
  {
    src: photo('#d98a5f'),
    alt: 'Moqueca na panela de barro',
    caption:
      'Moqueca capixaba para duas pessoas, com arroz branco, pirão e farofa de dendê. Acompanhamentos podem ser trocados sem custo.',
  },
  { src: photo('#8fa98c', [600, 800]), alt: 'Salada da horta', caption: 'Salada da horta' },
  { src: photo('#7f9bb5'), alt: 'Peixe do dia' },
];

const EVERYTHING: LightboxItem[] = [
  { src: photo('#ffffff'), alt: 'Prato branco', caption: 'Prato branco em fundo branco' },
  { src: 'https://video.invalid/cozinha.mp4', type: 'video', alt: 'A cozinha em um minuto', caption: 'Vídeo da cozinha' },
  { src: 'data:image/png;base64,quebrada', alt: 'Sobremesa da casa', caption: 'Sobremesa' },
  ...['#000000', '#a68bb0', '#8fa98c', '#7f9bb5', '#d98a5f'].map((tone, index) => ({ src: photo(tone), alt: `Prato ${index + 1}` })),
];

/**
 * A page with the viewer open over it. `ready` once the page's effects ran: a
 * parent's run after its children's, and react-native-web listens for touches
 * from one.
 */
function Page({ onClose, ...props }: Omit<LightboxProps, 'copy' | 'isOpen'>): React.JSX.Element {
  const theme = useUiTheme();
  const { height } = useWindowDimensions();
  const [isOpen, setOpen] = React.useState(true);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  const state: object = { dataSet: { ready } };
  return (
    <View testID="page" {...state} style={[styles.page, { minHeight: height, backgroundColor: theme.palette.background.default }]}>
      <Button onPress={() => setOpen(true)}>Ver fotos</Button>
      <Lightbox
        {...props}
        copy={copy}
        isOpen={isOpen}
        onClose={() => {
          setOpen(false);
          onClose();
        }}
      />
    </View>
  );
}

/** One real finger from the middle of `target`, moved by `dx` and `dy`. */
function drag(target: HTMLElement, dx: number, dy: number): void {
  const box = target.getBoundingClientRect();
  const send = (type: string, share: number): void => {
    const clientX = box.left + box.width / 2 + dx * share;
    const clientY = box.top + box.height / 2 + dy * share;
    const finger = new Touch({ identifier: 1, target, clientX, clientY, pageX: clientX + window.scrollX, pageY: clientY + window.scrollY });
    const touches = type === 'touchend' ? [] : [finger];
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: [finger] }));
  };
  send('touchstart', 0);
  for (const share of [0.25, 0.5, 0.75, 1]) send('touchmove', share);
  send('touchend', 1);
}

const body = within(document.body);
const press = (name: string) => userEvent.click(body.getByRole('button', { name }));
const boxOf = (testId: string) => body.getByTestId(testId).getBoundingClientRect();

/** The viewer is drawn over the page, not inside the story's own canvas. */
const opened = async (): Promise<void> => {
  await waitFor(() => expect(body.getByTestId('page')).toHaveAttribute('data-ready', 'true'));
  await expect(body.getByRole('dialog')).toBeVisible();
};

/** The photo named `alt` is on screen, and its spinner is gone. */
const photoCame = (alt: string) =>
  waitFor(async () => {
    await expect(body.getByTestId('lightbox-image').querySelector(`img[alt="${alt}"]`)).not.toBeNull();
    await expect(body.queryByTestId('lightbox-loading')).toBeNull();
  });

const staysInside = async (): Promise<void> => {
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
};

const onClose = fn();

/** The product gallery, on its longest caption. */
export const ProductGallery: Story = {
  render: () => <Page items={DISHES} onClose={onClose} />,
  play: async () => {
    await opened();
    await photoCame('Moqueca na panela de barro');
    // It covers the screen, and the browser leaves both drags to it.
    const ground = boxOf('lightbox');
    await expect([ground.left, ground.top, ground.width, ground.height]).toEqual([0, 0, window.innerWidth, window.innerHeight]);
    await expect(body.getAllByRole('dialog')).toHaveLength(1);
    await expect(body.getByRole('dialog')).toHaveAccessibleName(`${copy.dialogLabel} - Moqueca na panela de barro`);
    for (let step = 0; step < 8; step += 1) await userEvent.tab();
    await expect(body.getByRole('dialog').contains(document.activeElement)).toBe(true);
    const caption = boxOf('lightbox-caption');
    await expect(caption.left).toBeGreaterThanOrEqual(0);
    await expect(caption.right).toBeLessThanOrEqual(window.innerWidth);
    await staysInside();
  },
};

/** The product gallery: swiped, zoomed, panned, closed and opened again. */
export const Gestures: Story = {
  render: () => <Page items={DISHES} onClose={onClose} />,
  play: async () => {
    onClose.mockClear();
    await opened();
    await photoCame('Moqueca na panela de barro');
    drag(body.getByTestId('lightbox-image'), -120, 5);
    await photoCame('Salada da horta');
    await expect(body.getByTestId('lightbox-counter')).toHaveTextContent('2 / 3');

    const fitted = boxOf('lightbox-image').width;
    await press(copy.zoomIn);
    await waitFor(() => expect(boxOf('lightbox-image').width / fitted).toBeCloseTo(1.2, 2));
    drag(body.getByTestId('lightbox-image'), -120, 120);
    await expect(body.getByTestId('lightbox-counter')).toHaveTextContent('2 / 3');
    await expect(onClose).not.toHaveBeenCalled();
    await press(copy.resetZoom);
    await waitFor(() => expect(boxOf('lightbox-image').width).toBeCloseTo(fitted, 0));

    drag(body.getByTestId('lightbox-image'), 5, 120);
    await expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());

    await press('Ver fotos');
    await photoCame('Salada da horta');
    await press(copy.previous);
    await photoCame('Moqueca na panela de barro');
    await staysInside();
  },
};

/** The filmstrip and the slideshow, over a white photo. */
export const Filmstrip: Story = {
  render: () => <Page items={EVERYTHING} thumbnails loop autoplay={{ interval: 60_000 }} onClose={onClose} />,
  play: async () => {
    await opened();
    await photoCame('Prato branco');
    await press(copy.pause);
    await expect(body.getByRole('button', { name: copy.play })).toBeVisible();
    await userEvent.click(body.getByTestId('lightbox-thumbnail-1'));
    await expect(body.getByTestId('lightbox-video')).toHaveTextContent('A cozinha em um minuto');
    await press(copy.previous);
    await photoCame('Prato branco');
    await staysInside();
  },
};

/** A video, which the build has no player for. */
export const Video: Story = {
  render: () => <Page items={EVERYTHING} startIndex={1} onClose={onClose} />,
  play: async () => {
    await opened();
    await expect(body.getByRole('img', { name: 'A cozinha em um minuto' })).toBeVisible();
    await expect(body.queryByRole('button', { name: copy.zoomIn })).toBeNull();
    await staysInside();
  },
};

/** A photo that does not come. */
export const FailedPhoto: Story = {
  render: () => <Page items={EVERYTHING} startIndex={2} onClose={onClose} />,
  play: async () => {
    await opened();
    await waitFor(() => expect(body.getByTestId('lightbox-image')).toHaveTextContent('Sobremesa da casa'));
    await waitFor(() => expect(body.queryByTestId('lightbox-zoom-controls')).toBeNull());
    await press(copy.next);
    await photoCame('Prato 1');
    await press(copy.previous);
    await waitFor(() => expect(body.getByTestId('lightbox-image')).toHaveTextContent('Sobremesa da casa'));
    await staysInside();
  },
};
