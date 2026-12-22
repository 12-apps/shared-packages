import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Carousel } from './Carousel.native';
import type { CarouselItem, CarouselProps } from './Carousel.types.native';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native carousel at a phone's width: the product gallery as a host sets
 * it, then the other looks and states.
 */
const meta: Meta<typeof Carousel> = {
  title: 'Media/Carousel/Native',
  component: Carousel,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Carousel'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, minHeight: 844 },
  title: { fontSize: 12, marginBottom: 4 },
  thumbnails: { overflow: 'visible', marginBottom: 80 },
});

const TONES = ['#d98a5f', '#8fa98c', '#7f9bb5', '#a68bb0'];

// `charset=utf-8`, not `utf8`: react-native-web encodes a `;utf8,` address a second time and draws nothing.
const photo = (fill: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${fill}"/><circle cx="400" cy="300" r="180" fill="#ffffff" fill-opacity="0.35"/></svg>`,
  )}`;

const PHOTOS: CarouselItem[] = TONES.map((tone, index) => ({
  id: `foto-${index + 1}`,
  content: null,
  image: photo(tone),
  alt: `Foto ${index + 1}`,
}));

const WORDS: CarouselItem[] = [
  { id: 'a', title: 'Peça pela mesa', description: 'O pedido chega à cozinha na hora.', content: null },
  { id: 'b', title: 'Pague sem fila', description: 'Divida a conta.', content: null },
];

const base = { copy: PT_BR_CAROUSEL_COPY, autoPlay: false } satisfies Partial<CarouselProps>;

/**
 * `ready` once the page's effects ran: a parent's run after its children's, and
 * react-native-web listens for touches from one. The page is painted before that.
 */
function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  const state: object = { dataSet: { ready } };
  return (
    <View testID="page" {...state} style={[styles.page, { backgroundColor: theme.palette.background.default }]}>
      {children}
    </View>
  );
}

function Case({ title, id, children }: { title: string; id: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={id}>
      <Text style={[styles.title, { color: theme.palette.text.secondary, fontFamily: theme.typography.fontFamily }]}>{title}</Text>
      {children}
    </View>
  );
}

type Move = readonly [dx: number, dy: number];

/** One real finger from the middle of `target`, moved by `by`. */
function swipe(target: HTMLElement, by: Move): void {
  const box = target.getBoundingClientRect();
  const start = [box.left + box.width / 2, box.top + box.height / 2] as const;
  const send = (type: string, share: number): void => {
    const finger = new Touch({
      identifier: 1,
      target,
      clientX: start[0] + by[0] * share,
      clientY: start[1] + by[1] * share,
      pageX: start[0] + by[0] * share + window.scrollX,
      pageY: start[1] + by[1] * share + window.scrollY,
    });
    const touches = type === 'touchend' ? [] : [finger];
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: [finger] }));
  };
  send('touchstart', 0);
  for (const share of [0.25, 0.5, 0.75, 1]) send('touchmove', share);
  send('touchend', 1);
}

const onChange = fn();
const onClick = fn();

/** The product gallery: a proportion instead of a height, a counter, pills on and under the photo. */
export const ProductGallery: Story = {
  render: () => (
    <Page>
      <Case title="4:3, slide, pills under the photo" id="gallery">
        <Carousel
          {...base}
          items={PHOTOS}
          variant="minimal"
          animation="slide"
          arrowVariant="surface"
          hideArrowsOnTouch
          showCounter
          indicatorVariant="pills"
          indicatorPosition="below"
          onChange={onChange}
          onClick={onClick}
          style={{ height: 'auto', aspectRatio: 4 / 3 }}
        />
      </Case>
      <Case title="fade, surface arrows, pills on the photo" id="arrows">
        <Carousel {...base} items={PHOTOS} animation="fade" arrowVariant="surface" indicatorVariant="pills" height={200} />
      </Case>
      <Case title="one photo" id="single">
        <Carousel {...base} items={PHOTOS.slice(0, 1)} showCounter height={120} />
      </Case>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    onChange.mockClear();
    onClick.mockClear();
    const canvas = within(canvasElement);
    const gallery = within(await canvas.findByTestId('gallery'));
    await waitFor(() => expect(canvas.getByTestId('page')).toHaveAttribute('data-ready', 'true'));
    const frame = gallery.getByTestId('carousel-container');
    const box = frame.getBoundingClientRect();
    await expect(Math.abs(box.width / box.height - 4 / 3)).toBeLessThan(0.02);

    // The photo is drawn: react-native-web adds its hidden `img` before it loads, and only a loaded one has a width.
    await waitFor(() => expect(gallery.getByTestId('carousel-slide-0').querySelector('img')).toHaveProperty('naturalWidth', 800));

    // The browser keeps the vertical drag, so the page scrolls under a finger.
    await expect(getComputedStyle(frame).touchAction).toContain('pan-y');

    const first = gallery.getByTestId('carousel-slide-0');
    const second = gallery.getByTestId('carousel-slide-1');
    swipe(first, [10, 120]);
    await expect(onChange).not.toHaveBeenCalled();
    await expect(second).not.toBeVisible();

    swipe(first, [-120, 5]);
    await waitFor(() => expect(second).toBeVisible());
    await expect(onChange).toHaveBeenLastCalledWith(1);
    // The photo it replaces stays under it, and goes once the turn is over.
    await waitFor(() => expect(first).not.toBeVisible());
    await expect(gallery.getByTestId('carousel-counter')).toHaveTextContent('2');
    await waitFor(() => expect(Math.abs(second.getBoundingClientRect().top - box.top)).toBeLessThan(1));

    swipe(second, [120, 5]);
    await waitFor(() => expect(first).toBeVisible());
    await expect(onClick).not.toHaveBeenCalled();

    const arrows = within(canvas.getByTestId('arrows'));
    await userEvent.click(arrows.getByTestId('carousel-next-button'));
    await waitFor(() => expect(arrows.getByTestId('carousel-slide-1')).toBeVisible());
    await waitFor(() => expect(getComputedStyle(arrows.getByTestId('carousel-slide-1')).opacity).toBe('1'));

    const single = within(canvas.getByTestId('single'));
    await expect(single.queryByTestId('carousel-navigation')).toBeNull();
    await expect(single.queryByTestId('carousel-counter')).toBeNull();

    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The other indicators, slides of words, thumbnails, and the disabled and loading frames. */
export const LooksAndStates: Story = {
  render: () => (
    <Page>
      <Case title="words, dots, default arrows" id="words">
        <Carousel {...base} items={WORDS} height={180} loop={false} />
      </Case>
      <Case title="cards, lines" id="cards">
        <Carousel {...base} items={WORDS} variant="cards" indicatorVariant="lines" showArrows={false} height={200} />
      </Case>
      <Case title="elevated, numbers, titled photo" id="numbers">
        <Carousel
          {...base}
          items={PHOTOS.map((item, index) => ({ ...item, title: `Prato ${index + 1}` }))}
          variant="elevated"
          indicatorVariant="numbers"
          animation="zoom"
          height={200}
        />
      </Case>
      <Case title="a white photo and a black one, dots, default arrows, words" id="extremes">
        <Carousel
          {...base}
          items={['#ffffff', '#000000'].map((tone, index) => ({ id: tone, content: null, image: photo(tone), title: 'Prato do dia', description: `Foto ${index + 1}` }))}
          color="warning"
          height={200}
        />
      </Case>
      <Case title="thumbnails, frame left open by the host" id="thumbnails">
        <Carousel {...base} items={PHOTOS.slice(0, 3)} animation="fade" showThumbnails showIndicators={false} showArrows={false} height={160} style={styles.thumbnails} />
      </Case>
      <Case title="disabled" id="disabled">
        <Carousel {...base} items={PHOTOS} disabled height={120} />
      </Case>
      <Case title="loading" id="loading">
        <Carousel {...base} items={PHOTOS} loading height={120} />
      </Case>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const words = within(await canvas.findByTestId('words'));
    await expect(words.getByTestId('carousel-prev-button')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(words.getByTestId('carousel-next-button'));
    await waitFor(() => expect(words.getByText('Pague sem fila')).toBeVisible());
    await expect(words.getByText('Peça pela mesa')).not.toBeVisible();

    const thumbnails = within(canvas.getByTestId('thumbnails'));
    await userEvent.click(thumbnails.getByTestId('carousel-thumbnail-2'));
    await waitFor(() => expect(thumbnails.getByTestId('carousel-slide-2')).toBeVisible());

    const disabled = within(canvas.getByTestId('disabled'));
    swipe(disabled.getByTestId('carousel-slide-0'), [-120, 0]);
    await expect(disabled.getByTestId('carousel-slide-0')).toBeVisible();
    await expect(within(canvas.getByTestId('loading')).getByRole('progressbar')).toBeVisible();

    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
