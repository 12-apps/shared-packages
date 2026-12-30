// @vitest-environment jsdom
/**
 * The "there is a newer version" button of an app.
 *
 * In the browser it loads the page again past every cache. An app has no page
 * and that call does nothing there, so the button did nothing: the app's build
 * gives the button the boundary's own `reload`.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CLUB_MESSAGES } from '../../__tests__/host-copy';
import { createShellRouteErrorBoundary } from '../route-error-boundary.native';

/** The config the shell hands the shared boundary, in a container each case empties. */
const handed = vi.hoisted(() => ({
  fallback: undefined as ((props: { error: Error; reload: () => void }) => unknown) | undefined,
}));

vi.mock('@12-apps/observability-frontend/react', () => ({
  createRouteErrorBoundary: (config: { fallback: typeof handed.fallback }) => {
    handed.fallback = config.fallback;
    return () => null;
  },
}));

const UPDATE = { title: 'Nova versão', body: 'O clube mudou.', retry: 'Abrir a nova versão' };

function press(error: Error, label: string): number {
  const reload = vi.fn();
  createShellRouteErrorBoundary({
    onCrash: () => {},
    messages: { ...CLUB_MESSAGES, routeUpdate: UPDATE },
  });
  render(handed.fallback?.({ error, reload }) as ReactElement);
  expect(screen.getByTestId('route-error')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: label }));
  return reload.mock.calls.length;
}

describe('createShellRouteErrorBoundary on React Native', () => {
  it("the new-version button is the boundary's reload", () => {
    expect(press(new TypeError('Importing a module script failed.'), UPDATE.retry)).toBe(1);
  });

  it("so is an ordinary crash's button", () => {
    expect(press(new Error('a page exploded'), CLUB_MESSAGES.routeErrorRetry)).toBe(1);
  });
});
