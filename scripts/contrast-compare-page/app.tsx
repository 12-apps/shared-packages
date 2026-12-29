// The page both trees run in: it mounts one story, changes its theme in place
// and puts its controls in a state. scripts/contrast-compare.mjs drives it.
import { clearQueue, quiet, reseed, tick } from "./clock.js";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { composeStories } from "@storybook/react-vite";

import { resolveContrast } from "@tree/tokens/contrast.core";
import { createUiTheme } from "@tree/tokens/theme";
import { digest, extent, hide, items, looks, prepare, rows } from "./reader.js";
import { act, controls, faces, mark } from "./states.js";

const live = { root: null, host: null, Story: null, theme: null, errors: [] };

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
// The browser's own bubble on an empty required field: it fades in its own time, over the story, in no colour of the library.
document.addEventListener("invalid", (event) => event.preventDefault(), true);
// A story that sends the browser elsewhere would take the reader with it.
window.navigation?.addEventListener("navigate", (event) => {
  if (event.cancelable && !event.destination.sameDocument && event.navigationType !== "reload") event.preventDefault();
});

const declaredBy = ({ text }) => (text ? { text } : undefined);

/** The theme a host states, with the contrast it declares in it. */
function themeOf({ mode, primary, secondary, background, text }) {
  const palette = { ...(primary && { primary }), ...(secondary && { secondary }), ...(background && { background }) };
  return createUiTheme({ mode, palette, ...(text && { contrast: declaredBy({ text }) }) });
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

  window.contrastPage = {
    names: async (file) => Object.keys(composeStories(await files[file]())),
    async mount(file, name, theme) {
      unmount();
      live.errors = [];
      reseed();
      const Story = composeStories(await files[file]())[name];
      Object.assign(live, { Story, host: document.createElement("div") });
      live.theme = themeOf(theme);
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
      live.theme = themeOf(theme);
      draw();
      await settle(400);
      return live.errors.slice();
    },
    async sweep(themes) {
      const reads = [];
      const seen = new Map();
      for (const theme of themes) {
        // A theme with nothing another one has not (its declared number is dropped) paints the same.
        const made = JSON.stringify(themeOf(theme));
        if (!seen.has(made)) seen.set(made, { errors: await window.contrastPage.theme(theme), ...digest() });
        reads.push(seen.get(made));
      }
      return reads;
    },
    /** For each theme, the first of the list that paints as it does. */
    twins: (themes) => themes.map((theme) => themes.findIndex((one) => JSON.stringify(themeOf(one)) === JSON.stringify(themeOf(theme)))),
    palette: (theme) => JSON.parse(JSON.stringify(themeOf(theme).palette)),
    /** The numbers the theme declares, resolved by the library. A theme that drops what its host declared is held to it all the same. */
    minimum: (theme) => resolveContrast(themeOf(theme).contrast ?? declaredBy(theme)),
    rows,
    items,
    extent,
    hide,
    mark,
    controls: () => controls(looks),
    faces: () => faces(looks),
    act: async (kind, at) => {
      const done = act(kind, at);
      await (kind === "click" ? arrive(2000) : settle(600));
      return { done, errors: live.errors.slice() };
    },
  };
}
