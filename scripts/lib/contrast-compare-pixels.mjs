// What the pictures say: the ground under each word, icon, edge and mark of a
// scene, and the contrast it reads at. Pure but for `decode`, which only unzips.
import { inflateSync } from "node:zlib";

import { hex, ratio } from "./contrast-compare-verdict.mjs";

function paeth(a, b, c) {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

const FILTERS = [() => 0, (a) => a, (a, b) => b, (a, b) => (a + b) >> 1, paeth];

function unfilter(raw, width, height, size) {
  const stride = width * size;
  const data = Buffer.alloc(stride * height);
  for (let at = 0; at < data.length; at += 1) {
    const x = at % stride;
    const y = (at - x) / stride;
    const left = x >= size ? data[at - size] : 0;
    const up = y > 0 ? data[at - stride] : 0;
    const corner = y > 0 && x >= size ? data[at - stride - size] : 0;
    data[at] = raw[at + y + 1] + FILTERS[raw[y * (stride + 1)]](left, up, corner);
  }
  return data;
}

/** The browser's own PNG: 8 bits a channel, RGB or RGBA, not interlaced. */
export function decode(png) {
  const parts = [];
  let head = null;
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString("latin1", at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), size: body[9] === 6 ? 4 : 3 };
    if (type === "IDAT") parts.push(body);
    at += length + 12;
  }
  return { ...head, data: unfilter(inflateSync(Buffer.concat(parts)), head.width, head.height, head.size) };
}

/** A pixel of the page; a picture of a part of it says where that part starts. */
function pixel({ width, height, size, data, left = 0, top = 0 }, x, y) {
  const [px, py] = [Math.floor(x) - left, Math.floor(y) - top];
  if (px < 0 || py < 0 || px >= width || py >= height) return null;
  const at = (py * width + px) * size;
  return [data[at], data[at + 1], data[at + 2]];
}

/** Pixels of a box that one picture has and the other hides, as [shown, ground]. */
function drawnPixels(shown, hidden, [x, y, width, height]) {
  const out = [];
  const columns = Math.min(Math.ceil(width), 600);
  const count = columns * Math.min(Math.ceil(height), 400);
  for (let at = 0; at < count; at += 1) {
    const [px, py] = [x + (at % columns), y + Math.floor(at / columns)];
    const [one, other] = [pixel(shown, px, py), pixel(hidden, px, py)];
    if (!one || !other) continue;
    if (Math.abs(one[0] - other[0]) + Math.abs(one[1] - other[1]) + Math.abs(one[2] - other[2]) > 5) out.push([one, other]);
  }
  return out;
}

/** The part of the page that holds every item, or null where there is none of it. */
export function frameOf(items, width, height) {
  const edge = (pick, of, limit) => Math.min(limit, Math.max(0, pick(...items.map(({ rect }) => of(rect)))));
  const [left, top] = [edge(Math.min, ([x]) => Math.floor(x), width), edge(Math.min, ([, y]) => Math.floor(y), height)];
  const [right, bottom] = [edge(Math.max, ([x, , w]) => Math.ceil(x + w), width), edge(Math.max, ([, y, , h]) => Math.ceil(y + h), height)];
  return right > left && bottom > top ? [left, top, right - left, bottom - top] : null;
}

const over = (top, alpha, ground) => ground.map((part, i) => alpha * top[i] + (1 - alpha) * part);

/** The colour of a whole stroke of the word on this pixel: its group's fading counted, and a thin fill that lies on it. */
function inkOn(item, ground) {
  const ink = fadedOn(item, ground);
  return item.veil ? over(item.veil, item.veil[3], ink) : ink;
}

function fadedOn(item, ground) {
  const [, , , alpha] = item.ink;
  const { opacity, under } = item;
  if (opacity >= 1) return over(item.ink, alpha, ground);
  const share = opacity * under[3];
  const behind = share < 0.999 ? ground.map((part, i) => (part - share * under[i]) / (1 - share)) : ground;
  return over(over(item.ink, alpha, over(under, under[3], behind)), opacity, behind);
}

/** The ground most of these pixels have, and what share of them has it. */
function commonest(pixels) {
  const counts = new Map();
  for (const [, ground] of pixels) {
    const known = counts.get(hex(ground)) ?? { ground, count: 0 };
    counts.set(hex(ground), { ground, count: known.count + 1 });
  }
  const { ground, count } = [...counts.values()].reduce((high, one) => (one.count > high.count ? one : high));
  return { ground, share: count / pixels.length };
}

/** Two roundings of one colour. */
const alike = (a, b) => a.every((part, i) => Math.abs(part - b[i]) <= 1);

const reading = (ink, ground) => ({ ink: hex(ink), ground: hex(ground), ratio: ratio(ink, ground) });

/** The strongest pixels are whole strokes; the faint ones are their soft edges. */
function strongest(pixels) {
  const read = pixels.map(([ink, ground]) => ({ ink, ground, ratio: ratio(ink, ground) })).sort((a, b) => b.ratio - a.ratio);
  const { ink, ground } = read[Math.floor(read.length * 0.04)];
  return reading(ink, ground);
}

/** All but the few worst grounds of a word are better than this one. */
function lowestOf(item, pixels) {
  const read = pixels.map(([, ground]) => reading(inkOn(item, ground), ground)).sort((a, b) => a.ratio - b.ratio);
  return read[Math.floor(read.length * 0.05)];
}

function readWord(item, shots) {
  const pixels = drawnPixels(shots.full, shots.noWords, item.rect);
  if (pixels.length >= 3 && item.measured) return strongest(pixels);
  if (pixels.length >= 3) return lowestOf(item, pixels);
  // Clipped, scrolled away or the very colour of its ground.
  if (item.reckoned) return reading(inkOn(item, item.reckoned), item.reckoned);
  return { problem: "no pixel shows it", same: JSON.stringify([item.ink, item.opacity]) };
}

function readDrawn(item, shown, hidden) {
  const pixels = drawnPixels(shown, hidden, item.rect);
  return pixels.length >= 3 ? strongest(pixels) : { problem: "no pixel shows it", same: "" };
}

function readShape(item, shots) {
  const [x, y, width, height] = item.rect;
  const ground = pixel(shots.noIcons, x + width / 2, y + height / 2);
  if (!ground) return { problem: "outside the picture", same: JSON.stringify(item.ink) };
  return reading(over(item.ink, item.ink[3] * item.opacity, ground), ground);
}

const ALONG = [0.4, 0.5, 0.6];

/** Three points of one side: on the line, just outside it and just inside it. */
function sidePoints({ rect: [x, y, width, height], width: line = 0, offset = 0 }, side) {
  const on = line > 0 ? line / 2 - offset : 0.5;
  const away = line > 0 ? offset + 1.5 : 1.5;
  const into = line > 0 ? line - offset + 1.5 : 2.5;
  return ALONG.map((share) => {
    const at = (depth) =>
      ({
        Top: [x + width * share, y + depth],
        Bottom: [x + width * share, y + height - depth],
        Left: [x + depth, y + height * share],
        Right: [x + width - depth, y + height * share],
      })[side];
    return { on: at(on), out: at(-away), in: at(into) };
  });
}

/** A line is seen against whichever of its two neighbours it differs from most; a mark against what is around it. */
function readLine(item, shot) {
  const reads = item.sides
    .flatMap((side) => sidePoints(item, side))
    .map((point) => {
      const [on, out, inner] = [pixel(shot, ...point.on), pixel(shot, ...point.out), pixel(shot, ...point.in)];
      if (item.kind === "mark") return inner && out && reading(inner, out);
      if (!on || !(out || inner)) return null;
      const both = [out, inner].filter(Boolean).map((ground) => reading(on, ground));
      return both.sort((a, b) => b.ratio - a.ratio)[0];
    })
    .filter(Boolean)
    .sort((a, b) => b.ratio - a.ratio);
  return reads[Math.floor(reads.length / 2)] ?? { problem: "outside the picture", same: "" };
}

/** The strongest of an item's inks on a ground: an icon is told by the part that is seen best. */
const inked = (item, ground) => item.inks.map((ink) => reading(inkOn({ ...ink, veil: item.veil }, ground), ground)).reduce((high, one) => (one.ratio > high.ratio ? one : high));

/**
 * The same on every machine: the ink is the one the style states, since the
 * strongest pixel of a glyph is another one with another font, and the ground is
 * the one the styles make wherever the picture agrees. Only then is it `stated`.
 */
function readSteady(item, shots) {
  const { flat, on } = item.stand;
  const pixels = item.kind === "icon" ? drawnPixels(shots.noWords, shots.noIcons, item.rect) : drawnPixels(shots.full, shots.noWords, item.rect);
  const inks = item.inks !== null && !item.measured;
  if (pixels.length < 3) return { ...(inks ? unseen(item, flat) : NO_PIXEL), on };
  if (!inks) return { ...strongest(pixels), on };
  const { ground, share } = commonest(pixels);
  if (flat && alike(ground, flat)) return { ...stated(item, flat), on };
  if (share >= 0.9) return { ...inked(item, ground), on };
  const read = pixels.map(([, one]) => inked(item, one)).sort((a, b) => a.ratio - b.ratio);
  return { ...read[Math.floor(read.length * 0.05)], on };
}

const NO_PIXEL = { problem: "no pixel shows it", same: "" };

const unseen = (item, flat) => (item.kind === "text" && flat ? stated(item, flat) : NO_PIXEL);

function stated(item, flat) {
  const read = inked(item, flat);
  return { ...read, stated: read.ratio };
}

const READERS = {
  text: readWord,
  icon: (item, shots) => readDrawn(item, shots.noWords, shots.noIcons),
  pseudo: (item, shots) => readDrawn(item, shots.noIcons, shots.noPseudo),
  shape: readShape,
};

/** Each item of a scene with its ink, its ground and its contrast, or why it has none. */
export const readItems = (items, shots) =>
  items.map((item) => {
    const read = (item.steady ? readSteady : READERS[item.kind])?.(item, shots) ?? readLine(item, shots.noIcons);
    return { at: item.at, tag: item.tag, name: item.name, kind: item.kind, large: item.large, off: item.off, look: item.look ?? JSON.stringify([item.ink, item.opacity]), ...read };
  });
