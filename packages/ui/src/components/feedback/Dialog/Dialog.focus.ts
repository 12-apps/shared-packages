/**
 * WHERE INITIAL FOCUS LANDS WHEN A DIALOG OPENS (FUT-2696).
 *
 * MUI's `FocusTrap` focuses ITS OWN root when nothing inside already has
 * focus (`FocusTrap.js`: `if (!rootRef.current.contains(doc.activeElement))
 * … rootRef.current.focus()`). For `MuiDialog` that root is
 * `.MuiDialog-container` — the `role="presentation"` wrapper the Transition
 * clones its ref onto — which sits OUTSIDE the `role="dialog"` paper. A
 * screen reader user landing there hears the page behind the dialog, not the
 * dialog, and the first Tab does not start from the dialog's own controls.
 *
 * The WAI-ARIA APG dialog pattern wants focus INSIDE the dialog on open: the
 * first tabbable descendant of the element carrying `role="dialog"`, or that
 * element itself (given `tabIndex={-1}`, since it is not otherwise reachable
 * by Tab) when it holds nothing focusable.
 *
 * `focusDialogOnEntered` is wired to `TransitionProps.onEntered` /
 * `SlideProps.onEntered` on both renderers rather than to a mount effect,
 * because it needs to run AFTER `FocusTrap`'s own mount effect has already
 * had its turn — `onEntered` fires once the enter transition has finished,
 * well after every mount effect has settled, so there is nothing left to
 * race. A caller's own `autoFocus` on a field inside the dialog already wins
 * against `FocusTrap` for the same reason `FocusTrap` documents: React's
 * `autoFocus` runs synchronously during commit, before `FocusTrap`'s effect
 * even checks whether focus is already inside its root — so by the time this
 * runs, that field is already `contains()`-ed by the dialog and this backs
 * off rather than moving focus away from it.
 */

/**
 * The candidate list `FocusTrap`'s own `defaultGetTabbable` uses
 * (`@mui/material/Unstable_TrapFocus/FocusTrap.js`), so "first tabbable
 * descendant" means the same thing here as it does to the trap that then
 * keeps Tab cycling inside it. Like the trap, a match whose resolved
 * `tabIndex` is -1 is skipped: `<button tabIndex={-1}>` is focusable but out
 * of the Tab order, so it is not the first Tab stop.
 */
const FOCUSABLE_SELECTOR = [
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
].join(',');

/**
 * Marks a panel's own Fechar or Voltar. As the first control it gets no first
 * focus (FUT-8199): a stray Space, Enter or scanner's Enter would dismiss.
 */
export const PANEL_DISMISS_ATTRIBUTE = 'data-panel-dismiss';

/**
 * Move focus into `target`: its first drawn, enabled, tabbable descendant, or `target`
 * itself — given `tabIndex={-1}` if it does not already carry one, exactly as
 * `FocusTrap` gives its own root — when nothing inside is focusable.
 *
 * Backs off when focus already sits on a DESCENDANT of `target` other than
 * `target` itself: that is a caller's `autoFocus` (or an explicit `.focus()`
 * of their own) that arrived before this ran, and it keeps winning. Focus
 * already sitting ON `target` (as `FocusTrap` leaves it on the drawer's
 * paper, which is its own trap root) is not a caller's choice, so it does
 * not block a first-tabbable descendant from taking over.
 *
 * `options` goes to `focus()`: `preventScroll` keeps a long dialog at its start.
 */
export function focusFirstTabbable(target: HTMLElement, options?: FocusOptions): void {
  const active = target.ownerDocument.activeElement;
  if (active !== target && target.contains(active)) return;

  const tabbable = firstTabbable(target);
  if (tabbable) {
    tabbable.focus(options);
    return;
  }
  focusItself(target, options);
}

const tabbables = (target: HTMLElement): HTMLElement[] =>
  Array.from(target.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    // `:disabled` also reaches what a disabled `<fieldset>` holds.
    (element) => element.tabIndex >= 0 && !element.matches(':disabled'),
  );

/** For an engine with no `checkVisibility`: not `visibility: hidden`, no `display: none` up the tree. */
const drawnByStyle = (element: Element): boolean => {
  if (getComputedStyle(element).visibility === 'hidden') return false;
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false;
  }
  return true;
};

/** Not `display: none`, not `visibility: hidden`, not folded away. */
const isDrawn = (element: Element): boolean =>
  element.checkVisibility?.({ visibilityProperty: true, checkVisibilityCSS: true }) ?? drawnByStyle(element);

const firstTabbable = (target: HTMLElement): HTMLElement | undefined => tabbables(target).find(isDrawn);

/** Puts focus on an element that is no tab stop of its own. */
function focusItself(target: HTMLElement, options?: FocusOptions): void {
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus(options);
}

/** The box of `root` that clips the middle of `element` out of view, if one does. */
function hidingBox(element: HTMLElement, root: HTMLElement): HTMLElement | null {
  const box = element.getBoundingClientRect();
  const middle = box.top + box.height / 2;
  for (let parent = element.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY === 'visible') continue;
    const frame = parent.getBoundingClientRect();
    if (middle < frame.top || middle > frame.bottom) return parent;
  }
  return null;
}

const dialogOf = (node: HTMLElement): HTMLElement =>
  node.getAttribute('role') === 'dialog' ? node : (node.querySelector<HTMLElement>('[role="dialog"]') ?? node);

/**
 * `node` is what the transition hands back: `.MuiDialog-container` for
 * `ModalDialog` (the paper is a descendant, carrying `role="dialog"`), or the
 * drawer's own paper directly for `DrawerDialog` (`Slide` wraps the paper with
 * no intermediate container, and the paper carries no `role` at all — see
 * `Dialog.md`). Either way, focus the `[role="dialog"]` descendant if there is
 * one, else `node` itself.
 */
export function focusDialogOnEntered(node: HTMLElement): void {
  focusFirstTabbable(dialogOf(node));
}

/**
 * A StackedModal's first focus, leaving its scroll where it is and deciding
 * before anything is focused. The dialog itself takes it while the panel is
 * `loading`, and when the first control is the panel's own Fechar or Voltar. A
 * control out of view cannot be seen being pressed, so it gets no focus (and no
 * blur) and the box that hides it takes it (no tab stop, no ring): the arrows
 * scroll it and Tab goes on to the control. With no focus `trapped`, or a
 * control that cannot take focus yet (still `visibility: hidden` when the slide
 * ends), the dialog itself does. Focus the caller already placed inside stays.
 */
export function focusDialogInPlace(node: HTMLElement, { trapped, loading }: PanelState): void {
  const dialog = dialogOf(node);
  const active = dialog.ownerDocument.activeElement;
  if (active !== dialog && dialog.contains(active)) return;

  const target = loading ? dialog : focusFirstInPlace(dialog, trapped);
  if (!target) return;
  // No ring around the box that scrolls the panel. The panel's own styles say
  // it has none, and by night their outline is its edge, so it is left alone.
  if (target !== dialog) target.style.outline = 'none';
  focusItself(target, { preventScroll: true });
}

interface PanelState {
  trapped: boolean;
  loading: boolean;
}

/** What takes the focus when no control did: the box that hides it, where it may, else the dialog. */
const standIn = (dialog: HTMLElement, box: HTMLElement | null, trapped: boolean): HTMLElement =>
  box && trapped && isDrawn(box) ? box : dialog;

/** Focuses the first control where it may; else what is to take the focus in its place. */
function focusFirstInPlace(dialog: HTMLElement, trapped: boolean): HTMLElement | undefined {
  const controls = tabbables(dialog);
  const control = controls.find(isDrawn);
  if (control?.hasAttribute(PANEL_DISMISS_ATTRIBUTE)) return dialog;

  // With nothing drawn yet, a control that has its place still tells which box scrolls to it.
  const placed = control ?? controls.find((element) => element.getClientRects().length > 0);
  const box = placed ? hidingBox(placed, dialog) : null;
  if (control && !box) {
    control.focus({ preventScroll: true });
    if (dialog.ownerDocument.activeElement === control) return undefined;
  }
  return standIn(dialog, box, trapped);
}
