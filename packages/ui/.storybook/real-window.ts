import { getStoryContext } from '@storybook/test-runner';
import type { TestRunnerConfig } from '@storybook/test-runner';
import type { Page } from 'playwright';

type StoryRef = Parameters<NonNullable<TestRunnerConfig['preVisit']>>[1];
type WindowSize = NonNullable<ReturnType<Page['viewportSize']>>;

/** The size each page came with. The runner plays a whole file in one page. */
const own = new WeakMap<Page, WindowSize>();

type Preview = { ready(): Promise<void> };

/**
 * Waits until the preview has read the story index. The runner calls `preVisit`
 * before its own wait for Storybook, so on the first story of a file the store
 * can still be empty, and reading the story then throws SB_PREVIEW_API_0011.
 */
async function storeReady(page: Page): Promise<void> {
  await page.waitForFunction(() => '__STORYBOOK_PREVIEW__' in globalThis);
  await page.evaluate(() =>
    (globalThis as typeof globalThis & { __STORYBOOK_PREVIEW__: Preview }).__STORYBOOK_PREVIEW__.ready(),
  );
}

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
  await storeReady(page);
  const { parameters } = await getStoryContext(page, story);
  const wanted: WindowSize = parameters?.realWindow ?? before;
  if (wanted.width !== now.width || wanted.height !== now.height) await page.setViewportSize(wanted);
}
