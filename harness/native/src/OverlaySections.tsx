import { Avatar } from '@12-apps/ui/data-display/Avatar';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Popover } from '@12-apps/ui/data-display/Popover';
import { Tooltip } from '@12-apps/ui/data-display/Tooltip';
import { Dialog, DialogContent, DialogHeader } from '@12-apps/ui/feedback/Dialog';
import { Modal, ModalContent } from '@12-apps/ui/feedback/Modal';
import { StackedModal, StackedModalContent, ModalStackProvider } from '@12-apps/ui/feedback/StackedModal';
import { UsableModal } from '@12-apps/ui/feedback/UsableModal';
import { Button } from '@12-apps/ui/form/Button';
import { Dashboard } from '@12-apps/ui/layout/Dashboard';
import { Drawer, DrawerContent, DrawerHeader } from '@12-apps/ui/layout/Drawer';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { TopLayer } from '@12-apps/ui/utility/TopLayer';
import * as React from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Section } from './Section';

/** The dashboard frame: the root, a header with a title and an action, and the body. */
export function DashboardSection(): React.JSX.Element {
  return (
    <Section title="Dashboard" testID="section-dashboard">
      <Dashboard testIdPrefix="dashboard">
        <Dashboard.Header title="Aparelhos">
          <Dashboard.Spacer />
          <Dashboard.Action>
            <Button size="sm" testID="dashboard-action">
              Adicionar
            </Button>
          </Dashboard.Action>
        </Dashboard.Header>
        <Dashboard.Body>
          <Text>Três aparelhos ligados à loja.</Text>
        </Dashboard.Body>
      </Dashboard>
    </Section>
  );
}

/** A root panel that opens a child panel: the stack's Back arrow lives on the child. */
export function StackedModalSection(): React.JSX.Element {
  const [root, setRoot] = React.useState(false);
  const [child, setChild] = React.useState(false);
  const [grand, setGrand] = React.useState(false);
  return (
    <Section title="StackedModal" testID="section-stacked-modal">
      <ModalStackProvider>
        <Button onClick={() => setRoot(true)} testID="stacked-open">
          Abrir painel
        </Button>
        <StackedModal
          open={root}
          onClose={() => setRoot(false)}
          navigationTitle="Aparelhos"
          backLabel="Voltar"
          closeLabel="Fechar"
          modalId="harness-root"
          dataTestId="stacked-root"
        >
          <StackedModalContent>
            <Stack gap={2}>
              <Text>Escolha um aparelho para ver os detalhes.</Text>
              <Button onClick={() => setChild(true)} testID="stacked-open-child">
                Balança do balcão
              </Button>
            </Stack>
          </StackedModalContent>
        </StackedModal>
        <StackedModal
          open={child}
          onClose={() => setChild(false)}
          navigationTitle="Balança do balcão"
          backLabel="Voltar"
          closeLabel="Fechar"
          modalId="harness-child"
          dataTestId="stacked-child"
        >
          <StackedModalContent>
            <Stack gap={2}>
              <Text>Conectada há 3 horas.</Text>
              <Button onClick={() => setGrand(true)} testID="stacked-open-grand">
                Calibrar
              </Button>
            </Stack>
          </StackedModalContent>
        </StackedModal>
        <StackedModal
          open={grand}
          onClose={() => setGrand(false)}
          navigationTitle="Calibrar a balança"
          backLabel="Voltar"
          closeLabel="Fechar"
          modalId="harness-grand"
          dataTestId="stacked-grand"
        >
          <StackedModalContent>
            <Text>Coloque o peso de 1 kg no prato.</Text>
          </StackedModalContent>
        </StackedModal>
      </ModalStackProvider>
    </Section>
  );
}

/** A plain modal from the bottom edge, and a persistent one only its button closes. */
export function ModalSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [persistentOpen, setPersistentOpen] = React.useState(false);
  return (
    <Section title="Modal" testID="section-modal">
      <Button onClick={() => setOpen(true)} testID="modal-open">
        Abrir aviso
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} variant="bottom" size="sm" aria-label="Aviso" dataTestId="plain-modal">
        <ModalContent>
          <Text>O pedido foi enviado para a cozinha.</Text>
        </ModalContent>
      </Modal>
      <Button onClick={() => setPersistentOpen(true)} testID="modal-persistent-open">
        Abrir confirmação
      </Button>
      <Modal
        open={persistentOpen}
        onClose={() => setPersistentOpen(false)}
        persistent
        aria-label="Confirmação"
        dataTestId="persistent-modal"
      >
        <ModalContent>
          <Text>Confirme para continuar.</Text>
          <Button onClick={() => setPersistentOpen(false)} testID="modal-persistent-close">
            Confirmar
          </Button>
        </ModalContent>
      </Modal>
    </Section>
  );
}

/** A sheet below 600px of window, a stacked panel from 600px. */
export function UsableModalSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <Section title="UsableModal" testID="section-usable-modal">
      <Button onClick={() => setOpen(true)} testID="usable-open">
        Abrir modal
      </Button>
      <UsableModal
        open={open}
        onClose={() => setOpen(false)}
        title="Novo aparelho"
        backLabel="Voltar"
        closeLabel="Fechar"
        dataTestId="usable"
        footer={
          <Button onClick={() => setOpen(false)} testID="usable-save">
            Salvar
          </Button>
        }
      >
        <Text>Dê um nome ao aparelho e escolha onde ele fica.</Text>
      </UsableModal>
    </Section>
  );
}

type Slots = 'direct' | 'plain' | 'flex';

/** How a caller may stand the slots in a drawer: in it, or behind a wrapper that may not shrink. */
const SLOTS: Record<Slots, { testID: string; label: string }> = {
  direct: { testID: 'drawer-open', label: 'Abrir gaveta' },
  plain: { testID: 'drawer-open-plain', label: 'Abrir gaveta com View' },
  flex: { testID: 'drawer-open-flex', label: 'Abrir gaveta com flex: 1' },
};

/** A bottom sheet that hugs its content, shaped by `paperStyle`. */
export function DrawerSection(): React.JSX.Element {
  const [slots, setSlots] = React.useState<Slots | null>(null);
  const [note, setNote] = React.useState('');
  const close = (): void => setSlots(null);
  const body = (
    <>
      <DrawerHeader onClose={close} closeLabel="Fechar gaveta" dataTestId="gaveta-header">
        Mesa 12
      </DrawerHeader>
      <DrawerContent dataTestId="gaveta-content">
        {Array.from({ length: 40 }, (_, index) => (
          <Text key={index}>{`${index + 1}. Escolha o que fazer com a mesa.`}</Text>
        ))}
        <TextInput
          testID="gaveta-field"
          accessibilityLabel="Observação"
          value={note}
          onChangeText={setNote}
          style={{ height: 40, borderWidth: 1 }}
        />
      </DrawerContent>
      <Stack p={2} dataTestId="gaveta-foot">
        <Button onClick={close}>Pronto</Button>
      </Stack>
    </>
  );
  return (
    <Section title="Drawer" testID="section-drawer">
      {(Object.keys(SLOTS) as Slots[]).map((shape) => (
        <Button key={shape} onClick={() => setSlots(shape)} testID={SLOTS[shape].testID}>
          {SLOTS[shape].label}
        </Button>
      ))}
      <Drawer
        open={slots !== null}
        onClose={close}
        anchor="bottom"
        height="auto"
        paperStyle={{ borderTopLeftRadius: 16, borderTopRightRadius: 16, maxWidth: 480, maxHeight: 600 }}
        dataTestId="gaveta"
        aria-label="Mesa 12"
      >
        {slots === 'plain' || slots === 'flex' ? (
          <View style={slots === 'flex' ? { flex: 1, minHeight: 0 } : null}>{body}</View>
        ) : (
          body
        )}
      </Drawer>
    </Section>
  );
}

/** The layer above everything, opened from inside a stacked panel. */
export function TopLayerSection(): React.JSX.Element {
  const [panel, setPanel] = React.useState(false);
  const [layer, setLayer] = React.useState(false);
  const close = React.useRef<React.ComponentRef<typeof Button>>(null);
  return (
    <Section title="TopLayer" testID="section-top-layer">
      <ModalStackProvider>
        <Button onClick={() => setPanel(true)} testID="top-layer-open-panel">
          Abrir painel com câmera
        </Button>
        <StackedModal
          open={panel}
          onClose={() => setPanel(false)}
          navigationTitle="Leitor"
          backLabel="Voltar"
          closeLabel="Fechar"
          modalId="harness-reader"
          dataTestId="top-layer-panel"
        >
          <StackedModalContent>
            <Button onClick={() => setLayer(true)} testID="top-layer-open">
              Ler código
            </Button>
          </StackedModalContent>
        </StackedModal>
      </ModalStackProvider>
      <TopLayer open={layer} onClose={() => setLayer(false)} label="Câmera" initialFocusRef={close} dataTestId="top-layer">
        <Stack gap={2} p={3} style={{ flex: 1, backgroundColor: '#000' }}>
          <Button ref={close} variant="outline" onClick={() => setLayer(false)} testID="top-layer-close">
            Fechar câmera
          </Button>
          <Text style={{ color: '#fff' }}>Aponte para o código.</Text>
        </Stack>
      </TopLayer>
    </Section>
  );
}

const NOTICE = 'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha.';

/** The same two inside something else: a paper written in a card that takes a press, and a notice in a short dialog. */
function PopoverInside(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  const [open, setOpen] = React.useState<'card' | 'dialog' | null>(null);
  const [anchor, setAnchor] = React.useState<React.ComponentRef<typeof Button> | null>(null);
  const opener = React.useRef<React.ComponentRef<typeof Button>>(null);
  const close = (): void => setOpen(null);
  return (
    <>
      <Stack direction="row" gap={1}>
        <Button ref={opener} variant="outline" onClick={() => setOpen('card')} testID="popover-card-open">
          Ver no pedido
        </Button>
        <Button variant="outline" onClick={() => setOpen('dialog')} testID="popover-dialog-open">
          Editar item
        </Button>
      </Stack>
      <Pressable onPress={() => setPresses((now) => now + 1)} testID="popover-card">
        <Text testID="popover-card-count">{`Pedido: ${presses}`}</Text>
        <Popover open={open === 'card'} anchorEl={opener.current} onClose={close} maxWidth={220} dataTestId="popover-in-card" aria-label="Pedido">
          <Text>{NOTICE}</Text>
        </Popover>
      </Pressable>
      <Dialog open={open === 'dialog'} size="xs" onClose={close} dataTestId="popover-dialog" aria-label="Editar item">
        <DialogHeader title="Editar item" />
        <DialogContent>
          <Button ref={setAnchor} testID="popover-dialog-add">
            Adicionar
          </Button>
          <Popover
            nonModal
            open={anchor !== null}
            anchorEl={anchor}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            maxWidth={220}
            dataTestId="popover-dialog-notice"
          >
            <Text>{NOTICE}</Text>
          </Popover>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** An anchored paper that takes the screen, and a notice that leaves it to what is under. */
export function PopoverSection(): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<React.ComponentRef<typeof Button> | null>(null);
  const [notice, setNotice] = React.useState(false);
  const [presses, setPresses] = React.useState(0);
  const opener = React.useRef<React.ComponentRef<typeof Button>>(null);
  const under = React.useRef<React.ComponentRef<typeof Button>>(null);
  const [underNode, setUnderNode] = React.useState<React.ComponentRef<typeof Button> | null>(null);
  const showNotice = (): void => {
    setUnderNode(under.current);
    setNotice(true);
  };
  return (
    <Section title="Popover" testID="section-popover">
      <Stack direction="row" gap={1}>
        <Button ref={opener} onClick={() => setAnchor(opener.current)} testID="popover-open">
          Ver aviso
        </Button>
        <Button variant="outline" onClick={showNotice} testID="popover-open-notice">
          Avisar
        </Button>
      </Stack>
      {anchor === null ? null : (
        // Taken away on close, not only closed: nothing is left to catch a click that follows the touch.
        <Popover
          open
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          maxWidth={220}
          dataTestId="popover"
          aria-label="Estoque"
        >
          <Text>{NOTICE}</Text>
          <Button size="sm" onClick={() => setAnchor(null)} testID="popover-done">
            Entendi
          </Button>
          <Button size="sm" variant="outline" testID="popover-details">
            Detalhes
          </Button>
        </Popover>
      )}
      <Button ref={under} variant="outline" onClick={() => setPresses((now) => now + 1)} testID="popover-under">
        {`Toques: ${presses}`}
      </Button>
      <Popover nonModal open={notice} anchorEl={underNode} maxWidth={220} dataTestId="popover-notice">
        <Text>{NOTICE}</Text>
      </Popover>
      <PopoverInside />
    </Section>
  );
}

/** A hint on a row with no tap of its own: the tooltip brings the press target. */
export function TooltipSection(): React.JSX.Element {
  const [around, setAround] = React.useState({ taps: 0, holds: 0 });
  const [faces, setFaces] = React.useState(0);
  return (
    <Section title="Tooltip" testID="section-tooltip">
      <Tooltip title="Esta mesa não tem itens para imprimir." dataTestId="tooltip">
        <Stack>
          <Text>Mesa 4</Text>
        </Stack>
      </Tooltip>
      <Tooltip title="Lance um pedido antes de fechar." dataTestId="tooltip-disabled">
        <Button disabled data-testid="tooltip-disabled-button">
          Fechar conta
        </Button>
      </Tooltip>
      <Tooltip title="Aguarde o envio terminar." dataTestId="tooltip-loading">
        <Button loading data-testid="tooltip-loading-button">
          Enviar pedido
        </Button>
      </Tooltip>
      <Tooltip title="Pedidos feitos no salão." dataTestId="tooltip-chip">
        <Chip label="Salão" />
      </Tooltip>
      <Tooltip title="Enviando a foto." dataTestId="tooltip-avatar">
        <Avatar loading fallback="MA" dataTestId="tooltip-avatar-face" onClick={() => setFaces((now) => now + 1)} />
      </Tooltip>
      <Text testID="tooltip-avatar-count">{`Aberturas: ${faces}`}</Text>
      <Pressable
        testID="tooltip-around"
        onPress={() => setAround((now) => ({ ...now, taps: now.taps + 1 }))}
        onLongPress={() => setAround((now) => ({ ...now, holds: now.holds + 1 }))}
      >
        <Tooltip title="">
          <Text>Mesa 9, sem aviso</Text>
        </Tooltip>
        <Text testID="tooltip-around-count">{`Toques: ${around.taps} · Longos: ${around.holds}`}</Text>
      </Pressable>
    </Section>
  );
}
