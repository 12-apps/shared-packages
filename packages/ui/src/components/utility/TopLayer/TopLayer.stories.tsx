import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';

import { ModalStackProvider, StackedModal, StackedModalContent } from '../../feedback/StackedModal';
import { Button } from '../../form/Button';
import { Text } from '../../typography/Text';
import { TopLayer } from './TopLayer';

const meta: Meta<typeof TopLayer> = {
  title: 'Utility/TopLayer',
  component: TopLayer,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A full-screen layer above every StackedModal panel: the caller paints it. Escape (and Android Back) closes it alone.',
      },
    },
  },
  tags: ['autodocs', 'component:TopLayer'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A camera-style layer opened from inside a stacked panel. */
function OverPanel(): React.JSX.Element {
  const [panel, setPanel] = useState(true);
  const [layer, setLayer] = useState(true);
  const close = useRef<HTMLButtonElement>(null);
  return (
    <ModalStackProvider>
      <Button onClick={() => setPanel(true)}>Open the panel</Button>
      <StackedModal
        open={panel}
        onClose={() => setPanel(false)}
        navigationTitle="Reader"
        backLabel="Back"
        closeLabel="Close"
        modalId="top-layer-story-panel"
      >
        <StackedModalContent>
          <Button onClick={() => setLayer(true)}>Scan a code</Button>
        </StackedModalContent>
      </StackedModal>
      <TopLayer open={layer} onClose={() => setLayer(false)} label="Camera" initialFocusRef={close} dataTestId="top-layer">
        <div style={{ flex: 1, background: '#000', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Button ref={close} variant="outline" onClick={() => setLayer(false)}>
            Close the camera
          </Button>
          <Text style={{ color: '#fff' }}>Point at the code.</Text>
        </div>
      </TopLayer>
    </ModalStackProvider>
  );
}

export const OverAStackedPanel: Story = {
  args: { open: true, onClose: () => undefined, label: 'Camera', children: null },
  render: () => <OverPanel />,
};
