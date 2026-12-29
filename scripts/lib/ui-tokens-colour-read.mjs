// How the colour rules (`./ui-tokens-colour.mjs`) READ one file: what a name
// was imported as, what a name of the same file holds, what a value may end as
// and on which condition, and what it paints. What a style object paints is
// `./ui-tokens-colour-grounds.mjs`. Syntax only, no type checker, so the
// native files and the other packages cost a parse and nothing more.
import ts from "typescript";

import { FILL_SHADES, GLASS_CALLS, MIX_CALLS, ROLE_NAMES, SOFT_SHADE } from "./ui-tokens-colour-words.mjs";
import { COLOR_FN, HEX, NAMED_COLORS, RAMP_STRING } from "./ui-tokens-keys.mjs";
import { unwrap } from "./ui-tokens-relative.mjs";

export const isText = (e) => ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e);
export const nameOf = (node) => {
  const n = node?.name;
  return n && (ts.isIdentifier(n) || isText(n)) ? n.text : "";
};

export const propertiesOf = (object) => object.properties.filter((p) => ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p));
export const valueOf = (property) => (ts.isPropertyAssignment(property) ? property.initializer : property.name);

// ---- the names of one file --------------------------------------------------

function readImport(names, node) {
  const from = node.moduleSpecifier.text;
  const clause = node.importClause;
  if (clause?.name) names.imports.set(clause.name.text, { name: clause.name.text, from });
  const bound = clause?.namedBindings;
  if (!bound) return;
  if (ts.isNamespaceImport(bound)) names.imports.set(bound.name.text, { name: "*", from });
  else for (const e of bound.elements) names.imports.set(e.name.text, { name: (e.propertyName ?? e.name).text, from });
}

/** A name declared twice in one file is not followed: which one a use means is a scope question. */
const declare = (names, name, value) => names.locals.set(name, names.locals.has(name) ? { twice: true } : value);

/** What a declared name holds: a `const`'s value, the member a destructuring takes, or nothing to follow. */
function heldBy(node) {
  if (ts.isBindingElement(node)) return { shade: (node.propertyName ?? node.name).getText(), of: node.parent.parent.initializer };
  return ts.isVariableDeclaration(node) ? { value: node.initializer } : {};
}

const isDeclaration = (node) =>
  ts.isFunctionDeclaration(node) || ts.isBindingElement(node) || ts.isParameter(node) || ts.isVariableDeclaration(node);

const isAssignment = (node) => ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken;

/** `ink = …` after a `let ink`: one more value the name may hold. */
function readAssignment(names, node) {
  if (ts.isIdentifier(node.left)) names.assigned.set(node.left.text, [...(names.assigned.get(node.left.text) ?? []), node.right]);
}

/** `component: Card` of a story's meta: what its `args` are handed to. */
const isShown = (node) => ts.isPropertyAssignment(node) && nameOf(node) === "component" && ts.isIdentifier(unwrap(node.initializer));

function readDeclaration(names, node) {
  if (ts.isImportDeclaration(node)) readImport(names, node);
  else if (isAssignment(node)) readAssignment(names, node);
  else if (isShown(node)) names.shown.push(unwrap(node.initializer).text);
  else if (isDeclaration(node) && node.name && ts.isIdentifier(node.name)) declare(names, node.name.text, heldBy(node));
}

/** `{ imports, locals, assigned, shown }` of a file. */
export function readNames(sf) {
  const names = { imports: new Map(), locals: new Map(), assigned: new Map(), shown: [] };
  const visit = (node) => {
    readDeclaration(names, node);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return names;
}

/** What a call calls: the imported name behind an alias, the member of `theme.alpha(…)`, or "" for a function of this file. */
export function calledName(call, names) {
  const callee = unwrap(call.expression);
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  if (!ts.isIdentifier(callee)) return "";
  const imported = names.imports.get(callee.text);
  if (imported) return imported.name === "default" ? callee.text : imported.name;
  return names.locals.has(callee.text) ? "" : callee.text;
}

// ---- values -----------------------------------------------------------------

const textOf = (e) => unwrap(e).getText().replace(/\s+/g, "").replace(/"/g, "'");
const KIND = ts.SyntaxKind;
const EQUALS = new Set([KIND.EqualsEqualsEqualsToken, KIND.EqualsEqualsToken]);
const DIFFERS = new Set([KIND.ExclamationEqualsEqualsToken, KIND.ExclamationEqualsToken]);

/** `tone === 'brand'` as claims, so it also meets a table read by `[tone]`. */
function claimEqual(left, right, value) {
  const claims = [[`${left}===${right}`, value]];
  return value && right.startsWith("'") ? [...claims, [left, right]] : claims;
}

/** What is known where `condition` came out as `value`: a list of `[text, value]`. `!on` is `on` the other way. */
export function claimsOf(condition, value) {
  const e = unwrap(condition);
  if (ts.isPrefixUnaryExpression(e) && e.operator === KIND.ExclamationToken) return claimsOf(e.operand, !value);
  if (!ts.isBinaryExpression(e)) return [[textOf(e), value]];
  const kind = e.operatorToken.kind;
  if (kind === (value ? KIND.AmpersandAmpersandToken : KIND.BarBarToken)) return [[textOf(e), value], ...claimsOf(e.left, value), ...claimsOf(e.right, value)];
  if (EQUALS.has(kind)) return claimEqual(textOf(e.left), textOf(e.right), value);
  return DIFFERS.has(kind) ? claimEqual(textOf(e.left), textOf(e.right), !value) : [[textOf(e), value]];
}

/** Can the two never hold at once? */
export const contradicts = (some, others) => some.some(([text, value]) => others.some(([t, v]) => t === text && v !== value));

/** What a function answers with: its concise body, or every `return` that is its own. */
function returnsOf(fn) {
  if (!ts.isBlock(fn.body)) return [fn.body];
  const found = [];
  const visit = (node) => {
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
    if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
  };
  visit(fn.body);
  return found;
}

/** The expressions a choice or a function may answer with, each with its claims; null when `e` is neither. */
function answersOf(e) {
  if (ts.isConditionalExpression(e)) return [[e.whenTrue, claimsOf(e.condition, true)], [e.whenFalse, claimsOf(e.condition, false)]];
  if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) return returnsOf(e).map((answer) => [answer, []]);
  if (!ts.isBinaryExpression(e)) return null;
  if (e.operatorToken.kind === KIND.AmpersandAmpersandToken) return [[e.right, claimsOf(e.left, true)]];
  return e.operatorToken.kind === KIND.QuestionQuestionToken || e.operatorToken.kind === KIND.BarBarToken ? [[e.left, []], [e.right, []]] : null;
}

/** The member a read takes: `{ of, key }`, or `{ of, index }` when the key is chosen at run time. */
function memberRead(e, names) {
  if (ts.isPropertyAccessExpression(e)) return { of: e.expression, key: e.name.text };
  if (ts.isElementAccessExpression(e)) {
    const index = unwrap(e.argumentExpression);
    return isText(index) ? { of: e.expression, key: index.text } : { of: e.expression, index: textOf(index) };
  }
  const bound = ts.isIdentifier(e) ? names.locals.get(e.text) : undefined;
  return bound?.of ? { of: bound.of, key: bound.shade } : null;
}

/** The values a member of a table of this file may hold (`INK.brand`, `INK[tone]`); empty when it is no such table. */
function tableCases(e, names, hops, when) {
  const read = memberRead(e, names);
  if (!read || hops === 0) return [];
  // A destructured name leads to another name, so it costs a hop: two of them may lead to each other.
  const tables = casesOf(read.of, names, ts.isIdentifier(e) ? hops - 1 : hops, when).filter((c) => ts.isObjectLiteralExpression(c.leaf));
  return tables.flatMap((table) => propertiesOf(table.leaf).filter((p) => read.index !== undefined || nameOf(p) === read.key).flatMap((p) => {
    const claims = read.index === undefined ? [] : claimEqual(read.index, `'${nameOf(p)}'`, true);
    return casesOf(valueOf(p), names, hops - 1, [...table.when, ...claims]);
  }));
}

/** What a name of this file may hold: its initial value and every one assigned to it. */
function heldValues(e, names) {
  const local = ts.isIdentifier(e) ? names.locals.get(e.text) : undefined;
  if (!local || local.twice || local.of) return [];
  return [local.value, ...(names.assigned.get(e.text) ?? [])].filter(Boolean);
}

/** `{ leaf, when }` for each value an expression may end as, looking through choices, functions, names and tables of the same file. */
export function casesOf(expr, names, hops = 3, when = []) {
  const e = expr && unwrap(expr);
  if (!e) return [];
  const answers = answersOf(e);
  if (answers) return answers.flatMap(([answer, claims]) => casesOf(answer, names, hops, [...when, ...claims]));
  const held = hops > 0 ? heldValues(e, names) : [];
  if (held.length > 0) return held.flatMap((value) => casesOf(value, names, hops - 1, when));
  const members = tableCases(e, names, hops, when);
  return members.length > 0 ? members : [{ leaf: e, when }];
}

export const leavesOf = (expr, names) => casesOf(expr, names).map((c) => c.leaf);

const SHADES = "main|dark|light|contrastText|wash|bannerWash";
const SHADE_STRING = new RegExp(`^(${ROLE_NAMES})\\.(${SHADES})$`);
const SHADE_TAIL = new RegExp(`^\\.(${SHADES})$`);

/** `theme.palette.primary`, `palette['primary']`, `'primary'` and a `const` that holds one of them are one role. */
function roleKey(expr, names) {
  const e = unwrap(expr);
  const [held, ...others] = heldValues(e, names).map(unwrap);
  const source = held && others.length === 0 && (ts.isPropertyAccessExpression(held) || ts.isElementAccessExpression(held)) ? held : e;
  return textOf(source).replace(/^.*\bpalette\??\.?(?=\w|\[)/, "").replace(/^\[(.+)\]$/, "$1").replace(/^'(.*)'$/, "$1").replace(/!$/, "");
}

/** `` `${color}.main` `` and `color + '.main'`: the role is chosen, the shade is written. */
function builtShade(e) {
  if (ts.isTemplateExpression(e)) return e.head.text === "" && e.templateSpans.length === 1 ? { of: e.templateSpans[0].expression, tail: e.templateSpans[0].literal.text } : null;
  return ts.isBinaryExpression(e) && e.operatorToken.kind === KIND.PlusToken && isText(e.right) ? { of: e.left, tail: e.right.text } : null;
}

/** `{ role, shade }` a leaf reads (`accent.main`, `'primary.main'`, `` `${color}.main` ``, a destructured `main`), or null. */
export function shadeRead(e, names) {
  if (isText(e)) {
    const m = SHADE_STRING.exec(e.text.trim());
    return m && { role: m[1], shade: m[2] };
  }
  const built = builtShade(e);
  if (built) return SHADE_TAIL.test(built.tail) ? { role: roleKey(built.of, names), shade: built.tail.slice(1) } : null;
  const read = memberRead(e, names);
  return read?.key === undefined ? null : { role: roleKey(read.of, names), shade: read.key };
}

const RAMP_READ = /palette\??\.(common|grey)\b|\b(absoluteInk|absolutes)\(.*\)\.(white|black)$/s;

/** A literal colour, a ramp step, or one of the two absolutes. */
export function isFixedColour(e, names) {
  if (isText(e)) {
    const text = e.text.trim();
    return HEX.test(text) || COLOR_FN.test(text) || RAMP_STRING.test(text) || NAMED_COLORS.has(text.toLowerCase());
  }
  if (ts.isIdentifier(e)) return /^(WHITE|BLACK)$/.test(names.imports.get(e.text)?.name ?? e.text);
  return (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) && RAMP_READ.test(e.getText());
}

function templatePaint(e) {
  const text = e.getText();
  if (/gradient\(/.test(text)) return { kind: "gradient" };
  // A hex alpha glued onto a colour: `${main}22`.
  return /\}[0-9a-fA-F]{2}`$/.test(text) || /color-mix\(/.test(text) ? { kind: "mix" } : { kind: "unknown" };
}

function callPaint(e, names) {
  const called = calledName(e, names);
  if (MIX_CALLS.has(called)) return { kind: "mix" };
  return { kind: GLASS_CALLS.has(called) ? "glass" : "unknown" };
}

const PLAIN_GROUND = /(^|\.)(background\.\w+|action\.\w+)$|^transparent$/;

function readPaint(e, names) {
  const read = shadeRead(e, names);
  if (read && FILL_SHADES.has(read.shade)) return { kind: "solid", role: read.role };
  if (read && SOFT_SHADE.test(read.shade)) return { kind: "plain" };
  return { kind: PLAIN_GROUND.test(isText(e) ? e.text.trim() : e.getText()) ? "plain" : "unknown" };
}

/** What one leaf paints as a ground: `mix`, `gradient`, `fixed`, `glass`, `plain`, `solid` (with its role) or `unknown`. */
export function paintOf(e, names) {
  if (builtShade(e) && shadeRead(e, names)) return readPaint(e, names);
  if (ts.isTemplateExpression(e) || (isText(e) && /gradient\(|color-mix\(/.test(e.text))) return templatePaint(e);
  if (isFixedColour(e, names)) return { kind: "fixed" };
  return ts.isCallExpression(e) ? callPaint(e, names) : readPaint(e, names);
}
