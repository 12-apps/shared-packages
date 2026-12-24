import { getStoryContext } from '@storybook/test-runner';
import type { TestRunnerConfig } from '@storybook/test-runner';
import type { Page } from 'playwright';

type StoryRef = Parameters<NonNullable<TestRunnerConfig['preVisit']>>[1];
type WindowSize = NonNullable<ReturnType<Page['viewportSize']>>;

/** The size each page came with. The runner plays a whole file in one page. */
const own = new WeakMap<Page, WindowSize>();

/**
 * Gives the page the window a story asks for with `parameters.realWindow`. The
 * runner ignores `globals.viewport`: that one only sizes the frame a person
 * sees. Every other story gets the page's own size back, whether or not the
 * story before it passed.
 */
export async function applyRealWindow(page: Page, story: StoryRef): Promise<void> {
  const now = page.viewportSize();
  if (!now) return;
  const before = own.get(page) ?? now;
  own.set(page, before);
  const { parameters } = await getStoryContext(page, story);
  const wanted: WindowSize = parameters?.realWindow ?? before;
  if (wanted.width !== now.width || wanted.height !== now.height) await page.setViewportSize(wanted);
}
