// What is painted UNDER an ink, for the colour rules (`./ui-tokens-colour.mjs`):
// the style object the ink is written in with its spreads opened, the style
// beside it, or the element around it, each branch met only by the ink of the
// same branch. Syntax only, one file.
import ts from "typescript";

import { casesOf, claimsOf, contradicts, nameOf, paintOf, propertiesOf, valueOf } from "./ui-tokens-colour-read.mjs";
import { GROUND_KEY } from "./ui-tokens-colour-words.mjs";

const isObject = (e) => ts.isObjectLiteralExpression(e);
const isAnd = (p) => ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken;
const isWrapper = (p) => ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isConditionalExpression(p) || isAnd(p);

/** The object literal a node is written in, inside the same element. */
export function objectAround(node) {
  let p = node.parent;
  while (p && !isObject(p) && !ts.isJsxAttributes(p)) p = p.parent;
  return p && isObject(p) ? p : null;
}

/** What holds a value once the choices and brackets around it are gone. */
function holderOf(value) {
  let p = value.parent;
  while (p && isWrapper(p)) p = p.parent;
  return p;
}

/** The whole style a node belongs to: `...(on ? { color } : {})` is part of the object it is spread into. */
export function styleAround(node) {
  let object = objectAround(node);
  while (object && ts.isSpreadAssignment(holderOf(object))) object = holderOf(object).parent;
  return object;
}

/** Every property of a style in the order written, a spread of this file opened, each with what is known where it applies. */
export function writtenIn(object, names, when = [], depth = 3) {
  return object.properties.flatMap((p) => {
    if (!ts.isSpreadAssignment(p)) return propertiesOf({ properties: [p] }).map((property) => ({ property, when }));
    if (depth === 0) return [];
    return casesOf(p.expression, names, undefined, when).filter((c) => isObject(c.leaf)).flatMap((c) => writtenIn(c.leaf, names, c.when, depth - 1));
  });
}

/** What is known where a node is written: the choices it sits in. */
export function claimsAround(node) {
  const claims = [];
  for (let p = node.parent, from = node; p && !ts.isBlock(p); from = p, p = p.parent) {
    if (ts.isConditionalExpression(p) && from !== p.condition) claims.push(...claimsOf(p.condition, from === p.whenTrue));
    if (isAnd(p) && from === p.right) claims.push(...claimsOf(p.left, true));
  }
  return claims;
}

const paintsFor = (value, names, when, known) => casesOf(value, names, undefined, when).filter((c) => !contradicts(c.when, known)).map((c) => paintOf(c.leaf, names));
const holdsIn = (when, known) => when.every(([text, value]) => known.some(([t, v]) => t === text && v === value));

/** The grounds one object paints where `known` holds. The last one written covers the ones before it. */
function paintedBy(object, names, known) {
  const layers = { colour: [], image: [] };
  for (const { property, when } of writtenIn(object, names)) {
    if (!GROUND_KEY.test(nameOf(property))) continue;
    const layer = /image$/i.test(nameOf(property)) ? "image" : "colour";
    const paints = paintsFor(valueOf(property), names, when, known);
    layers[layer] = holdsIn(when, known) ? paints : [...layers[layer], ...paints];
  }
  return [...layers.colour, ...layers.image];
}

const isState = (property) => /^[&:]/.test(nameOf(property));
const objectsIn = (property, names) => casesOf(valueOf(property), names).map((c) => c.leaf).filter(isObject);

/** The grounds a style paints under its ink: its own, and a hover's that states no ink of its own. */
function groundsOf(object, names, known) {
  const states = writtenIn(object, names).filter(({ property, when }) => isState(property) && !contradicts(when, known)).flatMap(({ property }) => objectsIn(property, names))
    .filter((inner) => !writtenIn(inner, names).some(({ property }) => nameOf(property) === "color"));
  return [object, ...states].flatMap((o) => paintedBy(o, names, known));
}

/** The grounds of the style around an ink: its own, the ones of the style it is a state of, or of its siblings (`{ container, label }`, as native styles are written). */
function groundsInStyle(style, names, known) {
  const painted = style ? groundsOf(style, names, known) : [];
  const holder = style && holderOf(style);
  if (painted.length > 0 || !holder || !ts.isPropertyAssignment(holder)) return painted;
  const outer = styleAround(holder);
  if (isState(holder)) return groundsInStyle(outer, names, known);
  return outer ? propertiesOf(outer).flatMap((p) => objectsIn(p, names)).flatMap((o) => groundsOf(o, names, known)) : [];
}

/** The grounds an element paints itself: `sx`, `style`, `bgcolor`. */
function groundsOfElement(element, names, known) {
  return element.attributes.properties.filter((a) => ts.isJsxAttribute(a) && a.initializer).flatMap((a) => {
    const value = ts.isJsxExpression(a.initializer) ? a.initializer.expression : a.initializer;
    const key = a.name.getText();
    if (GROUND_KEY.test(key)) return paintsFor(value, names, [], known);
    return /^(sx|style)$/.test(key) ? casesOf(value, names).map((c) => c.leaf).filter(isObject).flatMap((o) => groundsOf(o, names, known)) : [];
  });
}

/** The nearest ground an element around the ink paints, in the same file. */
function groundsBehind(node, names, known) {
  for (let p = node.parent; p; p = p.parent) {
    const element = ts.isJsxElement(p) ? p.openingElement : p;
    const isElement = ts.isJsxOpeningElement(element) || ts.isJsxSelfClosingElement(element);
    const painted = isElement ? groundsOfElement(element, names, known) : [];
    if (painted.length > 0) return painted;
  }
  return [];
}

/** The grounds under the ink written at `node`, where `known` holds. */
export function groundsUnder(node, names, known) {
  const painted = groundsInStyle(styleAround(node), names, known);
  return painted.length > 0 ? painted : groundsBehind(node, names, known);
}

export const tagOf = (element) => element.tagName.getText();
/** The JSX element an attribute is written on. */
export const elementOf = (attribute) => attribute.parent.parent;
