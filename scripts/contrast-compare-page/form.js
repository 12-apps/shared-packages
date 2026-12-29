// The shape and the place of things, no colour of theirs.

/** What changes a picture and is no colour: a scene that differs in one of these alone is pictured, and judged by what the picture shows. */
const FORM = [
  "textAlign", "padding", "position", "zIndex", "overflow", "clipPath", "transform", "borderRadius", "backgroundSize", "backgroundPosition", "backgroundRepeat", "backgroundOrigin", "borderImageSource",
  "fontFamily", "fontStyle", "letterSpacing", "textTransform", "objectFit", "objectPosition", "appearance", "colorScheme", "strokeLinecap", "fillRule",
];

/** Those of one element, or of one pseudo-element, as one text. */
export const formOf = (cs) => FORM.map((name) => cs[name]).join(";");

/** The box of an element's own words. */
export function wordsRect(el) {
  const range = document.createRange();
  const texts = [...el.childNodes].filter((node) => node.nodeType === 3 && node.nodeValue.trim());
  range.setStartBefore(texts[0]);
  range.setEndAfter(texts.at(-1));
  return range.getBoundingClientRect();
}

/** A hard ring drawn with a shadow: no blur, some spread. `alone`: the shadow is nothing else. */
export function ringOf(shadow) {
  const plain = shadow.replace(/\([^)]*\)/g, (inside) => inside.replace(/,/g, ";"));
  const layers = plain.split(",");
  for (const one of layers) {
    const [, , blur, spread] = [...one.matchAll(/(-?[\d.]+)px/g)].map((hit) => Number(hit[1]));
    if (!one.includes("inset") && blur === 0 && spread > 0) return { spread, alone: layers.length === 1 };
  }
  return null;
}

export const KEPT_ASIDE = "defs,clipPath,mask,pattern,marker,symbol";

/** A shape filled and lined at once: its fill meets its own line, not the page. */
export const twoPaints = (paint) => ["fill", "fillServer", "stroke"].filter((name) => name in paint).length > 1;
