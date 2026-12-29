// The COLOUR half of the ui-tokens scanner (FUT-8228): the theme states and
// solves every colour, and a component reads it. What each rule tells the
// reader is `./ui-tokens-messages.mjs`, every name it looks for
// `./ui-tokens-colour-words.mjs`; how a file is read is
// `./ui-tokens-colour-read.mjs` and what is under an ink
// `./ui-tokens-colour-grounds.mjs`; `no-story` needs the whole
// tree and is `./ui-tokens-stories.mjs`.
//
// The rules and what they CANNOT see are listed at the top of
// `scripts/ui-tokens-gate.mjs`.
import { dirname, join } from "node:path/posix";

import ts from "typescript";

import { claimsAround, elementOf, groundsUnder, objectAround, styleAround, tagOf, writtenIn } from "./ui-tokens-colour-grounds.mjs";
import { calledName, casesOf, isFixedColour, isText, leavesOf, nameOf, paintOf, propertiesOf, readNames, shadeRead, valueOf } from "./ui-tokens-colour-read.mjs";
import {
  CONSTANT_READ, CONTRAST_CALLS, DATA_GROUND_CALL, DISABLED, FILL_SHADES, FLOOR_NAME, GROUND_KEY, INK_KEY, LUMINANCE_WEIGHT, MATH_CALLS,
  MEASURE_NAME, MIX_CALLS, MUI_BUTTON, MUI_FILLED, MUI_INKED, PAINT_CLASS, PAINT_KEY, ROLE_NAMES, WORD_KEY, WORD_TAG,
} from "./ui-tokens-colour-words.mjs";
import { DATA_GROUNDS } from "./ui-tokens-data-grounds.mjs";
import { unwrap } from "./ui-tokens-relative.mjs";

const isNumber = (e) => Boolean(e) && ts.isNumericLiteral(unwrap(e));
const STYLE_ATTR = /^(sx|style|className|\w+Sx|\w+Style|\w+ClassName)$/;

// ---- calls ------------------------------------------------------------------

/** `audio.mix(a)`: a word this common is a colour's only on a theme, a palette or the tokens. */
function isOtherMix(call, called, ctx) {
  const callee = unwrap(call.expression);
  if (!/^(mix|blend)$/.test(called) || !ts.isPropertyAccessExpression(callee)) return false;
  const receiver = callee.expression.getText();
  return !/theme|palette|colou?r|token/i.test(receiver) && ctx.names.imports.get(receiver)?.name !== "*";
}

function checkCall(node, ctx) {
  if (!ts.isCallExpression(node)) return;
  const called = calledName(node, ctx.names);
  if (MATH_CALLS.has(called)) ctx.add("contrast-math", node);
  if (MIX_CALLS.has(called) && !isOtherMix(node, called, ctx)) ctx.add("colour-mix", node);
  const allowed = called === DATA_GROUND_CALL && Object.hasOwn(DATA_GROUNDS, ctx.path);
  if (CONTRAST_CALLS.has(called) && !allowed) ctx.add("contrast-call", node);
}

/** `color-mix(…)` written as CSS text. */
function checkMixText(node, ctx) {
  const isCss = isText(node) || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail;
  if (isCss && /color-mix\(/.test(node.text)) ctx.add("colour-mix", node);
}

/** `const MIN_CONTRAST = 4.5`, `{ minContrast: 4.5 }`. */
function checkFloor(node, ctx) {
  const isNamed = ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isBindingElement(node) || ts.isParameter(node);
  if (isNamed && isNumber(node.initializer) && FLOOR_NAME.test(nameOf(node))) ctx.add("contrast-math", node);
}

/** `0.2126 * r + 0.7152 * g + …`: the maths under any name. */
function checkWeight(node, ctx) {
  if (ts.isNumericLiteral(node) && LUMINANCE_WEIGHT.has(node.text)) ctx.add("contrast-math", node);
}

const COMPARISONS = new Set([
  ts.SyntaxKind.LessThanToken, ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanToken, ts.SyntaxKind.GreaterThanEqualsToken,
]);

/** `ratio >= 4.5`. A call on the other side was already counted as one. */
function checkThreshold(node, ctx) {
  if (!ts.isBinaryExpression(node) || !COMPARISONS.has(node.operatorToken.kind)) return;
  const measured = isNumber(node.right) ? node.left : isNumber(node.left) ? node.right : null;
  if (measured && !ts.isCallExpression(measured) && MEASURE_NAME.test(measured.getText())) ctx.add("contrast-math", node);
}

// ---- inks -------------------------------------------------------------------

const isAssigned = (node) => ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left);
const attributeValue = (node) => (ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer);

/** `{ key, value }` where a style states a value: a property, a JSX prop, `style.color = …`. */
function statedValue(node) {
  if (ts.isPropertyAssignment(node)) return { key: nameOf(node), value: node.initializer };
  if (ts.isShorthandPropertyAssignment(node)) return { key: nameOf(node), value: node.name };
  if (isAssigned(node)) return { key: node.left.name.text, value: node.right };
  return ts.isJsxAttribute(node) && node.initializer ? { key: node.name.getText(), value: attributeValue(node) } : null;
}

/** The same, and a `const` named as an ink. `{ color }` repeats a `const color` already read, unless it was destructured. */
function writtenInk(node, ctx) {
  if (ts.isVariableDeclaration(node) && node.initializer) return { key: nameOf(node), value: node.initializer };
  if (ts.isShorthandPropertyAssignment(node) && !ctx.names.locals.get(nameOf(node))?.of) return null;
  return statedValue(node);
}

const isBrandInkCall = (e, ctx) => ts.isCallExpression(e) && calledName(e, ctx.names) === "inkOver";

/** The role whose solid an ink was solved for: `x.contrastText`, `x.onFill`, `inkOver([x.main])`; null when it is no such ink. */
function brandInkRole(e, ctx) {
  if (isBrandInkCall(e, ctx)) {
    const fills = e.arguments[0] && unwrap(e.arguments[0]);
    const only = fills && ts.isArrayLiteralExpression(fills) && fills.elements.length === 1 ? shadeRead(fills.elements[0], ctx.names) : null;
    return only && FILL_SHADES.has(only.shade) ? only.role : null;
  }
  const read = shadeRead(e, ctx.names);
  return read && /^(contrastText|onFill)$/.test(read.shade) ? read.role : null;
}

const NOT_A_SOLID = new Set(["mix", "gradient", "glass", "plain"]);
const isForeignGround = (role) => (paint) => NOT_A_SOLID.has(paint.kind) || (paint.kind === "solid" && paint.role !== role);

/** The rule a brand's ink breaks where it is written, or null. */
function brandInkRule(role, { leaf: e, when }, node, ctx) {
  const grounds = groundsUnder(node, ctx.names, [...claimsAround(node), ...when]);
  if (grounds.some(isForeignGround(role))) return "brand-ink-ground";
  // `inkOver` with no ground in sight is a contrast-call already.
  return grounds.length === 0 && !isBrandInkCall(e, ctx) ? "role-ink" : null;
}

const FILL_SHADE = /^(main|dark|light)$/;
const ROLE_NAME = new RegExp(`^(${ROLE_NAMES})$`);

/** `<Button color="primary">` draws its words in the role's `main` unless it is `contained`; a `variant` read from elsewhere, or in a spread, may be. */
function isUnfilledButton(imported, element, ctx) {
  if (!MUI_BUTTON.test(imported.name)) return false;
  const props = element.attributes.properties;
  const variant = props.find((a) => ts.isJsxAttribute(a) && a.initializer && a.name.getText() === "variant");
  if (!variant) return !props.some(ts.isJsxSpreadAttribute);
  return leavesOf(attributeValue(variant), ctx.names).some((e) => isText(e) && e.text !== MUI_FILLED);
}

/** `<Typography color="primary">` of MUI: the prop is that role's `main`. */
function isMuiRole(e, node, ctx) {
  if (!ts.isJsxAttribute(node) || !isText(e) || !ROLE_NAME.test(e.text) || nameOf(node) !== "color") return false;
  const imported = ctx.names.imports.get(tagOf(elementOf(node)));
  if (!imported || !/^@mui\/|(^|\/)mui(\/|$)/.test(imported.from)) return false;
  return MUI_INKED.test(imported.name) || isUnfilledButton(imported, elementOf(node), ctx) || imported.from.startsWith("@mui/icons-material");
}

function inkRule(found, node, ctx) {
  const e = found.leaf;
  if (isFixedColour(e, ctx.names)) return "fixed-ink";
  const role = brandInkRole(e, ctx);
  if (role !== null) return brandInkRule(role, found, node, ctx);
  return isMuiRole(e, node, ctx) || FILL_SHADE.test(shadeRead(e, ctx.names)?.shade) ? "role-ink" : null;
}

/** `{ offsetY, blurRadius, color }` is a shadow, and its `color` is no ink. */
const isShadow = (node) => {
  const object = ts.isPropertyAssignment(node) ? objectAround(node) : null;
  return Boolean(object) && propertiesOf(object).some((p) => /^(offsetX|offsetY|blurRadius)$/.test(nameOf(p)));
};

function checkInk(node, ctx) {
  const written = writtenInk(node, ctx);
  if (!written || !INK_KEY.test(written.key) || isShadow(node)) return;
  const rules = new Set(casesOf(written.value, ctx.names).map((found) => inkRule(found, node, ctx)).filter(Boolean));
  for (const rule of rules) ctx.add(rule, node);
}

// ---- grounds ----------------------------------------------------------------

const NOT_A_TOKEN = new Set(["mix", "gradient", "fixed"]);

function checkGround(node, ctx) {
  const stated = statedValue(node);
  if (!stated || !GROUND_KEY.test(stated.key)) return;
  if (leavesOf(stated.value, ctx.names).some((e) => NOT_A_TOKEN.has(paintOf(e, ctx.names).kind))) ctx.add("ground-not-token", node);
}

// ---- opacity on words -------------------------------------------------------

/** The branch of a choice that is NOT the disabled one. */
function enabledValues(expr) {
  const e = unwrap(expr);
  if (!ts.isConditionalExpression(e)) return [e];
  const [yes, no] = [e.whenTrue, e.whenFalse];
  const condition = e.condition.getText();
  if (!DISABLED.test(condition)) return [...enabledValues(yes), ...enabledValues(no)];
  return enabledValues(condition.startsWith("!") ? yes : no);
}

function fades(e, ctx) {
  const held = ts.isIdentifier(e) ? ctx.names.locals.get(e.text)?.value : undefined;
  const value = unwrap(held ?? e);
  if (ts.isNumericLiteral(value)) return Number(value.text) > 0 && Number(value.text) < 1;
  return CONSTANT_READ.test(e.getText()) && !DISABLED.test(e.getText());
}

/** Does `p` reach its child `from` only when disabled: `'&:disabled': …`, `disabled ? … : `, `disabled && …`? */
function isDisabledBranch(p, from) {
  if (ts.isPropertyAssignment(p) || ts.isVariableDeclaration(p)) return DISABLED.test(p.name.getText());
  if (ts.isBinaryExpression(p)) return from === p.right && /^[^!]*disabled/i.test(p.left.getText());
  return ts.isConditionalExpression(p) && DISABLED.test(p.condition.getText()) && !enabledValues(p).includes(unwrap(from));
}

/** Is this node only reached in the disabled state? */
function isDisabledState(node) {
  for (let p = node.parent, from = node; p && !ts.isBlock(p) && !ts.isSourceFile(p); from = p, p = p.parent) {
    if (isDisabledBranch(p, from)) return true;
  }
  return false;
}

const hasWords = (element) => ts.isJsxOpeningElement(element) &&
  element.parent.children.some((c) => (ts.isJsxText(c) && c.text.trim() !== "") || (ts.isJsxElement(c) && WORD_TAG.test(tagOf(c.openingElement))));

/** A style handed to an element that holds words, or to `styled(Text)` / `styled('span')`; undefined to keep climbing. */
function wordsVerdict(p) {
  if (ts.isJsxAttribute(p)) return WORD_TAG.test(tagOf(elementOf(p))) || hasWords(elementOf(p));
  if (!ts.isCallExpression(p)) return undefined;
  const styled = /^styled\(\s*['"]?([\w.]+)/.exec(p.expression.getText());
  return styled ? WORD_TAG.test(styled[1]) : undefined;
}

function isStyleOfWords(node, ctx) {
  if (writtenIn(styleAround(node), ctx.names).some(({ property }) => WORD_KEY.test(nameOf(property)))) return true;
  for (let p = node.parent; p; p = p.parent) {
    const verdict = wordsVerdict(p);
    if (verdict !== undefined) return verdict;
  }
  return false;
}

function checkOpacity(node, ctx) {
  if (!ts.isPropertyAssignment(node) || nameOf(node) !== "opacity") return;
  if (!enabledValues(node.initializer).some((e) => fades(e, ctx)) || isDisabledState(node)) return;
  if (isStyleOfWords(node, ctx)) ctx.add("text-opacity", node);
}

// ---- a colour one component passes to another ---------------------------------

/** The folder of the component a file belongs to: `…/components/form/Button`. */
const componentFolder = (path) => /^(packages\/ui\/src\/components\/[^/]+\/[^/]+)(\/|$)/.exec(path)?.[1] ?? dirname(path);

/** Is this tag a component of the ui package, seen from OUTSIDE its own folder (a story is always outside)? */
function isUiComponent(tag, ctx) {
  const root = tag.split(".")[0];
  if (!/^[A-Z]/.test(root)) return false;
  const from = ctx.names.imports.get(root)?.from ?? "";
  if (/^@12-apps\/ui(\/|$)/.test(from)) return !from.startsWith("@12-apps/ui/mui");
  if (!ctx.path.startsWith("packages/ui/") || !from.startsWith(".")) return false;
  const target = join(dirname(ctx.path), from);
  return !/\/ui\/src\/(mui|tokens|provider)\b/.test(target) && (ctx.isStory || componentFolder(`${target}/`) !== componentFolder(ctx.path));
}

/** Does this property state a colour? A number is a step of the theme's own shadows, not one. */
const isPaint = (node) => (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && PAINT_KEY.test(nameOf(node)) &&
  !/^(['"](inherit|transparent|none)['"]|\d+)$/.test(valueOf(node).getText());

/** The value a style takes from a NAME: `...LOOK`, `[LOOK, …]`, `'&:hover': LOOK`. */
function takenFrom(node) {
  if (ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) return [node.expression];
  if (ts.isArrayLiteralExpression(node)) return node.elements;
  return ts.isPropertyAssignment(node) ? [node.initializer] : [];
}

function paints(value, ctx) {
  const seen = new Set();
  const visit = (node) => {
    if (seen.has(node)) return false;
    seen.add(node);
    if ((isText(node) && PAINT_CLASS.test(node.text)) || isPaint(node)) return true;
    return takenFrom(node).flatMap((e) => leavesOf(e, ctx.names)).some(visit) || Boolean(ts.forEachChild(node, (child) => visit(child) || undefined));
  };
  return leavesOf(value, ctx.names).some(visit);
}

/** Do these props (`{ sx: { color } }`) hold a style that paints? */
const propsPaint = (props, ctx) => leavesOf(props, ctx.names).filter(ts.isObjectLiteralExpression).flatMap((o) => writtenIn(o, ctx.names))
  .some(({ property }) => STYLE_ATTR.test(nameOf(property)) && paints(valueOf(property), ctx));

function checkPassed(node, ctx) {
  if (!ts.isJsxAttribute(node) && !ts.isJsxSpreadAttribute(node)) return;
  if (!isUiComponent(tagOf(elementOf(node)), ctx)) return;
  const painted = ts.isJsxSpreadAttribute(node)
    ? propsPaint(node.expression, ctx)
    : node.initializer && STYLE_ATTR.test(node.name.getText()) && paints(attributeValue(node), ctx);
  if (painted) ctx.add("passed-colour", node);
}

/** `args: { sx: { color } }` and `Story.args = …`: what a story hands to the component it shows. */
function checkArgs(node, ctx) {
  const stated = statedValue(node);
  if (stated?.key !== "args" || ts.isJsxAttribute(node)) return;
  const { shown } = ctx.names;
  const isUi = shown.length > 0 ? shown.some((name) => isUiComponent(name, ctx)) : ctx.path.startsWith("packages/ui/");
  if (isUi && propsPaint(stated.value, ctx)) ctx.add("passed-colour", node);
}

const SHIPPED_CHECKS = [checkCall, checkMixText, checkFloor, checkThreshold, checkWeight, checkInk, checkGround, checkOpacity, checkPassed];
const STORY_CHECKS = [checkPassed, checkArgs];

/** A story, or a fixture beside one (`X.stories.data.ts`). */
export const isStoryFile = (path) => /\.stories\./.test(path);

/** The colour checks for one file; `add` is the scanner's. A story is held to `passed-colour` only. */
export function colourChecks(path, sf, add) {
  const isStory = isStoryFile(path);
  const ctx = { path, isStory, names: readNames(sf), add };
  return { checks: isStory ? STORY_CHECKS : SHIPPED_CHECKS, ctx };
}
