# Marble Run (proof of concept)

**To play:** double-click `index.html`. Nothing to install, and no internet needed.

## Running

- **DROP** is a scored run. **TEST** is practice without a score: 3 of them, refilled each time a DROP finishes.
- **STOP** ends a run early. A stopped run doesn't count.
- **Space** swings the flipper while the marble is running.

## Levels

- **Free build** is the open page with every piece and a starter tower.
- **Twelve levels**, slowly getting harder, each have their own start, cup and pieces. **All levels** opens the page for picking one. Reaching the cup earns one star; the score targets earn two and three. Nothing is locked.
- Each level opens with a piece or two placed, so you can DROP right away and build on from there.
- After a run, a pencil line shows where the marble went.

## Building

- Drag a piece up from the tray, or click an empty square and pick one.
- Click a piece to move, rotate, flip or remove it. You can also just drag it. Dropping it on the tray removes it.
- **Yellow dots** can be dragged: one aims the cannon, and a clicked ramp has one at each end.
- Keys: **R** rotate, **F** flip, **Delete** remove, **Esc** cancel, **Ctrl+Z** undo, **Ctrl+Y** redo, **M** mute.
- **Starter tower** (or **Start over** in a level) goes back to the beginning. Undo returns yours.

Each level's best score, stars and tower are remembered in the browser.

## Where things are

| File | What it does |
| --- | --- |
| `js/config.js` | Every number that shapes the feel: gravity, bounce, launch speeds, points |
| `js/levels.js` | Free build and the levels: start, cup, pieces and star targets |
| `js/pieces.js` | The five pieces and what each does when hit |
| `js/physics.js` | Marble movement |
| `js/scoring.js` | Points and multiplier |
| `js/tower.js` | The starter tower, and saving in the browser |
| `js/builder.js` | Building rules, supply limits, undo and redo |
| `js/ink.js`, `js/draw-pieces.js`, `js/draw.js` | Drawing |
| `js/camera.js` | Following the marble |
| `js/sound.js` | Sounds, all made in code |
| `js/controls.js` | Mouse, keyboard and buttons |
| `js/main.js` | Ties it all together |
| `tests/run-tests.js` | Automatic checks: `node tests/run-tests.js` |

## Status

Proof of concept done, plus round 1: three test levels, an easier flipper and the last-run line. The levels then got an opening piece each, a gentler third level, and a slim result strip that keeps the run in view. After that came the full set of twelve levels.
Next is a playtest with people who haven't seen it.
