import { writePx } from './box-px-write';

/** A child hung outside an edge of the box it stands in: see `hang` in `Box.base.ts`. */
export interface BoxHang {
  side: 'above' | 'below';
  /** The room between the two, in px at any text size. */
  gap: number;
}

/** What a `View` takes of it. */
interface Hung {
  position: 'absolute';
  left: '50%';
  transform: { translateX: '-50%' }[];
  top?: '100%';
  bottom?: '100%';
  marginTop?: number;
  marginBottom?: number;
}

/** `hang` as a `View` draws it: Yoga works out no `calc()`, so the room is a margin. */
export const hangStyle = (hang: BoxHang | undefined): Hung | null => {
  if (hang === undefined) return null;
  const past = '100%' as const;
  const across = { position: 'absolute' as const, left: '50%' as const, transform: [{ translateX: '-50%' as const }] };
  const room = `px(${hang.gap})` as const;
  const placed: object = hang.side === 'below' ? { ...across, top: past, marginTop: room } : { ...across, bottom: past, marginBottom: room };
  return writePx(placed, (px) => px) as Hung;
};
