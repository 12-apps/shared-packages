// What is painted UNDER an ink, for the colour rules (`./ui-tokens-colour.mjs`):
// the style object the ink is written in with its spreads opened, the style
// beside it, or the element around it, each branch met only by the ink of the
// same branch. Syntax only, one file.
import ts from "typescript";

import { casesOf, claimsOf, contradicts, nameOf, paintOf, propertiesOf, shadeRead, valueOf } from "./ui-tokens-colour-read.mjs";
import { GROUND_KEY, INK_SHADE, LOOK_GROUND_KEY, STYLE_KEY, STYLE_PROP } from "./ui-tokens-colour-words.mjs";

const isObject = (e) => ts.isObjectLiteralExpression(e);
/** A style is one object, or a list of them where the last one wins (`style={[base, { … }]}`). */
const isStyle = (e) => isObject(e) || ts.isArrayLiteralExpression(e);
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

/** The list a style is an item of (`[base, { color }]`, `[...[{ color }]]`), or undefined. */
function listAround(style) {
  const holder = holderOf(style);
  const list = ts.isSpreadElement(holder) ? holder.parent : holder;
  return ts.isArrayLiteralExpression(list) ? list : undefined;
}

const isAnswer = (p) => ts.isArrowFunction(p) || ts.isReturnStatement(p) || ts.isBlock(p) || ts.isJsxExpression(p);

/** Is this list an element's own style, `style={[…]}` or `style={({ pressed }) => […]}`, and not a list of data? */
function isListOfElement(list) {
  let p = holderOf(list);
  while (isAnswer(p) || isWrapper(p)) p = p.parent;
  return ts.isJsxAttribute(p) && STYLE_PROP.test(p.name.getText());
}

/** The outermost list around a style. */
function outerList(style) {
  const list = listAround(style);
  return list ? outerList(list) : style;
}

/** The whole style a node belongs to: `...(on ? { color } : {})` is part of the object it is spread into, and an item part of its element's list. */
export function styleAround(node) {
  let object = objectAround(node);
  while (object && ts.isSpreadAssignment(holderOf(object))) object = holderOf(object).parent;
  const list = object && outerList(object);
  return list && list !== object && isListOfElement(list) ? list : object;
}

/** Every property of a style in the order written, a spread or a list of this file opened, each with what is known where it applies. */
export function writtenIn(style, names, when = [], depth = 4) {
  return (isObject(style) ? style.properties : style.elements).flatMap((p) => {
    if (ts.isObjectLiteralElement(p) && !ts.isSpreadAssignment(p)) return propertiesOf({ properties: [p] }).map((property) => ({ property, when }));
    if (depth === 0) return [];
    const value = ts.isSpreadAssignment(p) || ts.isSpreadElement(p) ? p.expression : p;
    return casesOf(value, names, undefined, when).filter((c) => isStyle(c.leaf)).flatMap((c) => writtenIn(c.leaf, names, c.when, depth - 1));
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

/** The grounds one style paints where `known` holds. The last one written covers the ones before it. */
function paintedBy(style, names, known) {
  const layers = { colour: [], image: [] };
  for (const { property, when } of writtenIn(style, names)) {
    if (!GROUND_KEY.test(nameOf(property))) continue;
    const layer = /image$/i.test(nameOf(property)) ? "image" : "colour";
    const paints = paintsFor(valueOf(property), names, when, known);
    layers[layer] = holdsIn(when, known) ? paints : [...layers[layer], ...paints];
  }
  return [...layers.colour, ...layers.image];
}

/** `'& .x'`, `'&::after'`, `'&:hover'`, `'@media …'`, `[theme.breakpoints.up('md')]`: a style written inside the one it belongs to. */
const isNested = (property) => /^[&:@]|^\[(`&|.*\bbreakpoints\b)/.test(nameOf(property) || property.name.getText());
/** Pseudo-classes, classes and attributes of the element ITSELF: no `::after`, no `& .part`, whose paint is not under its words. */
const OWN_STATE = /^(?=[&:])&*(:(?!before\b|after\b)[\w-]+(\([^()]*(\([^()]*\)[^()]*)*\))?|\.[\w-]+|\[[^\]]*\])+$/;
/** `'&:hover, &:focus'`: a state when any selector of the list is one. */
const isState = (property) => nameOf(property).split(/,(?![^(]*\))/).some((selector) => OWN_STATE.test(selector.trim()));
/** The whole styles a value may be where `known` holds: `on ? { … } : { … }` meets an ink of the same branch only. */
const stylesIn = (value, names, known) => casesOf(value, names).filter((c) => !contradicts(c.when, known)).map((c) => c.leaf).filter(isStyle);

/** The grounds a style paints under its ink: its own, and a hover's that states no ink of its own. */
function groundsOf(style, names, known) {
  const states = writtenIn(style, names).filter(({ property, when }) => isState(property) && !contradicts(when, known)).flatMap(({ property }) => stylesIn(valueOf(property), names, known))
    .filter((inner) => !writtenIn(inner, names).some(({ property }) => nameOf(property) === "color"));
  return [style, ...states].flatMap((o) => paintedBy(o, names, known));
}

/** Is this handed to an element or to `StyleSheet.create`? There `fill` paints a glyph, not what is behind the words. */
function isRealStyle(style) {
  let p = style.parent;
  while (p && !ts.isJsxAttribute(p) && !ts.isCallExpression(p)) p = p.parent;
  if (!p) return false;
  return ts.isJsxAttribute(p) ? STYLE_PROP.test(p.name.getText()) : p.expression.getText() === "StyleSheet.create";
}

/** `{ ground: x.main, ink: x.contrastText }`: a look names its ground in its own words. An ink held as a `fill` is no ground. */
function groundsOfLook(style, names, known) {
  return writtenIn(style, names).filter(({ property }) => LOOK_GROUND_KEY.test(nameOf(property)))
    .flatMap(({ property, when }) => casesOf(valueOf(property), names, undefined, when))
    .filter(({ leaf, when }) => !contradicts(when, known) && !INK_SHADE.test(shadeRead(leaf, names)?.shade)).map(({ leaf }) => paintOf(leaf, names));
}

/** The grounds the style around an ink paints itself, a look's when it paints none by a style's own keys. */
function ownGrounds(style, names, known) {
  const painted = groundsOf(style, names, known);
  return painted.length > 0 || isRealStyle(style) ? painted : groundsOfLook(style, names, known);
}

/** The grounds of the style around an ink: its own, the ones of the style it is a state of, or of its siblings (`{ container, label }`, as native styles are written), or of the other items of its list. */
function groundsInStyle(style, names, known) {
  if (!style) return [];
  const painted = ownGrounds(style, names, known);
  const list = listAround(style);
  if (painted.length === 0 && list) return groundsInStyle(list, names, known);
  const holder = holderOf(style);
  if (painted.length > 0 || !ts.isPropertyAssignment(holder)) return painted;
  const outer = styleAround(holder);
  if (isNested(holder)) return groundsInStyle(outer, names, known);
  return outer ? propertiesOf(outer).flatMap((p) => stylesIn(valueOf(p), names, known)).flatMap((o) => groundsOf(o, names, known)) : [];
}

/** The grounds an element paints itself: `sx`, `style`, a scroll view's content, `bgcolor`. */
function groundsOfElement(element, names, known) {
  return element.attributes.properties.filter((a) => ts.isJsxAttribute(a) && a.initializer).flatMap((a) => {
    const value = ts.isJsxExpression(a.initializer) ? a.initializer.expression : a.initializer;
    const key = a.name.getText();
    if (GROUND_KEY.test(key)) return paintsFor(value, names, [], known);
    return STYLE_KEY.test(key) ? stylesIn(value, names, known).flatMap((o) => groundsOf(o, names, known)) : [];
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
