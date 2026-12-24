import { createTheme, ThemeProvider } from "@mui/material/styles/index.js";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { expect, within } from "storybook/test";

import { Box } from "../../../mui/Box";
import { PT_BR_DATA_VIEWS_COPY } from "../../../pt-BR";
import { BaseCard } from "./base-card";
import { DataViewsCopyProvider } from "./data-views-copy-context";
import { cardGridTracks } from "./data-views-grid-helpers";
import { CARD_ASPECT_RATIOS, type CardAspectRatio } from "./data-views-types";

/**
 * A TILE AND ITS CONTENT, MEASURED IN A BROWSER (FUT-2436).
 *
 * jsdom lays nothing out, so the unit tests can only read the rules. These
 * stories measure what Chromium makes of them:
 *
 *   - a tile whose content fits is exactly its ratio, at every ratio and zoom;
 *   - a caption with more lines than the ratio has room for grows the tile, and
 *     the fallback beside it keeps its whole size;
 *   - a body with more in it than the ratio has room for grows the tile too, and
 *     one that fits leaves it at its ratio;
 *   - a tile placed straight in a flex row or a `1fr` grid keeps its parent's
 *     width, however long its title;
 *   - a picture never grows the tile, whatever its natural size;
 *   - a word wider than the tile breaks inside it;
 *   - on one column, a long title is cut by its ellipsis and the column stays
 *     inside its container.
 */

const RATIOS = Object.keys(CARD_ASPECT_RATIOS) as CardAspectRatio[];
const WIDTH = 200;
const AVATAR = 56;
const MANY_ROLES = Array.from({ length: 9 }, (_, index) => `Conferente de estoque ${index + 1}`).join(", ");
const LONG_WORD = "Supervisor".repeat(8);
/**
 * A picture with a height of its own, taller than any tile here. Not an `<img>`:
 * the browser already ignores the height of one sized in percent.
 */
const tallPicture = <Box sx={{ width: "100%", height: 900, bgcolor: "primary.main" }} />;

const theme = createTheme();
/** Every width this browser has is under `sm`, so the grid is one column. */
const oneColumn = createTheme({ breakpoints: { values: { xs: 0, sm: 9000, md: 9001, lg: 9002, xl: 9003 } } });

function Frame({ children, of = theme }: { children: ReactNode; of?: typeof theme }) {
  return (
    <ThemeProvider theme={of}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </ThemeProvider>
  );
}

const avatar = <Box data-testid="avatar" sx={{ width: AVATAR, height: AVATAR, bgcolor: "primary.main" }} />;

/** An element's laid-out box, in its own (unzoomed) pixels. */
function box(root: HTMLElement, testId: string): { width: number; height: number; lost: number } {
  const element = within(root).getByTestId(testId);
  return {
    width: element.offsetWidth,
    height: element.offsetHeight,
    lost: element.scrollHeight - element.clientHeight,
  };
}

/** The text laid out wider than its box: cut, or running past it. */
const wider = (element: HTMLElement): boolean => {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width > element.getBoundingClientRect().width + 0.5;
};

const meta: Meta = {
  title: "Cards/BaseCard/Tests",
  parameters: { layout: "padded" },
  tags: ["test", "component:DataViews"],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const FittingContentKeepsTheRatio: Story = {
  name: "Test: a tile whose content fits is exactly its ratio",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start" }}>
        {RATIOS.flatMap((ratio) =>
          [1, 1.6].map((scale) => (
            <Box key={`${ratio}-${scale}`} sx={{ width: WIDTH * scale }}>
              <BaseCard aspectRatio={ratio} scale={scale} title={ratio} testId={`fit-${ratio}-${scale}`} />
            </Box>
          )),
        )}
        {RATIOS.map((ratio) => (
          <Box key={ratio} sx={{ width: WIDTH }}>
            <BaseCard
              aspectRatio={ratio}
              title={ratio}
              image={tallPicture}
              testId={`picture-${ratio}`}
            />
          </Box>
        ))}
      </Box>
    </Frame>
  ),
  play: async ({ canvasElement, step }) => {
    for (const ratio of RATIOS) {
      const height = WIDTH / CARD_ASPECT_RATIOS[ratio];
      await step(`${ratio}: text only, at both zooms, and with a tall picture`, async () => {
        for (const id of [`fit-${ratio}-1`, `fit-${ratio}-1.6`, `picture-${ratio}`]) {
          await expect(Math.abs(box(canvasElement, id).height - height)).toBeLessThanOrEqual(1);
        }
      });
    }
  },
};

export const LongCaptionGrowsTheTile: Story = {
  name: "Test: a caption that does not fit grows the tile and leaves the avatar whole",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame>
      <Box sx={{ width: WIDTH }}>
        <BaseCard aspectRatio="1:1" title="Bruno" subtitle={MANY_ROLES} imageFallback={avatar} testId="many" />
      </Box>
    </Frame>
  ),
  play: async ({ canvasElement, step }) => {
    const tile = box(canvasElement, "many");
    await step("The tile is taller than its ratio, and none of its content is cut", async () => {
      await expect(tile.height).toBeGreaterThan(WIDTH);
      await expect(tile.lost).toBe(0);
    });
    await step("The avatar is drawn whole, inside its slot", async () => {
      const drawn = within(canvasElement).getByTestId("avatar");
      await expect(drawn.offsetHeight).toBe(AVATAR);
      const slot = drawn.parentElement?.getBoundingClientRect();
      await expect(slot?.height).toBeGreaterThanOrEqual(AVATAR);
    });
  },
};

/** A body block of a known height. */
const block = (height: number) => <Box sx={{ width: 40, height, flex: "none", bgcolor: "primary.main" }} />;

export const TallBodyGrowsTheTile: Story = {
  name: "Test: a body that does not fit grows the tile, and one that fits does not",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start" }}>
        {RATIOS.flatMap((ratio) => [
          <Box key={`${ratio}-tall`} sx={{ width: WIDTH }}>
            <BaseCard aspectRatio={ratio} testId={`tall-${ratio}`}>{block(400)}</BaseCard>
          </Box>,
          <Box key={`${ratio}-short`} sx={{ width: WIDTH }}>
            <BaseCard aspectRatio={ratio} testId={`short-${ratio}`}>{block(20)}</BaseCard>
          </Box>,
        ])}
      </Box>
    </Frame>
  ),
  play: async ({ canvasElement, step }) => {
    for (const ratio of RATIOS) {
      await step(`${ratio}: the tall body is whole, the short one keeps the ratio`, async () => {
        const slot = within(canvasElement).getByTestId(`tall-${ratio}`).firstElementChild as HTMLElement;
        await expect(slot.offsetHeight).toBeGreaterThanOrEqual(400);
        await expect(box(canvasElement, `tall-${ratio}`).lost).toBe(0);
        const short = box(canvasElement, `short-${ratio}`).height;
        await expect(Math.abs(short - WIDTH / CARD_ASPECT_RATIOS[ratio])).toBeLessThanOrEqual(1);
      });
    }
  },
};

export const LongTitleKeepsTheParentsWidth: Story = {
  name: "Test: a tile straight in a flex row or a 1fr grid keeps its parent's width",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame>
      {(["flex", "grid"] as const).map((display) => (
        <Box key={display} sx={{ width: WIDTH, display, gridTemplateColumns: "1fr", mb: 2 }}>
          <BaseCard aspectRatio="1:1" title={"Maria Aparecida ".repeat(6)} imageFallback={avatar} testId={display} />
        </Box>
      ))}
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    await expect(box(canvasElement, "flex").width).toBe(WIDTH);
    await expect(box(canvasElement, "grid").width).toBe(WIDTH);
  },
};

export const LongWordBreaksInsideTheTile: Story = {
  name: "Test: a word wider than the tile breaks inside it",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame>
      <Box sx={{ width: WIDTH }}>
        <BaseCard aspectRatio="1:1" title="Bruno" subtitle={LONG_WORD} imageFallback={avatar} testId="word" />
      </Box>
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const caption = within(canvasElement).getByText(LONG_WORD);
    await expect(wider(caption)).toBe(false);
  },
};

export const LongTitleKeepsTheOneColumn: Story = {
  name: "Test: on one column a long title is cut and the column keeps its width",
  // native-skip: wraps MUI's ThemeProvider and measures the tile's DOM box (its CSS aspect-ratio and grid track); the native tile's size is tested in base-card.native.test.tsx.
  tags: ["native-skip"],
  render: () => (
    <Frame of={oneColumn}>
      <Box data-testid="column" sx={{ width: 358 }}>
        <Box sx={{ display: "grid", ...cardGridTracks(WIDTH) }}>
          <BaseCard aspectRatio="1:1" title={"Maria Aparecida ".repeat(6)} imageFallback={avatar} testId="title" />
        </Box>
      </Box>
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    await expect(box(canvasElement, "title").width).toBe(358);
    const title = within(canvasElement).getByText(/Maria Aparecida/);
    await expect(wider(title)).toBe(true);
  },
};
