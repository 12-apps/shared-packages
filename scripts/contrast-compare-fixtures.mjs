// What the selftests of scripts/contrast-compare.mjs share: pictures painted by
// hand, and the one way a case is held to what it expects.
import { deflateSync } from "node:zlib";

import { readItems } from "./lib/contrast-compare-pixels.mjs";

export const [WHITE, BLACK, GREY] = [[255, 255, 255], [0, 0, 0], [118, 118, 118]];

export function checks(label) {
  let failures = 0;
  return {
    same(what, got, expected) {
      const [one, other] = [JSON.stringify(got), JSON.stringify(expected)];
      if (one === other) return;
      failures += 1;
      console.error(`[${label}] FAIL: ${what}\n    got ${one}\n    expected ${other}`);
    },
    end() {
      if (failures > 0) process.exit(1);
      console.log(`[${label}] ok`);
    },
  };
}

/** A picture painted by a function of the point. */
export function picture(width, height, paint) {
  const data = Buffer.alloc(width * height * 3);
  for (let at = 0; at < width * height; at += 1) data.set(paint(at % width, Math.floor(at / width)), at * 3);
  return { width, height, size: 3, data };
}

export function png({ width, height, data }) {
  const chunk = (type, body) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    return Buffer.concat([length, Buffer.from(type), body, Buffer.alloc(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  // Every row is written with the "up" filter: the difference from the row above.
  const rows = Array.from({ length: height }, (_, y) => {
    const line = Buffer.alloc(width * 3 + 1, 2);
    for (let x = 0; x < width * 3; x += 1) line[x + 1] = data[y * width * 3 + x] - (y > 0 ? data[(y - 1) * width * 3 + x] : 0);
    return line;
  });
  return Buffer.concat([Buffer.alloc(8), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(rows)))]);
}

export const BOX = [10, 10, 20, 10];
export const inside = (x, y) => x >= 10 && x < 30 && y >= 10 && y < 20;
export const LETTER = (x, y) => inside(x, y) && x % 4 === 0;
/** A word of one ink on a chip of one fill, on a white page. */
export function scene(ink, fill, more = {}) {
  const bare = picture(40, 30, (x, y) => (inside(x, y) ? fill : WHITE));
  const shots = { full: picture(40, 30, (x, y) => (LETTER(x, y) ? ink : inside(x, y) ? fill : WHITE)), noWords: bare, noIcons: bare };
  const word = { at: "0", tag: "span", name: "New", kind: "text", rect: BOX, ink: [...ink, 1], opacity: 1, under: [0, 0, 0, 0], ...more };
  return readItems([word, { at: "0", tag: "span", name: "New", kind: "mark", rect: BOX, sides: ["Top", "Bottom"] }], shots);
}
