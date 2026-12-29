// The page both trees run in: it mounts one story, changes its theme in place
// and puts its controls in a state. scripts/contrast-compare.mjs drives it.
import { clearQueue, quiet, reseed, tick } from "./clock.js";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { composeStories } from "@storybook/react-vite";

// The default numbers have one home, and it is this checkout's: a tree from before them has none.
import { resolveContrast } from "../../packages/ui/src/tokens/contrast.core";
import { createUiTheme } from "@tree/tokens/theme";
import { digest, extent, hide, items, looks, prepare, rows } from "./reader.js";
import { act, controls, mark } from "./states.js";

const live = { root: null, host: null, Story: null, asked: null, theme: null, errors: [] };

class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    live.errors.push(String(error?.message ?? error));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// A browser notice about a resize seen twice in one frame: no story is hurt by it.
const HARMLESS = /ResizeObserver loop/;
const note = (error) => {
  const text = String(error?.message ?? error);
  if (!HARMLESS.test(text)) live.errors.push(text);
};
window.addEventListener("error", (event) => note(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => note(event.reason));
document.addEventListener("click", (event) => event.target.closest?.("a[href]") && event.preventDefault());
// On the way down: the browser stops the submit of a form inside a form before it comes back up.
document.addEventListener("submit", (event) => event.preventDefault(), true);

function themeOf({ mode, primary, secondary, text }) {
  const palette = { ...(primary && { primary }), ...(secondary && { secondary }) };
  return createUiTheme({ mode, palette, ...(text && { contrast: { text } }) });
}

/** First what the browser answers in its own time: an animation can start from there. */
async function arrive(ms) {
  await quiet(prepare);
  await settle(ms);
}

async function settle(ms) {
  await tick(ms);
  await quiet(prepare);
}

export function boot(Frame, files) {
  const draw = () => {
    const { Story } = live;
    flushSync(() =>
      live.root.render(
        <Frame theme={live.theme}>
          <Boundary>
            <Story />
          </Boundary>
        </Frame>,
      ),
    );
  };

  function unmount() {
    try {
      live.root?.unmount();
    } catch (error) {
      note(error);
    }
    live.host?.remove();
    // What a story left behind (a portal's shell, a scroll lock) is not the next one's.
    for (const child of [...document.body.children]) if (child.tagName !== "SCRIPT") child.remove();
    document.body.removeAttribute("style");
    document.documentElement.scrollTop = 0;
    clearQueue();
    window.localStorage.clear();
    window.sessionStorage.clear();
  }

  window.contrastPage = {
    names: async (file) => Object.keys(composeStories(await files[file]())),
    async mount(file, name, theme) {
      unmount();
      live.errors = [];
      reseed();
      const Story = composeStories(await files[file]())[name];
      Object.assign(live, { Story, asked: theme, theme: themeOf(theme), host: document.createElement("div") });
      document.body.append(live.host);
      live.root = createRoot(live.host);
      try {
        await Story.load();
        draw();
        await arrive(3000);
      } catch (error) {
        note(error);
      }
      return live.errors.slice();
    },
    async theme(theme) {
      Object.assign(live, { asked: theme, theme: themeOf(theme) });
      draw();
      await settle(400);
      return live.errors.slice();
    },
    async sweep(themes) {
      const reads = [];
      for (const theme of themes) {
        const errors = await window.contrastPage.theme(theme);
        reads.push({ ...digest(), errors });
      }
      return reads;
    },
    palette: (theme) => JSON.parse(JSON.stringify(themeOf(theme).palette)),
    /** The numbers the theme declares, or the defaults beside the text number asked for. */
    minimum: () => resolveContrast(live.theme.contrast ?? { text: live.asked.text }),
    rows,
    items,
    extent,
    hide,
    mark,
    controls: () => controls(looks),
    act: async (kind, at) => {
      const done = act(kind, at);
      await (kind === "click" ? arrive(2000) : settle(600));
      return { done, errors: live.errors.slice() };
    },
  };
}
