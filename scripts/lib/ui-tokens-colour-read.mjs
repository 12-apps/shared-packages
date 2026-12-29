// How the colour rules (`./ui-tokens-colour.mjs`) READ one file: what a name
// was imported as, what a `const` of the same file holds, which style object a
// value sits in, and what a value paints. Syntax only, no type checker, so the
// native files and the other packages cost a parse and nothing more.
import ts from "typescript";

import { FILL_SHADES, GLASS_CALLS, GROUND_KEY, MIX_CALLS, ROLE_NAMES } from "./ui-tokens-colour-words.mjs";
import { COLOR_FN, HEX, NAMED_COLORS, RAMP_STRING } from "./ui-tokens-keys.mjs";
import { unwrap } from "./ui-tokens-relative.mjs";

export const isText = (e) => ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e);
export const nameOf = (node) => {
  const n = node?.name;
  return n && (ts.isIdentifier(n) || isText(n)) ? n.text : "";
};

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
const declare = (names, name, value) => names.locals.set(name, names.locals.has(name) ? {} : value);

/** What a declared name holds: a `const`'s value, the member a destructuring takes, or nothing to follow. */
function heldBy(node) {
  if (ts.isBindingElement(node)) return { shade: (node.propertyName ?? node.name).getText(), of: node.parent.parent.initializer };
  return ts.isVariableDeclaration(node) ? { value: node.initializer } : {};
}

const isDeclaration = (node) =>
  ts.isFunctionDeclaration(node) || ts.isBindingElement(node) || ts.isParameter(node) || ts.isVariableDeclaration(node);

function readDeclaration(names, node) {
  if (ts.isImportDeclaration(node)) readImport(names, node);
  else if (isDeclaration(node) && node.name && ts.isIdentifier(node.name)) declare(names, node.name.text, heldBy(node));
}

/** `{ imports, locals }` of a file. */
export function readNames(sf) {
  const names = { imports: new Map(), locals: new Map() };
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

const CHOICES = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken]);

/** The expressions a choice or a concise arrow may answer with; null when `e` is neither. */
function answersOf(e) {
  if (ts.isConditionalExpression(e)) return [e.whenTrue, e.whenFalse];
  if (ts.isArrowFunction(e)) return ts.isBlock(e.body) ? [] : [e.body];
  if (!ts.isBinaryExpression(e) || !CHOICES.has(e.operatorToken.kind)) return null;
  return e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? [e.right] : [e.left, e.right];
}

/** The values an expression may end as, looking through choices, a concise arrow and one `const` of the same file. */
export function leavesOf(expr, names, hops = 2) {
  const e = expr && unwrap(expr);
  if (!e) return [];
  const answers = answersOf(e);
  if (answers) return answers.flatMap((answer) => leavesOf(answer, names, hops));
  const held = ts.isIdentifier(e) && hops > 0 ? names.locals.get(e.text)?.value : undefined;
  return held ? leavesOf(held, names, hops - 1) : [e];
}

/** `theme.palette.primary`, `palette.primary` and `'primary'` are one role. */
const roleKey = (text) => text.replace(/\s+/g, "").replace(/^.*\bpalette\??\./, "").replace(/!$/, "");
const SHADE_STRING = new RegExp(`^(${ROLE_NAMES})\\.(main|dark|light|contrastText)$`);

/** `{ role, shade }` a leaf reads (`accent.main`, `'primary.main'`, a destructured `main`), or null. */
export function shadeRead(e, names) {
  if (isText(e)) {
    const m = SHADE_STRING.exec(e.text.trim());
    return m && { role: m[1], shade: m[2] };
  }
  if (ts.isPropertyAccessExpression(e)) return { role: roleKey(e.expression.getText()), shade: e.name.text };
  const bound = ts.isIdentifier(e) ? names.locals.get(e.text) : undefined;
  return bound?.of ? { role: roleKey(bound.of.getText()), shade: bound.shade } : null;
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
  return { kind: PLAIN_GROUND.test(isText(e) ? e.text.trim() : e.getText()) ? "plain" : "unknown" };
}

/** What one leaf paints as a ground: `mix`, `gradient`, `fixed`, `glass`, `plain`, `solid` (with its role) or `unknown`. */
export function paintOf(e, names) {
  if (ts.isTemplateExpression(e) || (isText(e) && /gradient\(|color-mix\(/.test(e.text))) return templatePaint(e);
  if (isFixedColour(e, names)) return { kind: "fixed" };
  return ts.isCallExpression(e) ? callPaint(e, names) : readPaint(e, names);
}

// ---- style objects ----------------------------------------------------------

export const propertiesOf = (object) => object.properties.filter((p) => ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p));
export const valueOf = (property) => (ts.isPropertyAssignment(property) ? property.initializer : property.name);

/** The style object a node is written in. */
export function objectAround(node) {
  let p = node.parent;
  while (p && !ts.isObjectLiteralExpression(p)) p = p.parent;
  return p ?? null;
}

const isState = (property) => /^[&:]/.test(nameOf(property));
const innerObject = (property) => {
  const v = unwrap(valueOf(property));
  return ts.isObjectLiteralExpression(v) ? v : null;
};

function groundsPaintedBy(object, names) {
  return propertiesOf(object).filter((p) => GROUND_KEY.test(nameOf(p))).flatMap((p) => leavesOf(valueOf(p), names)).map((e) => paintOf(e, names));
}

/** The grounds a style object paints under its ink: its own, and a hover's that states no ink of its own. */
function groundsOf(object, names) {
  const states = propertiesOf(object).filter(isState).map(innerObject)
    .filter((inner) => inner && !propertiesOf(inner).some((p) => nameOf(p) === "color"));
  return [object, ...states].flatMap((o) => groundsPaintedBy(o, names));
}

/** The grounds under the ink written at `node`: its own object's, else the ones its siblings paint (`{ container, label }`, as native styles are written). */
export function groundsUnder(node, names) {
  const own = objectAround(node);
  if (!own) return [];
  const painted = groundsOf(own, names);
  if (painted.length > 0) return painted;
  const table = ts.isPropertyAssignment(own.parent) ? objectAround(own.parent) : null;
  return table ? propertiesOf(table).map(innerObject).filter(Boolean).flatMap((o) => groundsOf(o, names)) : [];
}

export const tagOf = (element) => element.tagName.getText();
/** The JSX element an attribute is written on. */
export const elementOf = (attribute) => attribute.parent.parent;
