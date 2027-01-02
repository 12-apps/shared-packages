import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import { Text } from '@12-apps/ui/typography/Text';
import { Draggable, type DraggableDrop, type DraggableSpot } from '@12-apps/ui/utility/Draggable';
import { type PointerEvent, useState } from 'react';

const ROUND = { width: 64, height: 64 };
const TAB = { width: 40, height: 80 };
const CARD = { width: 96, height: 48 };
const BUBBLE = { width: 44, height: 44 };
const PANEL = { width: 160, height: 144 };
const ROWS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** A press that stays with the control: it starts no drag of the box around it. */
const keepPress = (event: PointerEvent): void => event.stopPropagation();

const spotOf = ({ left, top, width, height, screen }: DraggableDrop): DraggableSpot => ({
  x: left / (screen.width - width),
  y: top / (screen.height - height),
});
const cornerOf = ({ left, top }: DraggableDrop): string => `${Math.round(left)},${Math.round(top)}`;

/** A panel whose button and list keep their presses; its title is what drags it. */
function PanelPiece({ onDropped }: { onDropped: (corner: string) => void }) {
  const [panel, setPanel] = useState<DraggableSpot>({ x: 0.35, y: 0.9 });
  const [less, setLess] = useState(0);
  const [row, setRow] = useState('none');
  return (
    <>
      <Text dataTestId="draggable-panel-taps">{`Less ${less}, row ${row}`}</Text>
      <Draggable
        spot={panel}
        size={PANEL}
        onDrop={(at) => {
          setPanel(spotOf(at));
          onDropped(cornerOf(at));
        }}
        dataTestId="draggable-panel"
      >
        <Box width="px(160)" height="px(144)" bg="raised" bordered>
          <Text dataTestId="draggable-panel-title">Panel</Text>
          <BoxButton type="button" height="px(40)" onPointerDown={keepPress} onClick={() => setLess(less + 1)}>
            Less
          </BoxButton>
          <Box scroll height="px(72)" onPointerDown={keepPress} dataTestId="draggable-panel-list">
            <Box direction="column">
              {ROWS.map((name) => (
                <BoxButton key={name} type="button" width="full" height="px(40)" onClick={() => setRow(name)}>
                  {name}
                </BoxButton>
              ))}
            </Box>
          </Box>
        </Box>
      </Draggable>
    </>
  );
}

/**
 * FUT-9324's `Draggable` through the PUBLISHED web build: a 64px round button
 * held by the right edge, a 40x80 tab on the left one, a 96x48 link between
 * them, and a panel whose button and list keep their presses to themselves.
 * `ui-draggable.spec.ts` drags them with a real mouse and a real finger, and
 * reads what each heard.
 */
export function UiDraggablePage() {
  const [round, setRound] = useState<DraggableSpot>({ x: 1 });
  const [tab, setTab] = useState<DraggableSpot>({ x: 0, y: 0.5 });
  const [card, setCard] = useState<DraggableSpot>({ x: 0.3, y: 0.3 });
  const [taps, setTaps] = useState(0);
  const [tabTaps, setTabTaps] = useState(0);
  const [drop, setDrop] = useState('none');
  return (
    <Box p={2} gap={1}>
      <Text dataTestId="draggable-taps">{`Round ${taps}, tab ${tabTaps}`}</Text>
      <Text dataTestId="draggable-drop">{`Dropped at ${drop}`}</Text>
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
        dataTestId="draggable-round"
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
        dataTestId="draggable-tab"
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
      <Draggable
        spot={card}
        size={CARD}
        onDrop={(at) => {
          setCard(spotOf(at));
          setDrop(cornerOf(at));
        }}
        dataTestId="draggable-link"
      >
        <BoxLink href="#/ui-draggable?read" width="px(96)" height="px(48)" bg="secondary">
          <Text ink="onFill">Read</Text>
        </BoxLink>
      </Draggable>
      <PanelPiece onDropped={setDrop} />
    </Box>
  );
}
