// A computed colour as [r, g, b, alpha], whatever notation the browser hands back.
const canvas = document.createElement("canvas");
canvas.width = 1;
canvas.height = 1;
const brush = canvas.getContext("2d", { willReadFrequently: true });
const memo = new Map();

function read(text) {
  const plain = /^rgba?\(([^)]+)\)$/.exec(text);
  if (plain) {
    const [r, g, b, a] = plain[1].split(/[ ,/]+/).map(Number);
    return [r, g, b, a ?? 1];
  }
  brush.clearRect(0, 0, 1, 1);
  brush.fillStyle = "rgba(0, 0, 0, 0)";
  brush.fillStyle = text;
  brush.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

export function rgba(text) {
  if (!memo.has(text)) memo.set(text, read(text));
  return memo.get(text);
}

export const seen = (text) => Boolean(text) && text !== "none" && !text.startsWith("url(") && rgba(text)[3] > 0;
