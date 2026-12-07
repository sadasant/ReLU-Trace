# Changelog

All notable changes to `relu-trace` are documented in this file.

## [0.2.1] - 2026-12-07

The runtime and its API are unchanged from 0.2.0. The package adds the Integrate guide's check of a held replay against the real function, with the recorded decisions it runs on. Everything else here is the playground.

### Added
- The Integrate guide checks a replay against the real function it stands for: the passage choice from the [Librarian](https://sadas.at/), with the word `WSP` held. The run without the hold is checked against the chooser on the original question, and the run with it against the chooser on the question without `WSP`, not against the original answer. The guide names what the replay leaves out and ends on a mistaken replay that only the held run catches. Its four recorded chooser decisions ship as `docs/chooser-decisions.json`, and the package check runs the replay and the mistake against them.
- Three networks from [Neurons by Hand](https://sadasant.github.io/neurons-by-hand/) in the playground, set apart on the map under that name and drawn as pages, not loops: **colors**, **paths** and **Sokoban**. Each is a machine in [`examples/by-hand.mjs`](examples/by-hand.mjs), is drawn in the same circle, and has a tutorial and a task the page checks.
  - colors is the color lab's three neurons. Holding the lit gate removes the answer on one ball and changes it on another.
  - paths is the path lab's map, relaxed one road per tick. A refused offer is made again on the next pass.
  - Sokoban is one crate and the decoder's field of distances: walk to 0, the spot behind the crate, then push.
- A second notebook, `sokoban.html`, that the Sokoban place leads to. Its first rooms are a crate that has to turn, two crates and three. A room is planned before play in ordinary code and stored as boards, one per push; the gates walk each board's distances, push, and turn to the next board. It opens with the film from [Neural Programming](https://sadas.at/writing/neural-programming), which is fetched from sadas.at only when it is played; its poster ships with the page.
- Four more rooms in the Sokoban notebook, one new thing in each:
  - **order matters**: two crates on a wall, where the plan has to pass the near ring by so that the other crate can have it.
  - **the field by gates**: a small room that stores no field. The machine relaxes one with the gates of the path network, pass by pass, and only then walks and pushes.
  - **eight crates**, one push each, and **eight, scattered**, a plan of 26 boards played by the same two instructions.
- An eighth room in the Sokoban notebook, **a fault**: the second room with one gate wired wrong. Its run fails on the last push and leaves a crate one square short. The tutorial shows where the run ends and does not name the gate; the task is to find it and hold it, so that both crates come home.
- A room with crates that wait is drawn for one push at a time: the crate this board pushes is in ink, with an arrow where it goes, the others are in pencil, and only the walk of this push is kept. From eight crates on, only the player's square and the squares closer keep their number. The band of ticks is cut into boards, or into passes, and the one being played is inked.
- Tests for the new machines, which replay every stored push as a legal Sokoban move, and browser tests for the new places and for the walk from one notebook to the other.

### Changed
- What is written above the drawing takes the same room on every sentence, so the drawing no longer moves down when a sentence is longer, or when what stands beside it grows. On a screen 740px tall or more, a phone included, it also stays put when the tutorial hands over to the reader. A phone 620px tall or under has no room to spare for any of this.
- A map with more places than fit across names every other place above its mark.
- On a screen 1072px wide or more the map takes the page's width, and the networks from Neurons by Hand stand beside the trail under their name, not in a row of their own. The map is then 107px tall, not 203px, and stays on the screen above the page after a walk in a window 788px tall or more. It needed 884px. The Sokoban notebook's seven rooms fit across without names above their marks.
- A tick that ran eight gates or more draws its diamonds smaller, and two long runs are drawn above one another as pips.
- On a phone, a gate that adds up four terms or more writes them two abreast.
- The playground plays a tick in the order it ran: the window slides to the tick, the gates are sketched one after another, the machine's ring travels along the hop, and the written cells are inked over what they held.
- Holding a gate shows what it cost: the computed value spills out of the diamond, its dot drops to the floor of the plot, and the ticks the run lost fall off the band. Releasing it brings them back.
- The dot of the single ReLU slides along the bend, and the sketches beside the introduction and under "Three things to look at" draw themselves.
- Walking to another place turns the notebook's page about its holes, as paper: the sheet is opaque, its free edge lifts first and it bends as it goes. Walking on turns the page over and the next machine is drawn on the blank page underneath; walking back turns the earlier page, already drawn, back over.
- A redraw that is not a tick, such as picking a gate, no longer redraws the hop and the machine's ring.
- A walk asked for in the half second after arriving at a place is no longer dropped.
- The motion always plays: the playground no longer switches it off when the browser asks for reduced motion.

## [0.2.0] - 2026-12-03

The package is now headless: it runs and inspects machines and draws nothing. The inspector panel moved out of the package into an example file. The playground is redrawn on `inspect`, and the README and guides are rewritten around what it taught.

### Added
- `inspect(machine, initial, { limit, reference?, clamp? })` in `relu-trace`. It runs a separate session to its end and returns plain data: `ticks`, `status`, `stateAfter(n)`, `mismatch` (the first tick that differs from the reference) and, with a clamp, `original` and `firstDifference`. Exported types: `Inspection`, `InspectOptions`, `TickDifference`.
- [Draw your own](docs/draw.md), a guide that builds a circle of ticks and gates from `inspect` in about 45 lines of JavaScript and 7 of CSS, with a gate you can hold. Its code is cut out of the guide and tested in three browsers against the installed package.
- `docs/panel.md`, a guide to the example panel.
- The README shows the playground, and a runnable example with its output. The package check runs that example and compares what it prints.
- The Integrate guide ends with a task, and the Explore guide ends with the same hold in code.

### Removed
- **Breaking:** the `relu-trace/browser` entry point and `mountInspector`. The same panel is now [`examples/inspector-panel.mjs`](examples/inspector-panel.mjs), one file built on the public API. Copy it into your project and import `mountInspector` from it; the call, options and theme tokens are unchanged.

### Changed
- The Integrate guide's browser example draws a run with `inspect` instead of mounting the inspector.
- The README opens with what a ReLU state machine is, and organises the API under the playground's three things to look at. Serving and publishing the playground moved to the Contribute guide.
- The playground opens with what a ReLU state machine is and why it needs a debugger, then a map of six places, each named for what it teaches, and one notebook page that holds the place being looked at.
- A new first place, One ReLU, is a single gate with a dot to drag across zero.
- A machine is drawn as a circle built on `inspect`: ticks on the outer band, the tick's gates as named diamonds on the ring, memory in the middle. The controls are part of the drawing: pressing a gate picks it, and pressing it again holds it at zero. Every action says what it changed.
- Each place has a tutorial, open by default, that the reader performs: a sentence asks for one press, only that mark can be pressed, and the press moves on. Its chapters are the three things to look at. It ends with a task that the page checks with `inspect`.
- Comparisons are drawn: the original run beside the held one, the reference's value pencilled over the cell that differs, and a wall on the band where the tick budget ends.
- The page fits one screen at every step, on a phone and on a desktop.
- The playground does not mount the inspector panel. `examples/inspector-panel.mjs` is tested against the installed package instead.

## [0.1.1] - 2026-12-02

The runtime and its API are unchanged from 0.1.0. The changes are in the browser inspector's styling and in how the package is built and released.

### Added
- Inspector theme tokens `--relu-control-font`, `--relu-heading-font`, and `--relu-radius`.

### Changed
- Inspector button, select, and status fills are mixed from `--relu-ink`, `--relu-accent`, and `--relu-bg`, so a theme only sets the tokens. The default colors shift slightly.
- The playground follows the notebook design of sadas.at, draws each example's starting memory, and links the install command and guides.
- Releases publish from GitHub Actions through npm trusted publishing, with provenance and no stored npm token.
- Built with TypeScript 7.0.2.
- The Integrate guide installs from npm instead of a locally packed tarball.
- `package.json` spells out the full repository URL.

### Fixed
- `--relu-*` tokens set on the container or an ancestor now reach the inspector; before, only values set on the inspector's own host element applied.
- In a narrow inspector, the activation table keeps its headings and numbers whole and wraps only the signal name.

## [0.1.0] - 2026-12-01

First version published to npm.

- Initial release of `relu-trace` core runtime, builder, reference comparison helper, Shadow DOM browser inspector, static playground, and Node/Playwright test suites.

### Added
- Structured `ReluTraceError` class and `ErrorCode` union (`VALIDATION_ERROR`, `ARITHMETIC_OVERFLOW`, `OUT_OF_RANGE`, `INVALID_CONDITION`, `INVALID_ADDRESS`) on thrown errors, `Session.errorCode`, and invalid `Trace` records.
- Exported `Session` type and `MAX_BANK_SIZE` constant from `relu-trace`.
- Trusted Types and strict-CSP compatibility in `mountInspector` using DOM construction (`createElement`) and `adoptedStyleSheets`.
- Host-overridable CSS custom properties on `:host` (`--relu-*`) in the browser inspector.
- Inspector playback speed selector, `Run to end` control, `Clear clamp` without full reset, expandable RAM bank previews past 16 cells, and optional `onTick` / `onStatusChange` callbacks.
- Custom JSON machine loader with inline validation feedback in the playground.
- MIT `LICENSE`, `SECURITY.md`, Biome linting, JS/TS `typecheck`, Dependabot configuration, and tagged npm release workflow with provenance.

### Fixed
- Strict unknown-key rejection in `parseMachine`, `Snapshot`, `SessionOptions`, and `Clamp` so misspelled fields fail fast instead of being silently ignored.
- Normalized `-0` to `0` across all validated `Machine` integer fields (`min`, `max`, `size`, `bias`, `weight`).
- Fixed false-positive `"RAM writes unchanged at that tick."` message when clamping machines with zero writes.
- Styled `reference()` callback errors with distinct error state in the comparison banner.
- Prevented active `Run` timers from continuing after a detached inspector host is removed from the DOM.
- Treated no-op `{ before: x, value: x }` entries in `compareTick`'s `expected.changes` as unchanged registers.
