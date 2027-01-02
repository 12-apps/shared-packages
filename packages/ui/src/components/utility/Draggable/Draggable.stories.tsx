import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Box } from '../../layout/Box';
import { BoxButton } from '../../layout/BoxButton';
import { Text } from '../../typography/Text';
import type { DraggableDrop, DraggableSpot } from './Draggable';
import { Draggable } from './Draggable';

const meta: Meta<typeof Draggable> = {
  title: 'Utility/Draggable',
  component: Draggable,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A box held over the page that a person can drag. A press that travels moves it, inside the screen; a press that does not is a tap of what is inside. The host keeps where it was let go.',
      },
    },
  },
  tags: ['autodocs', 'component:Draggable'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The screen's root view, as tall as the window: a device holds the box in it. Both Storybooks run in a browser. */
const screenHeight = (): number => (typeof window === 'undefined' ? 800 : window.innerHeight);

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <Box height={screenHeight()} width="100%" position="relative" bg="default" p={2} gap={1}>
      <Text variant="heading">Pedidos na cozinha</Text>
      <Text>Arraste o botão para outro lugar, ou toque nele.</Text>
      {children}
    </Box>
  );
}

const shareOf = (at: number, room: number): number => (room > 0 ? Math.min(1, Math.max(0, at / room)) : 0);

const ROUND = { width: 64, height: 64 };
const ROUND_MARGIN = 8;

/** Let go anywhere, it goes to the nearer side, at the height it was left. */
function toNearerSide({ left, top, width, height, screen }: DraggableDrop): DraggableSpot {
  return {
    x: left + width / 2 < screen.width / 2 ? 0 : 1,
    y: shareOf(top - ROUND_MARGIN, screen.height - height - 2 * ROUND_MARGIN),
  };
}

function RoundButton({ start = { x: 1 } }: { start?: DraggableSpot }): React.JSX.Element {
  const [spot, setSpot] = useState<DraggableSpot>(start);
  const [taps, setTaps] = useState(0);
  return (
    <Page>
      <Text>{`Toques: ${String(taps)}`}</Text>
      <Draggable
        spot={spot}
        size={ROUND}
        margin={ROUND_MARGIN}
        sideGap={{ xs: 12, sm: 24 }}
        foot={16}
        gap={12}
        pressThrough
        lifted
        onDrop={(drop) => setSpot(toNearerSide(drop))}
        dataTestId="draggable"
      >
        <BoxButton
          type="button"
          aria-label="Abrir os pedidos"
          width="px(64)"
          height="px(64)"
          align="center"
          justify="center"
          radius="full"
          bg="primary"
          focusRing={{ width: 2 }}
          onClick={() => setTaps(taps + 1)}
        >
          <Text color="primary" ink="onFill" weight="bold">3</Text>
        </BoxButton>
      </Draggable>
    </Page>
  );
}

/** A 64px round button, held by the right edge, 16px off the bottom. */
export const RoundButtonByTheEdge: Story = {
  args: { spot: { x: 1 }, size: ROUND },
  render: () => <RoundButton />,
};

/** The same button centred on the bottom: where it starts until someone drags it. */
export const RoundButtonInTheCentre: Story = {
  args: { spot: { x: 'center' }, size: ROUND },
  render: () => <RoundButton start={{ x: 'center' }} />,
};

const TAB = { width: 40, height: 80 };
const BUBBLE = { width: 44, height: 44 };
/** Let go this close to a side, the tab goes flush with it. */
const SNAP = 24;

interface TabPlace {
  spot: DraggableSpot;
  /** The side it is flush with; `null` away from both. */
  side: 0 | 1 | null;
}

/** Flush with a side it was let go near, else a round bubble where it was left. */
function tabPlace({ left, top, width, height, screen }: DraggableDrop): TabPlace {
  const x = left + (width - BUBBLE.width) / 2;
  const y = top + (height - BUBBLE.height) / 2;
  const room = screen.width - BUBBLE.width;
  if (x < SNAP || x > room - SNAP) {
    const side = x < room / 2 ? 0 : 1;
    return { side, spot: { x: side, y: shareOf(y, screen.height - TAB.height) } };
  }
  return { side: null, spot: { x: shareOf(x, room), y: shareOf(y, screen.height - BUBBLE.height) } };
}

/** Round on the side facing the page. */
const TAB_CORNERS = {
  0: { topRight: 40, bottomRight: 40 },
  1: { topLeft: 40, bottomLeft: 40 },
};

function EdgeTab(): React.JSX.Element {
  const [{ spot, side }, setPlace] = useState<TabPlace>({ spot: { x: 1, y: 0.5 }, side: 1 });
  const [taps, setTaps] = useState(0);
  return (
    <Page>
      <Text>{`Toques: ${String(taps)}`}</Text>
      <Draggable spot={spot} size={side === null ? BUBBLE : TAB} draggedSize={BUBBLE} onDrop={(drop) => setPlace(tabPlace(drop))} dataTestId="draggable">
        {({ dragging }) => {
          const flush = dragging ? null : side;
          return (
            <BoxButton
              type="button"
              aria-label="Mostrar o botão"
              width={flush === null ? 'px(44)' : 'px(40)'}
              height={flush === null ? 'px(44)' : 'px(80)'}
              align="center"
              justify="center"
              radius={flush === null ? 'full' : 0}
              corners={flush === null ? undefined : TAB_CORNERS[flush]}
              bg="primary"
              focusRing={{ width: 2 }}
              onClick={() => setTaps(taps + 1)}
            >
              <Text color="primary" ink="onFill" weight="bold">3</Text>
            </BoxButton>
          );
        }}
      </Draggable>
    </Page>
  );
}

/** A tab 40 wide and 80 high, flush with an edge; a 44px bubble while it is dragged, and where it is left away from both. */
export const TabOnTheEdge: Story = {
  args: { spot: { x: 1, y: 0.5 }, size: TAB },
  render: () => <EdgeTab />,
};

function OneControl(): React.JSX.Element {
  const [{ spot, side }, setPlace] = useState<TabPlace>({ spot: { x: 1, y: 0.5 }, side: 1 });
  const [taps, setTaps] = useState(0);
  return (
    <Page>
      <Text>{`Toques: ${String(taps)}`}</Text>
      <Draggable
        spot={spot}
        size={side === null ? BUBBLE : TAB}
        draggedSize={BUBBLE}
        onDrop={(drop) => setPlace(tabPlace(drop))}
        onPress={() => setTaps(taps + 1)}
        aria-label="Mostrar o botão"
        look={({ dragging }) =>
          dragging || side === null
            ? { width: 'px(44)', height: 'px(44)', radius: 'full', bg: 'primary', shadow: 'md', focusRing: { width: 2 } }
            : { width: 'px(40)', height: 'px(80)', corners: TAB_CORNERS[side], bg: 'primary', focusRing: { width: 2 } }
        }
        dataTestId="draggable"
      >
        <Text color="primary" ink="onFill" weight="bold">3</Text>
      </Draggable>
    </Page>
  );
}

/** With `onPress` the box itself is the button: one element, named, pressed by a tap and never by a drag. */
export const TheBoxIsTheButton: Story = {
  args: { spot: { x: 1, y: 0.5 }, size: TAB },
  render: () => <OneControl />,
};

/** With no `onDrop` the box only stands there: nothing drags it. */
export const HeldInPlace: Story = {
  args: { spot: { x: 1, y: 0.5 }, size: ROUND },
  render: () => (
    <Page>
      <Draggable spot={{ x: 1, y: 0.5 }} size={ROUND} sideGap={16} dataTestId="draggable">
        <Box width="px(64)" height="px(64)" align="center" justify="center" radius="full" bg="paper" bordered>
          <Text>Fixo</Text>
        </Box>
      </Draggable>
    </Page>
  ),
};
