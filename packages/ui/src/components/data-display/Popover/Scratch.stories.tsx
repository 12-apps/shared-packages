import React from 'react';
import { Popover } from './index';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

export default { title: 'Scratch/InPlace', component: Popover, parameters: { layout: 'fullscreen' } };
const LONG = 'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha antes de confirmar.';
function One({ name, short, keep, portal, right }: { name: string; short?: boolean; keep?: boolean; portal?: boolean; right?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const x = right ? 'right' : 'left';
  return (
    <div>
      <div ref={ref} data-testid={`${name}-anchor`} style={{ display: 'inline-block' }}><Button size="sm" onClick={() => setOpen(!open)}>{name}</Button></div>
      <Popover nonModal keepMounted={keep} disablePortal={!portal} open={open} anchorEl={ref.current}
        anchorOrigin={{ vertical: 'bottom', horizontal: x }} transformOrigin={{ vertical: 'top', horizontal: x }} maxWidth={260} dataTestId={name}>
        <Box p={2}><Text>{short ? 'Aviso' : LONG}</Text></Box>
      </Popover>
    </div>
  );
}
function Demo() {
  return (
    <Box p={2}>
      <One name="plain" /><One name="plain-short" short /><One name="plain-kept" keep /><One name="plain-right" right />
      <div style={{ position: 'relative', width: 120, marginLeft: 90, marginTop: 20 }}><One name="narrow" /><One name="narrow-right" right /><One name="narrow-portal" portal /></div>
      <div data-testid="scroller" style={{ position: 'relative', height: 120, overflow: 'auto', marginTop: 20 }}><div style={{ height: 80 }} /><One name="scrolled" /><One name="scrolled-kept" keep /><div style={{ height: 300 }} /></div>
      <div style={{ transform: 'translateX(20px)' }}><One name="moved" /><One name="moved-short" short /></div>
    </Box>
  );
}
export const InPlace = { render: () => <Demo /> };

function Mounted({ name, right }: { name: string; right?: boolean }) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const x = right ? 'right' : 'left';
  return (
    <div style={{ position: 'relative', width: 120, marginLeft: 90, marginTop: 20, marginBottom: 160 }}>
      <div ref={setAnchor} data-testid={`${name}-anchor`} style={{ display: 'inline-block' }}><Button size="sm">{name}</Button></div>
      <Popover nonModal disablePortal open anchorEl={anchor} anchorOrigin={{ vertical: 'bottom', horizontal: x }} transformOrigin={{ vertical: 'top', horizontal: x }} maxWidth={260} dataTestId={name}>
        <Box p={2}><Text>{LONG}</Text></Box>
      </Popover>
    </div>
  );
}
export const MountedOpen = { render: () => <Box p={2}><Mounted name="first" /><Mounted name="first-right" right /></Box> };
