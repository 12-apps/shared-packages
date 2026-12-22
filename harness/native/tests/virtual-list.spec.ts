import { expect, test, type Locator } from "@playwright/test";

/** FUT-7921: `VirtualList` and `VirtualGrid` through the PUBLISHED native build (FlatList). */
const scrollToEnd = async (list: Locator) => {
  await list.scrollIntoViewIfNeeded();
  await list.evaluate((node) => {
    const scroller = [node, ...Array.from(node.querySelectorAll("*"))].find(
      (element) => element.scrollHeight > element.clientHeight + 1,
    );
    if (scroller === undefined)
      throw new Error("no scrolling element in the list");
    scroller.scrollTop = scroller.scrollHeight;
    scroller.dispatchEvent(new Event("scroll"));
  });
};

test("the list is as tall as asked, mounts a window of its rows, and follows the scroll", async ({
  page,
}) => {
  await page.goto("/");
  const list = page.getByTestId("virtual-list");
  await expect(list).toBeVisible();
  expect((await list.boundingBox())?.height).toBeCloseTo(320, 0);

  await expect(list.getByText("Linha 1", { exact: true })).toBeVisible();
  await expect(list.getByText("Linha 1000", { exact: true })).toHaveCount(0);

  await scrollToEnd(list);
  await expect(list.getByText("Linha 1000", { exact: true })).toBeInViewport();
});

test("the grid sets three tiles a row and reaches its last tile", async ({
  page,
}) => {
  await page.goto("/");
  const grid = page.getByTestId("virtual-grid");
  await expect(grid).toBeVisible();
  expect((await grid.boundingBox())?.height).toBeCloseTo(320, 0);

  const first = await grid.getByText("Item 1", { exact: true }).boundingBox();
  const third = await grid.getByText("Item 3", { exact: true }).boundingBox();
  const fourth = await grid.getByText("Item 4", { exact: true }).boundingBox();
  if (first === null || third === null || fourth === null)
    throw new Error("the first row is not drawn");
  expect(third.y).toBeCloseTo(first.y, 0);
  expect(fourth.y).toBeGreaterThan(first.y + 40);
  await expect(grid.getByText("Item 300", { exact: true })).toHaveCount(0);

  await scrollToEnd(grid);
  await expect(grid.getByText("Item 300", { exact: true })).toBeInViewport();
});
