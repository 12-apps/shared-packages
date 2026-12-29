// Put a story's controls in a state. The browser's own pseudo-classes are forced
// from outside (scripts/lib/contrast-compare-visit.mjs) on what `mark` marks;
// `act` sends the events a control that keeps its state in JavaScript listens to.
import { pathOf } from "./reader.js";

const ROLES = ["button", "tab", "checkbox", "radio", "switch", "option", "menuitem", "menuitemcheckbox", "menuitemradio", "link", "slider", "combobox", "treeitem", "gridcell"];
const CONTROL = `button,a[href],input,textarea,select,summary,label,[tabindex],${ROLES.map((role) => `[role=${role}]`).join(",")}`;
const LISTENS = /^on(Mouse|Pointer|Hover|Click|Press)/;
const DEAD = ":disabled,[aria-disabled=true],.Mui-disabled";

const propsOf = (el) => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return key ? el[key] : {};
};

const listens = (el, pattern) => Object.entries(propsOf(el)).some(([name, value]) => pattern.test(name) && typeof value === "function");

const subjectsOf = (selectors) =>
  selectors
    .split(",")
    .map((one) => /^(.*?):(?:hover|focus|focus-visible|focus-within|active)\b/.exec(one.trim())?.[1])
    .filter((one) => one && !/[>+~\s]$/.test(one));

/** The subject of each `:hover`, `:focus` or `:active` rule: `.card:hover .icon` gives `.card`. */
function subjects() {
  const found = new Set();
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules?.length) walk(rule.cssRules);
      subjectsOf(rule.selectorText ?? "").forEach((one) => found.add(one));
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  return found;
}

const reachable = (el) => {
  const cs = getComputedStyle(el);
  return cs.pointerEvents !== "none" && cs.display !== "none" && !el.closest("[aria-hidden=true],[inert]") && el.getBoundingClientRect().width > 0;
};

function all() {
  const found = new Set(document.body.querySelectorAll(CONTROL));
  for (const el of document.body.querySelectorAll("*")) if (listens(el, LISTENS)) found.add(el);
  for (const selector of subjects()) {
    try {
      document.body.querySelectorAll(selector).forEach((el) => found.add(el));
    } catch {
      // A selector with half of a :not() or :is() names nothing by itself.
    }
  }
  return [...found].filter(reachable);
}

/** Mark every control for the outside; says how many. */
export function mark() {
  for (const el of document.querySelectorAll("[data-cc-control]")) el.removeAttribute("data-cc-control");
  const found = all();
  for (const el of found) el.setAttribute("data-cc-control", "");
  return found.length;
}

const elementAt = (path) => path.split(".").reduce((el, step) => el?.children[Number(step)], document.body);

const WORDS = /^(text|search|email|url|tel|password|number)$/;
const clickable = (el) => {
  if (el.matches(DEAD) || el.closest(DEAD) || el.localName === "textarea") return false;
  if (el.localName === "input" && WORDS.test(el.type) && el.getAttribute("role") !== "combobox") return false;
  if (el.localName === "label") return false;
  return el.matches("button,input,select,summary,[role]:not([role=slider]):not([role=dialog])") ? el.matches(CONTROL) : listens(el, /^on(Click|Press)/);
};

const ARIA = ["role", "type", "aria-haspopup", "aria-expanded", "aria-checked", "aria-selected", "aria-pressed", "aria-current"];

/** The grounds a control stands on, up to the first that hides the rest. */
function groundsOf(el) {
  const found = [];
  for (let at = el.parentElement; at; at = at.parentElement) {
    const { backgroundColor, backgroundImage } = getComputedStyle(at);
    if (backgroundColor !== "rgba(0, 0, 0, 0)" || backgroundImage !== "none") found.push(`${backgroundColor} ${backgroundImage}`);
    if (/^rgb\(/.test(backgroundColor)) break;
  }
  return found.join(">");
}

const ariaOf = (el) => ARIA.map((name) => el.getAttribute(name) ?? "").join("|");

/** What stands around a control, three steps up: a label floats over its field, a halo falls on its neighbour. */
function aroundOf(near) {
  return [...new Set([near, ...near.querySelectorAll("*")].map((one) => `${one.getAttribute("class")} ${one.getAttribute("style") ?? ""}`))].sort().join(">");
}

/** What makes a control answer a pointer as another does: its classes (each `:hover` rule hangs on one), its paint, its ground and what stands around it. */
export function faces(looks) {
  const around = new Map();
  const face = (el) => {
    const near = el.parentElement?.parentElement?.parentElement ?? document.body;
    if (!around.has(near)) around.set(near, aroundOf(near));
    return [el.localName, ariaOf(el), el.getAttribute("class"), el.matches(DEAD), looks(el), groundsOf(el), around.get(near)].join("|");
  };
  return [...new Set(all().map(face))];
}

/** The controls a click may change, each with what makes it the same control as another. */
export function controls(looks) {
  const found = all().filter(clickable);
  return found
    .filter((el) => !found.some((other) => other !== el && other.contains(el) && el.localName === "svg"))
    .map((el) => {
      const box = el.getBoundingClientRect();
      return { at: pathOf(el), name: (el.getAttribute("aria-label") || el.textContent).replace(/\s+/g, " ").trim().slice(0, 32) || `an unnamed ${el.localName}`, like: `${el.localName}|${ariaOf(el)}|${Math.round(box.height)}|${looks(el)}` };
    });
}

function send(el, Kind, type, more = {}) {
  const box = el.getBoundingClientRect();
  const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
  el.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, composed: true, view: window, button: 0, pointerType: "mouse", isPrimary: true, ...at, ...more }));
}

const enter = (el) => {
  send(el, PointerEvent, "pointerover");
  send(el, PointerEvent, "pointerenter", { bubbles: false });
  send(el, MouseEvent, "mouseover");
  send(el, MouseEvent, "mouseenter", { bubbles: false });
  send(el, PointerEvent, "pointermove");
  send(el, MouseEvent, "mousemove");
};

const focus = (el) => {
  send(el, FocusEvent, "focus", { bubbles: false });
  send(el, FocusEvent, "focusin");
};

const press = (el) => {
  enter(el);
  // A pressed combobox is an opened one: the click state reads it.
  if (el.getAttribute("role") === "combobox") return;
  send(el, PointerEvent, "pointerdown", { buttons: 1 });
  send(el, MouseEvent, "mousedown", { buttons: 1 });
  if (window.contrastNative && el.hasAttribute("tabindex")) send(el, KeyboardEvent, "keydown", { key: "Enter" });
};

const click = (el) => {
  enter(el);
  send(el, PointerEvent, "pointerdown", { buttons: 1 });
  send(el, MouseEvent, "mousedown", { buttons: 1, detail: 1 });
  send(el, PointerEvent, "pointerup");
  send(el, MouseEvent, "mouseup", { detail: 1 });
  // An svg part has no click().
  if (el.click) el.click();
  else send(el, MouseEvent, "click", { detail: 1 });
};

const ACTS = { hover: enter, focus, pressed: press };

/** Acts on every marked control, or clicks the one at a path. Says whether it was there. */
export function act(kind, at) {
  if (kind === "click") {
    const el = elementAt(at);
    if (el) click(el);
    return Boolean(el);
  }
  for (const el of document.querySelectorAll("[data-cc-control]")) if (!el.matches(DEAD)) ACTS[kind](el);
  return true;
}
