// One story file read on both sides: what a browser of
// `scripts/contrast-compare.mjs` does with each file it is handed.
import { Visit } from "./contrast-compare-visit.mjs";

export const nothingRead = () => ({ stories: 0, scenes: 0, painted: 0, pictured: 0, late: 0, sameControl: 0 });

export const storyOf = (file, name) => `${file.replace(/\.stories\.tsx$/, "")} › ${name}`;

const firstLine = (error) => String(error?.message ?? error).split("\n")[0];

/** The palette of every theme on both sides. */
const palettesOf = (sides, themes) =>
  Promise.all(
    themes.map(async (theme) => {
      const [a, b] = await Promise.all(sides.map((side) => side.call("palette", theme)));
      return { theme: theme.name, a, b };
    }),
  );

function sinkOf(job, count, send) {
  const label = (list) => ({ scene, ...finding }) => send("finding", { list, platform: job.platform, story: storyOf(job.file, scene), ...finding });
  return {
    scene: (_, painted) => {
      count.scenes += 1;
      count.painted += painted;
    },
    pictured: () => void (count.pictured += 1),
    late: () => void (count.late += 1),
    sameControl: () => void (count.sameControl += 1),
    unread: label("unread"),
    painted: label("painted"),
    contrast: label("contrast"),
  };
}

/** The names both sides have; one only a side has, or a file with none, is a finding. */
async function namesOf(sides, file, sink) {
  const [a, b] = await Promise.all(sides.map((side) => side.call("names", file)));
  if (a.length + b.length === 0) sink.unread({ scene: "*", state: "all", why: "the file has no story" });
  for (const [names, others, side] of [[a, b, "A"], [b, a, "B"]]) {
    names.filter((name) => !others.includes(name)).forEach((scene) => sink.unread({ scene, state: "rest", why: `the story is on ${side} only` }));
  }
  return a.filter((name) => b.includes(name));
}

/** Reads a file and says what it counted. `open` gives the two sides, and `close`. */
export async function readFile(job, { open, options, send }) {
  const count = nothingRead();
  const sink = sinkOf(job, count, send);
  let close = () => undefined;
  try {
    const opened = await open(job.platform);
    close = opened.close;
    const { sides } = opened;
    if (job.palettes) send("palettes", await palettesOf(sides, options.themes));
    const visit = new Visit({ sides, themes: options.themes, states: options.states, sink });
    for (const name of await namesOf(sides, job.file, sink)) {
      try {
        if (await visit.run(job.file, name)) count.stories += 1;
      } catch (error) {
        sink.unread({ scene: name, state: "all", why: `the reader stopped: ${firstLine(error)}`, fault: true });
      }
    }
  } catch (error) {
    sink.unread({ scene: "*", state: "all", why: `the file did not open: ${firstLine(error)}`, fault: true });
  } finally {
    await close();
  }
  return count;
}
