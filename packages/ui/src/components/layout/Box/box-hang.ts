/** A child hung outside an edge of the box it stands in: see `hang` in `Box.base.ts`. */
export interface BoxHang {
  side: 'above' | 'below';
  /** The room between the two, in px at any text size. */
  gap: number;
}

/** `hang` as CSS. */
export const hangSx = (hang: BoxHang | undefined) =>
  hang !== undefined && {
    position: 'absolute',
    left: '50%',
    transform: 'translateX(-50%)',
    [hang.side === 'below' ? 'top' : 'bottom']: `calc(100% + ${hang.gap}px)`,
  };

/** `hang` as a `View` draws it: Yoga works out no `calc()`, so the room is a margin. */
export const hangStyle = (hang: BoxHang | undefined) => {
  if (hang === undefined) return null;
  const past = '100%' as const;
  const across = { position: 'absolute' as const, left: '50%' as const, transform: [{ translateX: '-50%' as const }] };
  return hang.side === 'below' ? { ...across, top: past, marginTop: hang.gap } : { ...across, bottom: past, marginBottom: hang.gap };
};
