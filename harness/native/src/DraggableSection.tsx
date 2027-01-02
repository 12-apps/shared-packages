import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';
import { Draggable, type DraggableDrop, type DraggableSpot } from '@12-apps/ui/utility/Draggable';
import * as React from 'react';

const ROUND = { width: 64, height: 64 };
const TAB = { width: 40, height: 80 };
const BUBBLE = { width: 44, height: 44 };

const spotOf = ({ left, top, width, height, screen }: DraggableDrop): DraggableSpot => ({
  x: left / (screen.width - width),
  y: top / (screen.height - height),
});
const cornerOf = ({ left, top }: DraggableDrop): string => `${Math.round(left)},${Math.round(top)}`;

/**
 * FUT-9324's `Draggable` through the PUBLISHED native build: a 64px round button
 * held by the right edge and a 40x80 tab on the left one. `draggable.spec.ts`
 * drags them with a real mouse and a real finger, and reads what each heard.
 * Drawn in the app's root view, which holds them as a device's screen does.
 */
export function DraggableSection(): React.JSX.Element {
  const [round, setRound] = React.useState<DraggableSpot>({ x: 1 });
  const [tab, setTab] = React.useState<DraggableSpot>({ x: 0, y: 0.5 });
  const [taps, setTaps] = React.useState(0);
  const [tabTaps, setTabTaps] = React.useState(0);
  const [drop, setDrop] = React.useState('none');
  return (
    <Box flex={1} bg="default" p={2} gap={1} testID="draggable-root">
      <Text testID="draggable-taps">{`Round ${taps}, tab ${tabTaps}`}</Text>
      <Text testID="draggable-drop">{`Dropped at ${drop}`}</Text>
      <Draggable
        spot={round}
        size={ROUND}
        sideGap={{ xs: 12, sm: 24 }}
        foot={16}
        pressThrough
        lifted
        onDrop={(at) => {
          setRound(spotOf(at));
          setDrop(cornerOf(at));
        }}
        testID="draggable-round"
      >
        <BoxButton type="button" aria-label="Open" width="px(64)" height="px(64)" radius="full" bg="primary" onClick={() => setTaps(taps + 1)} />
      </Draggable>
      <Draggable
        spot={tab}
        size={TAB}
        draggedSize={BUBBLE}
        onDrop={(at) => {
          setTab({ x: 0, y: spotOf(at).y });
          setDrop(cornerOf(at));
        }}
        testID="draggable-tab"
      >
        {({ dragging }) => (
          <BoxButton
            type="button"
            aria-label="Unfold"
            width={dragging ? 'px(44)' : 'px(40)'}
            height={dragging ? 'px(44)' : 'px(80)'}
            radius={dragging ? 'full' : 0}
            bg="secondary"
            onClick={() => setTabTaps(tabTaps + 1)}
          />
        )}
      </Draggable>
    </Box>
  );
}
