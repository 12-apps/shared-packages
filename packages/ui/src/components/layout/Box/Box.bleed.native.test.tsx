import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { AppFrame } from '../AppFrame/AppFrame.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Modal } from '../../feedback/Modal/Modal.native';
import { StackedModal } from '../../feedback/StackedModal/StackedModal.native';
import { UsableModal } from '../../feedback/UsableModal/UsableModal.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';
import { HostlessModal } from '../../../platform/hostless-modal.native';

const noop = (): void => undefined;

/** Every native layer a box can be drawn in over the Main, each holding one `bleed="end"` box. */
const LAYERS: ReadonlyArray<[string, (box: React.ReactElement) => React.ReactElement]> = [
  ['Dialog', (box) => <Dialog open onClose={noop}>{box}</Dialog>],
  ['Modal', (box) => <Modal open>{box}</Modal>],
  [
    'StackedModal',
    (box) => (
      <StackedModal open onClose={noop} navigationTitle="Cadastro" backLabel="Voltar" closeLabel="Fechar">
        {box}
      </StackedModal>
    ),
  ],
  [
    'UsableModal',
    (box) => (
      <UsableModal open layout="sheet" onClose={noop} title="Detalhe" backLabel="Voltar" closeLabel="Fechar">
        {box}
      </UsableModal>
    ),
  ],
  ['TopLayer', (box) => <TopLayer open onClose={noop} label="Câmera">{box}</TopLayer>],
  ['HostlessModal', (box) => <HostlessModal visible transparent>{box}</HostlessModal>],
];

/** `bleed="end"` on native: out through the Main's end gutter it sits in, and padded back (FUT-9273). */
describe('Box bleed="end" (native)', () => {
  it("runs out by the larger of Main's gutter and its end room", () => {
    render(
      <>
        <AppFrame.Main p={2} endRoom={40}>
          <Box bleed="end" mr={1} dataTestId="room" />
        </AppFrame.Main>
        <AppFrame.Main p={3} endRoom="8px">
          <Box bleed="end" dataTestId="gutter" />
        </AppFrame.Main>
      </>,
    );
    expect(screen.getByTestId('room')).toHaveStyle({ marginRight: '-40px', paddingRight: '40px' });
    expect(screen.getByTestId('gutter')).toHaveStyle({ marginRight: '-24px', paddingRight: '24px' });
  });

  it("lets a below entry's pr win over it inside a Main, as on web, and keeps the bleed's margin", () => {
    render(
      <AppFrame.Main p={2} endRoom={40}>
        <Box bleed="end" below={{ phoneOrTouch: true, pr: 0 }} dataTestId="band" />
      </AppFrame.Main>,
    );
    expect(screen.getByTestId('band')).toHaveStyle({ marginRight: '-40px', paddingRight: '0px' });
  });

  it('a Box that does not ask bleeds nothing inside a Main', () => {
    render(
      <AppFrame.Main endRoom={40}>
        <Box mr={1} dataTestId="plain" />
      </AppFrame.Main>,
    );
    expect(screen.getByTestId('plain')).toHaveStyle({ marginRight: '8px' });
    expect(screen.getByTestId('plain').style.paddingRight).toBe('');
  });

  it('keeps its own mr and pr outside a Main', () => {
    render(<Box bleed="end" pr={1} mr={1} dataTestId="loose" />);
    expect(screen.getByTestId('loose')).toHaveStyle({ marginRight: '8px', paddingRight: '8px' });
  });

  it('keeps its own mr and pr in a Dialog opened from a Main', () => {
    render(
      <AppFrame.Main endRoom={40}>
        <Dialog open onClose={noop}>
          <Box bleed="end" pr={1} mr={1} dataTestId="in-dialog" />
        </Dialog>
      </AppFrame.Main>,
    );
    expect(screen.getByTestId('in-dialog')).toHaveStyle({ marginRight: '8px', paddingRight: '8px' });
  });

  it.each(LAYERS)('bleeds nothing inside a %s opened from a Main', (_name, layer) => {
    render(<AppFrame.Main endRoom={40}>{layer(<Box bleed="end" dataTestId="in-layer" />)}</AppFrame.Main>);
    expect(screen.getByTestId('in-layer').style.marginRight).toBe('');
    expect(screen.getByTestId('in-layer').style.paddingRight).toBe('');
  });
});
