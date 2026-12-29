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

function pixel({ width, height, size, data }, x, y) {
  const [px, py] = [Math.floor(x), Math.floor(y)];
  if (px < 0 || py < 0 || px >= width || py >= height) return null;
  const at = (py * width + px) * size;
  return [data[at], data[at + 1], data[at + 2]];
}

/** Kept of the pixels found, evenly: a page-wide box can hold a million. */
const KEPT = 50_000;

/** How far one pixel of two pictures is from being the same. Reads the bytes in place: it runs for every pixel. */
function apart(one, other, x, y) {
  const [i, j] = [(y * one.width + x) * one.size, (y * other.width + x) * other.size];
  return Math.abs(one.data[i] - other.data[j]) + Math.abs(one.data[i + 1] - other.data[j + 1]) + Math.abs(one.data[i + 2] - other.data[j + 2]);
}

/** Pixels of the whole box that one picture has and the other hides, as [shown, ground]. */
function drawnPixels(shown, hidden, [x, y, width, height]) {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))];
  const right = Math.min(Math.floor(x) + Math.ceil(width), shown.width, hidden.width);
  const bottom = Math.min(Math.floor(y) + Math.ceil(height), shown.height, hidden.height);
  const across = Math.max(0, right - left);
  const found = [];
  for (let i = 0; i < across * Math.max(0, bottom - top); i += 1) {
    const at = [left + (i % across), top + Math.floor(i / across)];
    if (apart(shown, hidden, ...at) > 5) found.push(at);
  }
  const step = Math.ceil(found.length / KEPT);
  return found.filter((_, i) => i % step === 0).map((at) => [shown, hidden].map((shot) => pixel(shot, ...at)));
}

const over = (top, alpha, ground) => ground.map((part, i) => alpha * top[i] + (1 - alpha) * part);

/** The colour of a whole stroke of the word on this pixel, its group's fading counted. */
function inkOn(item, ground) {
  const [, , , alpha] = item.ink;
  const { opacity, under } = item;
  if (opacity >= 1) return over(item.ink, alpha, ground);
  const share = opacity * under[3];
  const behind = share < 0.999 ? ground.map((part, i) => (part - share * under[i]) / (1 - share)) : ground;
  return over(over(item.ink, alpha, over(under, under[3], behind)), opacity, behind);
}

const reading = (ink, ground) => ({ ink: hex(ink), ground: hex(ground), ratio: ratio(ink, ground) });

/** The strongest pixels are whole strokes; the faint ones are their soft edges. */
function strongest(pixels) {
  const read = pixels.map(([ink, ground]) => ({ ink, ground, ratio: ratio(ink, ground) })).sort((a, b) => b.ratio - a.ratio);
  const { ink, ground } = read[Math.floor(read.length * 0.04)];
  return reading(ink, ground);
}

/** Every ground under a thing of many tones, as one text: when it moves, the tones the reading passed over moved with it. */
const groundsOf = (grounds) => [...new Set(grounds.map(hex))].toSorted().join(" ");

function readWord(item, shots) {
  const pixels = drawnPixels(shots.full, shots.noWords, item.rect);
  if (pixels.length >= 3 && item.measured) {
    // Its strongest stroke says nothing of the others where they stand on another ground.
    const grounds = groundsOf(pixels.map(([, ground]) => ground));
    return { ...strongest(pixels), ...(grounds.includes(" ") && { grounds }) };
  }
  if (pixels.length >= 3) {
    const read = pixels.map(([, ground]) => reading(inkOn(item, ground), ground)).sort((a, b) => a.ratio - b.ratio);
    return read[Math.floor(read.length * 0.05)];
  }
  // Clipped, scrolled away or the very colour of its ground.
  if (item.reckoned) return { ...reading(inkOn(item, item.reckoned), item.reckoned), reckoned: true };
  return { problem: "no pixel shows it" };
}

function readDrawn(item, shown, hidden) {
  const pixels = drawnPixels(shown, hidden, item.rect);
  if (pixels.length < 3) return { problem: "no pixel shows it" };
  return { ...strongest(pixels), grounds: item.tones && groundsOf(pixels.map(([, ground]) => ground)) };
}

function readShape(item, shots) {
  const [x, y, width, height] = item.rect;
  const ground = pixel(shots.noIcons, x + width / 2, y + height / 2);
  if (!ground) return { problem: "outside the picture" };
  return reading(over(item.ink, item.ink[3] * item.opacity, ground), ground);
}

const ALONG = [0.4, 0.5, 0.6];

const OPPOSITE = { Top: "Bottom", Bottom: "Top", Left: "Right", Right: "Left" };

/** How deep a fill is read: past its border, past its soft edge, and never beyond the middle of a thin bar. */
function fillDepth({ rect: [, , width, height], borders = {} }, side) {
  const border = borders[side] ?? 0;
  const room = (side === "Top" || side === "Bottom" ? height : width) - border - (borders[OPPOSITE[side]] ?? 0);
  return border + Math.min(2.5, Math.max(0, room) / 2);
}

/** Three points of one side: on the line, just outside it and just inside it. */
function sidePoints(item, side) {
  const { rect: [x, y, width, height], width: line = 0, offset = 0 } = item;
  const on = line > 0 ? line / 2 - offset : 0.5;
  const away = line > 0 ? offset + 1.5 : 1.5;
  const into = line > 0 ? line - offset + 1.5 : fillDepth(item, side);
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

const between = (one, other) => one.reduce((sum, part, i) => sum + Math.abs(part - other[i]), 0);

/** Whether a point shows the item's own paint, where that is known: a fill whole, a line at least by half. */
function showsPaint({ kind, paint }, ink, ground) {
  if (!paint) return true;
  return between(ink, paint) <= Math.max(6, kind === "mark" ? 0 : between(ink, ground));
}

/** A line is seen against whichever of its two neighbours it differs from most; a mark against what is around it. */
function readPoint(item, shot, point) {
  const [on, out, inner] = [pixel(shot, ...point.on), pixel(shot, ...point.out), pixel(shot, ...point.in)];
  const [ink, grounds] = item.kind === "mark" ? [inner, [out]] : [on, [out, inner]];
  if (!ink || !grounds.some(Boolean)) return null;
  const read = (ground) => ({ ...reading(ink, ground), own: showsPaint(item, ink, ground) });
  return grounds.filter(Boolean).map(read).sort((a, b) => b.ratio - a.ratio)[0];
}

/** The reading of its middle point, and `points`: every one that shows the item's own paint, by its place, since a strong side hides a lost one. */
function readLine(item, shot) {
  const points = item.sides.flatMap((side) => sidePoints(item, side).map((point, i) => ({ place: `${side} ${i}`, side, ...readPoint(item, shot, point) })));
  const all = points.filter(({ ink }) => ink).sort((a, b) => b.ratio - a.ratio);
  const shown = all.filter(({ own }) => own);
  const reads = shown.length > 0 ? shown : all;
  if (reads.length === 0) return { problem: "outside the picture" };
  const { ink, ground, ratio: middle, own } = reads[Math.floor(reads.length / 2)];
  const read = { ink, ground, ratio: middle, points: shown };
  // Another thing lies over all of it: that thing was read, not this paint.
  return own ? read : { ...read, covers: [] };
}

/** A photo or a gradient: its tones are not read, so only what is around it is, to say when that moved. */
function readAround(item, { noIcons }) {
  const around = item.sides.flatMap((side) => sidePoints(item, side)).map(({ out }) => pixel(noIcons, ...out));
  return { grounds: groundsOf(around.filter(Boolean)) };
}

const READERS = {
  text: readWord,
  icon: (item, shots) => readDrawn(item, shots.noWords, shots.noIcons),
  pseudo: (item, shots) => readDrawn(item, shots.noIcons, shots.noPseudo),
  shape: readShape,
  picture: readAround,
};

/** Whether two boxes meet; a pixel apart still meets, since a soft edge is that wide. */
const meet = ([x, y, width, height], [left, top, across, down]) => x <= left + across + 1 && left <= x + width + 1 && y <= top + down + 1 && top <= y + height + 1;

/** The drawn shapes another one lies on, under or against: each is read against the page alone, never against the other. */
function crowdedShapes(items) {
  const shapes = items.filter(({ kind, ink, opacity }) => kind === "shape" && ink[3] * opacity > 0);
  return new Set(shapes.filter((one) => one.twoPaints || shapes.some((other) => other !== one && meet(one.rect, other.rect))));
}

/** Each item of a scene with its ink, its ground and its contrast, or why it has none. */
export function readItems(items, shots) {
  const crowded = crowdedShapes(items);
  return items.map((item) => {
    const read = READERS[item.kind]?.(item, shots) ?? readLine(item, shots.noIcons);
    const { at, tag, name, kind, part, covers, word, large, off } = item;
    return { at, tag, name, kind, part, covers, word, large, off, ...(crowded.has(item) && { crowded: true }), ...read };
  });
}
