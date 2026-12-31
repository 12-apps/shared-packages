import { useCompact } from "@12-apps/ui/layout/useCompact";

/** Two cards side by side, one under the other on a phone. */
export function useCardPairs(): 1 | 2 {
  return useCompact(600) ? 1 : 2;
}

/** Four short cards side by side, two on a tablet, one on a phone. */
export function useCardRow(): 1 | 2 | 4 {
  const pairs = useCardPairs();
  return useCompact(900) ? pairs : 4;
}
