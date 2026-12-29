// One story of `scripts/contrast-gate.mjs`: the states and the way they are
// reached are the comparison's; here one tree is held to what its theme declares.
import { readSeen, Visit } from "./contrast-compare-visit.mjs";
import { hold } from "./contrast-gate-judge.mjs";

export class Hold extends Visit {
  shown = new Set();
  faces = new Set();

  /** The themes that paint alike (they differ in the number they declare) are one picture. */
  async paintings() {
    if (!this.alike) {
      const twins = await this.sides[0].call("twins", this.themes);
      this.alike = [...Map.groupBy(this.themes, (_, i) => twins[i]).values()];
      this.minimums = new Map(await Promise.all(this.themes.map(async (theme) => [theme.name, await this.sides[0].call("minimum", theme)])));
    }
    return this.alike;
  }

  async themesOf(state) {
    const scenes = [];
    for (const themes of await this.paintings()) scenes.push(await this.painting(state, themes));
    if (state === "rest") this.atRest = scenes.join();
    // A click that changed nothing leaves the story as it was: the next one needs no other mount.
    this.untouched = state.startsWith("click ") && scenes.join() === this.atRest;
  }

  /** Every control of the story is one the component has already been hovered, focused and pressed on. */
  async known() {
    const faces = await this.sides[0].call("faces");
    const known = faces.length > 0 && faces.every((face) => this.faces.has(face));
    for (const face of faces) this.faces.add(face);
    if (known) this.sink.repeated();
    return known;
  }

  /** Judges a painting, unless a scene of the component has shown it at rest or in this state. Gives what tells it from another. */
  async painting(state, themes) {
    const [side] = this.sides;
    const [{ hash, boxes, painted, errors }] = await side.call("sweep", themes.slice(0, 1));
    if (!this.sound(state, [errors])) return "threw";
    if (painted === 0) {
      for (const theme of themes) this.unread(state, "painted nothing", { theme: theme.name });
      return "nothing";
    }
    for (const _ of themes) this.sink.scene(state, painted);
    const kind = state.split(" ")[0];
    const scene = `${themes[0].name}|${hash}|${boxes}`;
    if (this.shown.has(`rest|${scene}`) || this.shown.has(`${kind}|${scene}`)) return scene;
    this.shown.add(`${kind}|${scene}`);
    const { covered, photo, read } = await readSeen(side);
    this.sink.pictured();
    this.sink.covered(covered);
    this.sink.photo(photo);
    const readings = themes.flatMap((theme) => hold(read, this.minimums.get(theme.name)).map((one) => ({ ...this.scene, state, theme: theme.name, ...one })));
    for (const one of readings) this.sink.held(one);
    return scene;
  }
}
