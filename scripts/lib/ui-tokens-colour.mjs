// The COLOUR half of the ui-tokens scanner (FUT-8228): the theme states and
// solves every colour, and a component reads it. What each rule tells the
// reader, and every name it looks for, is `./ui-tokens-colour-words.mjs`; how a
// file is read is `./ui-tokens-colour-read.mjs`; `no-story` needs the whole
// tree and is `./ui-tokens-stories.mjs`.
//
// The rules and what they CANNOT see are listed at the top of
// `scripts/ui-tokens-gate.mjs`.
import { dirname, join } from "node:path/posix";

import ts from "typescript";

import {
  calledName, elementOf, groundsUnder, isFixedColour, isText, leavesOf, nameOf, objectAround, paintOf, propertiesOf, readNames, shadeRead, tagOf, valueOf,
} from "./ui-tokens-colour-read.mjs";
import {
  CONSTANT_READ, CONTRAST_CALLS, DATA_GROUND_CALL, DATA_GROUNDS, DISABLED, FILL_SHADES, FLOOR_NAME, GROUND_KEY, INK_KEY, MATH_CALLS,
  MEASURE_NAME, MIX_CALLS, PAINT_CLASS, PAINT_KEY, STATUS_ROLE, WORD_KEY, WORD_TAG,
} from "./ui-tokens-colour-words.mjs";
import { unwrap } from "./ui-tokens-relative.mjs";

const isNumber = (e) => Boolean(e) && ts.isNumericLiteral(unwrap(e));
const STYLE_ATTR = /^(sx|style|className|\w+Sx|\w+Style|\w+ClassName)$/;

// ---- calls ------------------------------------------------------------------

function checkCall(node, ctx) {
  if (!ts.isCallExpression(node)) return;
  const called = calledName(node, ctx.names);
  if (MATH_CALLS.has(called)) ctx.add("contrast-math", node);
  if (MIX_CALLS.has(called)) ctx.add("colour-mix", node);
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

/** `{ key, value }` where a node writes a value under a name: a property, a JSX prop, a `const`. */
function writtenValue(node) {
  if (ts.isPropertyAssignment(node)) return { key: nameOf(node), value: node.initializer };
  if (ts.isVariableDeclaration(node) && node.initializer) return { key: nameOf(node), value: node.initializer };
  if (!ts.isJsxAttribute(node) || !node.initializer) return null;
  return { key: node.name.getText(), value: ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer };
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
function brandInkRule(role, e, node, ctx) {
  const grounds = groundsUnder(node, ctx.names);
  if (grounds.some(isForeignGround(role))) return "brand-ink-ground";
  // `inkOver` with no ground in sight is a contrast-call already.
  return grounds.length === 0 && !isBrandInkCall(e, ctx) ? "role-ink" : null;
}

const isFillShade = (read) => /^(main|dark|light)$/.test(read.shade) && !(read.shade === "main" && STATUS_ROLE.test(read.role));

function inkRule(e, node, ctx) {
  if (isFixedColour(e, ctx.names)) return "fixed-ink";
  const role = brandInkRole(e, ctx);
  if (role !== null) return brandInkRule(role, e, node, ctx);
  const read = shadeRead(e, ctx.names);
  return read && isFillShade(read) ? "role-ink" : null;
}

/** `{ offsetY, blurRadius, color }` is a shadow, and its `color` is no ink. */
const isShadow = (node) => {
  const object = ts.isPropertyAssignment(node) ? objectAround(node) : null;
  return Boolean(object) && propertiesOf(object).some((p) => /^(offsetX|offsetY|blurRadius)$/.test(nameOf(p)));
};

function checkInk(node, ctx) {
  const written = writtenValue(node);
  if (!written || !INK_KEY.test(written.key) || isShadow(node)) return;
  const rules = new Set(leavesOf(written.value, ctx.names).map((e) => inkRule(e, node, ctx)).filter(Boolean));
  for (const rule of rules) ctx.add(rule, node);
}

// ---- grounds ----------------------------------------------------------------

const NOT_A_TOKEN = new Set(["mix", "gradient", "fixed"]);

function checkGround(node, ctx) {
  if (!ts.isPropertyAssignment(node) || !GROUND_KEY.test(nameOf(node))) return;
  if (leavesOf(node.initializer, ctx.names).some((e) => NOT_A_TOKEN.has(paintOf(e, ctx.names).kind))) ctx.add("ground-not-token", node);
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

function isStyleOfWords(node) {
  if (propertiesOf(objectAround(node)).some((p) => WORD_KEY.test(nameOf(p)))) return true;
  for (let p = node.parent; p; p = p.parent) {
    const verdict = wordsVerdict(p);
    if (verdict !== undefined) return verdict;
  }
  return false;
}

function checkOpacity(node, ctx) {
  if (!ts.isPropertyAssignment(node) || nameOf(node) !== "opacity") return;
  if (!enabledValues(node.initializer).some((e) => fades(e, ctx)) || isDisabledState(node)) return;
  if (isStyleOfWords(node)) ctx.add("text-opacity", node);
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

function paints(value, ctx) {
  let found = false;
  const visit = (node) => {
    if (isText(node) && PAINT_CLASS.test(node.text)) found = true;
    const isPaint = (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && PAINT_KEY.test(nameOf(node));
    // A number is a step of the theme's own shadows, not a colour.
    if (isPaint && !/^(['"](inherit|transparent|none)['"]|\d+)$/.test(valueOf(node).getText())) found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  for (const leaf of leavesOf(value, ctx.names)) visit(leaf);
  return found;
}

function checkPassed(node, ctx) {
  if (!ts.isJsxAttribute(node) || !node.initializer || !STYLE_ATTR.test(node.name.getText())) return;
  if (!isUiComponent(tagOf(elementOf(node)), ctx)) return;
  if (paints(writtenValue(node).value, ctx)) ctx.add("passed-colour", node);
}

const SHIPPED_CHECKS = [checkCall, checkMixText, checkFloor, checkThreshold, checkInk, checkGround, checkOpacity, checkPassed];
const STORY_CHECKS = [checkPassed];

/** A story, or a fixture beside one (`X.stories.data.ts`). */
export const isStoryFile = (path) => /\.stories\./.test(path);

/** The colour checks for one file; `add` is the scanner's. A story is held to `passed-colour` only. */
export function colourChecks(path, sf, add) {
  const isStory = isStoryFile(path);
  const ctx = { path, isStory, names: readNames(sf), add };
  return { checks: isStory ? STORY_CHECKS : SHIPPED_CHECKS, ctx };
}
