import { vi } from 'vitest';

/** Where a field stands in the window. A row is 60 tall and starts every 100, so a `row` of 1.5 is between two. */
export interface FieldPlace {
  row?: number;
  left?: number;
  /** Takes no room, as a view with nothing shown in it. */
  hidden?: boolean;
}

const FIELD = '[data-testid^="total-form-field-"]';

/**
 * Stands the fields of a form in the window, which jsdom does not: one a row in
 * the order they are in the document, unless `places` names another place.
 */
export function layFieldsOut(places: Record<string, FieldPlace> = {}): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function measure(this: HTMLElement) {
    const field = this.querySelector(FIELD);
    if (field === null) return new DOMRect();
    const name = (field.getAttribute('data-testid') ?? '').replace('total-form-field-', '');
    const { row = [...document.querySelectorAll(FIELD)].indexOf(field), left = 0, hidden = false } = places[name] ?? {};
    return hidden ? new DOMRect() : new DOMRect(left, row * 100, 160, 60);
  });
}
