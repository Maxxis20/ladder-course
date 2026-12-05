# Rungs

![A lesson in Rungs: theory on the left, the ladder editor and the simulated water tank on the right](docs/screenshot.jpg)

A beginner course on ladder logic (PLC ladder diagram) that runs in the browser: short theory, live examples,
and build tasks graded by a simulated PLC. 25 lessons in 7 chapters, from the first contact and coil to timers,
counters and three small projects.

## Run

    ./serve.py --open        # http://127.0.0.1:8642/   (PORT=nnnn to change)

No install, no build step, no account. It needs Python 3 only to serve the files. Progress is stored in the
browser's localStorage.

## iPad (offline app)

The course is a web app that installs itself: open it once in Safari, then Share -> Add to Home Screen. It gets
its own icon, runs full screen and works with no network (`sw.js` keeps a copy of every file on the device;
progress stays in that app's own storage). When the iPad is online and can reach the server, it picks up new
versions by itself.

Safari only allows this from an `https://` address (or localhost), so the first load has to come from an https
host: any static file host will do, the folder is served as it is. A public copy runs at
<https://maxxis20.github.io/ladder-course/> (`tools/publish.sh` updates it).

## Layout

- `js/engine.js`: ladder model, scan-cycle simulator (contacts, coils, set/reset, edges, TON/TOF/TP, CTU,
  compare), lint and the test runner. No DOM, so it also runs under node.
- `js/render.js`: draws a rung as SVG with power flow.
- `js/editor.js`: the click-to-place editor and variable picker.
- `js/lessons.js`: all course content: text, examples, tasks, tests, reference solutions.
- `js/app.js`: page shell, progress and XP, simulator panel, grading UI.
- `sw.js`, `manifest.webmanifest`, `icons/`: offline copy and home screen install. `tools/icons.py` redraws the icons.
  A new file that the course needs must be added to the list in `sw.js`.

## Check

    npm test                 # every task's reference solution must pass its own tests

Rungs in lessons are written in a compact notation, see the comment above `rung()` in `js/engine.js`.
