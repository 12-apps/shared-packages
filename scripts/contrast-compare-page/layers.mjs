// What a stack of fills makes, from the styles alone: no element, no pixel.

/** One colour written as a gradient, as the theme lightens a raised surface in the dark. */
const PLAIN = /^linear-gradient\((rgba?\([^)]*\)), \1\)$/;
export const plainOf = (image) => PLAIN.exec(image)?.[1];

/** A fill with another one over it, as one fill. */
export function lit(fill, top) {
  const alpha = top[3] + fill[3] * (1 - top[3]);
  return [...[0, 1, 2].map((i) => (top[i] * top[3] + fill[i] * fill[3] * (1 - top[3])) / (alpha || 1)), alpha];
}

const laid = (ground, [r, g, b, a]) => [r, g, b].map((part, i) => part * a + ground[i] * (1 - a));

/** The ground that layers make, the nearest first: `flat`, its colour, or null where a gradient or a blur is in it; `on`, that colour or the layers. */
export function groundOf(layers) {
  if (layers.some(({ more }) => more.length > 0)) return { flat: null, on: JSON.stringify(layers) };
  const flat = layers.toReversed().reduce((ground, { fill }) => laid(ground, fill), [255, 255, 255]).map(Math.round);
  return { flat, on: `rgb(${flat.join(", ")})` };
}

/** What most points of a word stand on, so a line that crosses it is not its ground; one point on a photo is a `photo`. */
export function mostOf(stands) {
  const votes = ({ on }) => stands.filter((one) => one.on === on).length;
  return stands.find(({ photo }) => photo) ?? stands.reduce((most, one) => (votes(one) > votes(most) ? one : most));
}
