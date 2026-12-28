import { useRef, useState } from 'react';

/** The role the panel is on (null composes one), and a new key per opening. */
interface Opened {
  roleId: string | null;
  key: number;
}

export function useOpenedRole(): {
  opened: Opened | null;
  open: (roleId: string | null) => void;
  close: () => void;
  /** Closes only that opening: a write that lands late must not close the next panel. */
  closeKey: (key: number) => void;
} {
  const [opened, setOpened] = useState<Opened | null>(null);
  const openings = useRef(0);
  return {
    opened,
    open: (roleId) => {
      openings.current += 1;
      setOpened({ roleId, key: openings.current });
    },
    close: () => setOpened(null),
    closeKey: (key) => setOpened((current) => (current?.key === key ? null : current)),
  };
}
