import { blend } from './color';
import { inkOver } from './ink-over';

/** A see-through face laid over the one under it: its stops, and the opacity they are laid at. */
export interface FaceWash {
  stops: readonly string[];
  opacity: number;
}

/**
 * The one ink that reads on every stop of a face a glyph stands on, `incumbent` kept while it does. Under a `wash` it is
 * read on each of the wash's stops as they show over each stop of the face.
 */
export const inkOnFace = (face: readonly string[], incumbent: string, wash?: FaceWash): string =>
  inkOver(wash ? wash.stops.flatMap((stop) => face.map((under) => blend(under, stop, wash.opacity))) : face, incumbent);
