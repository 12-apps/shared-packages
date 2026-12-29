/**
 * The switcher: a button with the current place's name that opens, under it
 * (a popover) or from the bottom on a narrow screen (a sheet), the places the
 * person can go to: a search over every group and unit at any depth, the
 * places opened last, the network's tree with its groups closed, the places
 * outside any network, and the host's add action. It reads the tree through
 * the same `readTree` as the network screen and draws it from the same model;
 * where to go is the host's (`onChoose`).
 */
import { Popover } from '@12-apps/ui/data-display/Popover';
import { Sheet } from '@12-apps/ui/data-display/Sheet';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type JSX, type ReactNode, type RefObject } from 'react';

import type { TenantNetworkWebConfig } from '../react-config';
import type { TenantNetworkCopy } from './copy';
import { buildTree, type TenantNetworkNode } from '../tree-model';
import { readNetworkTree } from './read';
import type { TenantNetworkSwitcherCopy } from './switcher-copy';
import { nothingToSwitch, switcherEntries, type SwitcherEntry, type TenantSwitcherPlace } from './switcher-model';
import { SwitcherBody, type SwitcherRead, type TenantNetworkSwitcherProps } from './switcher-parts';
import { SwitcherTrigger } from './switcher-trigger';

export type { TenantNetworkSwitcherProps } from './switcher-parts';

/** Below this width the switcher comes up from the bottom as a sheet. */
const COMPACT_PX = 600;
/** The popover's width, in design px. */
const POPOVER_WIDTH = 340;
/**
 * The popover's height leaves this much of the screen free (about 30% of an
 * 800px window), so it stays near the prototype's 70%; inside, only the list
 * scrolls and the title, "close" and the search stay in view.
 */
const POPOVER_SPARE_PX = 240;

const NO_PLACES: readonly TenantSwitcherPlace[] = [];

function useSwitcherRead(config: TenantNetworkWebConfig): [SwitcherRead, () => void] {
  const [read, setRead] = useState<SwitcherRead>({ state: 'loading' });
  const live = useRef(true);
  const load = useCallback((): void => {
    setRead({ state: 'loading' });
    void readNetworkTree(config, 'tenant-network.switcher.read').then((outcome) => {
      if (live.current) setRead(outcome);
    });
  }, [config]);
  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
    };
  }, [load]);
  return [read, load];
}

/**
 * Nothing to show: no network and one place outside or none, once the read
 * says so. While the read is on its way, or after it failed, the same person
 * sees nothing either (nothing flashes, and an outage gives a one-place person
 * no control that only says the read failed); someone with two or more places
 * outside sees the trigger, the state inside it. Open, it stays while a retry
 * reads again.
 */
function rendersNothing(
  read: SwitcherRead,
  tree: readonly TenantNetworkNode[],
  outside: readonly TenantSwitcherPlace[],
  open: boolean,
): boolean {
  if (read.state !== 'loading' && read.state !== 'failed') return nothingToSwitch(tree, outside);
  return !open && new Set(outside.map((place) => place.id)).size <= 1;
}

interface FrameProps {
  readonly copy: TenantNetworkCopy;
  readonly words: TenantNetworkSwitcherCopy;
  readonly open: boolean;
  readonly anchor: RefObject<ComponentRef<typeof Button> | null>;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** A bottom sheet on a narrow screen, else a popover under the trigger; both titled, both closing on Escape. */
function SwitcherFrame({ copy, words, open, anchor, onClose, children }: FrameProps): JSX.Element {
  const compact = useCompact(COMPACT_PX);
  if (compact) {
    return (
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        position="bottom"
        size="xl"
        title={words.title}
        showCloseButton
        closeLabel={copy.close}
        asDialog
        dataTestId="switcher"
      >
        {open ? children : null}
      </Sheet>
    );
  }
  return (
    <Popover
      open={open}
      anchorEl={anchor.current}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      maxWidth={POPOVER_WIDTH}
      dataTestId="switcher"
    >
      <Box
        direction="column"
        gap={1}
        width={POPOVER_WIDTH}
        maxWidth="100%"
        maxHeight={{ viewportMinus: POPOVER_SPARE_PX }}
        p={1.5}
        role="dialog"
        aria-label={words.title}
      >
        <Box direction="row" align="center" justify="between" gap={1}>
          <Text weight="semibold">{words.title}</Text>
          <Button variant="text" color="neutral" size="sm" onClick={onClose} dataTestId="switcher-close">
            {copy.close}
          </Button>
        </Box>
        {children}
      </Box>
    </Popover>
  );
}

/**
 * Tells the host each time the switcher opens or closes (never at mount), and
 * gives focus back to the trigger on close. If the switcher goes away while
 * open, the host still hears `false`. Without that, a choice that remounts the
 * host's bar would leave the host's prompts held.
 */
function useOpenSignal(
  open: boolean,
  onOpenChange: ((open: boolean) => void) | undefined,
  trigger: RefObject<ComponentRef<typeof Button> | null>,
): void {
  const told = useRef(onOpenChange);
  told.current = onOpenChange;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current === open) return;
    if (!open) trigger.current?.focus();
    wasOpen.current = open;
    told.current?.(open);
  }, [open, trigger]);
  useEffect(() => {
    const said = wasOpen;
    const tell = told;
    return () => {
      if (said.current) tell.current?.(false);
    };
  }, []);
}

/** The switcher component a host mounts in its top bar, bound to the network config. */
export function createSwitcher(
  config: TenantNetworkWebConfig,
  words: TenantNetworkSwitcherCopy,
): (props: TenantNetworkSwitcherProps) => JSX.Element | null {
  function Switcher(props: TenantNetworkSwitcherProps): JSX.Element | null {
    const [read, retry] = useSwitcherRead(config);
    const [open, setOpen] = useState(false);
    const trigger = useRef<ComponentRef<typeof Button> | null>(null);
    const outside = props.outside ?? NO_PLACES;
    const tree = useMemo(() => (read.state === 'ready' ? buildTree(read.places) : []), [read]);
    const entries = useMemo(() => switcherEntries(tree, outside), [tree, outside]);

    useOpenSignal(open, props.onOpenChange, trigger);

    const close = useCallback((): void => setOpen(false), []);
    const toggle = useCallback((): void => setOpen((was) => !was), []);
    const { current, onChoose, onAdd } = props;
    const choose = useCallback(
      (entry: SwitcherEntry): void => {
        setOpen(false);
        if (entry.choice.id !== current.id) onChoose(entry.choice);
      },
      [current.id, onChoose],
    );
    const add = onAdd
      ? (): void => {
          setOpen(false);
          onAdd();
        }
      : undefined;

    if (!config.isEnabled() || rendersNothing(read, tree, outside, open)) return null;
    const whole = props.label ?? `${current.name}${props.nameSuffix ?? ''}`;
    return (
      <>
        <SwitcherTrigger
          name={current.name}
          nameSuffix={props.nameSuffix}
          tooltip={whole}
          label={words.open(whole)}
          shape={props.trigger ?? 'auto'}
          icon={props.icon}
          iconGlyph={props.iconGlyph}
          size={props.size}
          open={open}
          anchor={trigger}
          onToggle={toggle}
        />
        <SwitcherFrame copy={config.copy} words={words} open={open} anchor={trigger} onClose={close}>
          <SwitcherBody
            copy={config.copy}
            words={words}
            props={props}
            read={read}
            retry={retry}
            tree={tree}
            entries={entries}
            choose={choose}
            add={add}
          />
        </SwitcherFrame>
      </>
    );
  }
  return Switcher;
}
