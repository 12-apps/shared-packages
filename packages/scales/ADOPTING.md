# Adopt the scale reader

The package reports what the instrument measured. The host owns physical access, device selection, pricing, plate policy, and what to do with a settled reading.

- Create a registry with `createScaleRegistry([createUranoPopLight(copy.uranoModelName)])`. The host supplies the profile’s display label in its copy pack.
- For Electron or Node, use `createNodeSerialTransport` from `@12-apps/scales/node`. The host supplies a `serialport` handle with `autoOpen: false`. Rediscover the port path in `createPort` to tolerate a changed path after a reconnect.
- For Web Serial, give `createWebSerialTransport` from `@12-apps/scales/web` a port granted by the browser. The host is responsible for requesting permission with a user gesture.
- For React Native Android, bind an Android USB serial module to `AndroidSerialBridge` and give it to `createAndroidSerialTransport` from `@12-apps/scales/android`. Open, write, close, and data and disconnect events belong to that module. The reader and parser stay in TypeScript.
- Create a reader with `createScale({ transport, registry, profile: "urano-pop-light" })`, subscribe before calling `start()`, and await `stop()` before assigning that transport to another reader. Use `profile: "auto"` to probe supported models. A USB ID is a hint about an adapter. Detection also requires a valid response.

A `reading` reports integer net and tare grams, the instrument's stability indication or an inferred one, and the complete frame. A `settled` event normally requires two consecutive equal positive readings. The reader emits no second settled event until it sees zero or a negative net weight, even across a disconnect. An Urano silence can indicate motion or an invalid weight. The reader reports silence separately from a transport disconnect and never treats a missing sample as zero.

### A scale that holds a tare

When the operator tares the scale with an empty container on it and the scale keeps that tare, the empty platform reads a negative net weight, never zero. A profile that reports the negative reading clears the reader as zero does. The Urano sends no frame at all for a negative weight, as it does while the weight moves, so for it pass `clearAfterSilenceMs`: a gap between readings at least that long also counts as an empty platform.

- Choose the value above the longest motion silence of the model. The Urano resumes 1 to 2 seconds after a hand leaves the plate, so 3000 ms leaves a margin.
- A hand resting on the container for longer than the value is also a silence. After a clear by silence, a reading with exactly the same net and tare as the last settled one is not a new container: it does not settle until a different weight, a zero, or a negative weight is seen. So a second container of exactly the same net and tare as the first settles only when one of those is seen between them.
- The option is off by default. Without it, a silence never clears the reader.


A model profile owns its serial settings, poll or stream policy, and its stream parser. Capture frames from the physical model, then verify that its parser accepts split and consecutive valid frames and recovers from malformed data. Scale-side price fields in the Urano frame are unused by the reader.


### Toledo Prt3 and Filizola BP in demand mode

`createEnqWeightParser()` decodes the common response to `ENQ_WEIGHT_REQUEST` in the Toledo Prix 3 Fit Prt3 and Filizola BP formats. It distinguishes stable displayed grams, movement, a negative reading, and overload. The frame carries neither the tare measurement nor an indicator of whether tare is active. The Toledo display reports net weight with tare active and gross weight otherwise. Verify the serial settings, displayed weight, and tare state on the exact unit before adopting the decoder in a host that prices by net weight.

- [Toledo Prix 3 Fit manual, sections 5.3.3 and 6](https://www.toledobrasil.com/wp-content/uploads/2024/08/MU-3-Fit-10-25-Rev.16.pdf)
- [Micheletti Leggera manual, protocol P1 and its leading-character encoding](https://www.balancasmicheletti.com.br/wp-content/uploads/2016/07/Manual-Leggera-rev.1.pdf#page=16)

### Filizola MF/Pluris-compatible extended weight

`createFilizolaNetTareParser()` decodes the documented response to `FILIZOLA_NET_TARE_REQUEST`. Stable frames carry separate net and tare values in integer grams. A frame without a tare field yields no reading. Confirm the extended mode and capture real frames from the pilot unit before registering a profile.

- [Elgin SA-110 manual, Appendix I, section 1.5](https://d2u2qhufg0q9tn.cloudfront.net/assets/arquivos/imgCard_1353f19c-d5e4-4396-8a45-1a69e42ced58_Manual%20usu%C3%A1rio%20balan%C3%A7a.pdf#page=9)
