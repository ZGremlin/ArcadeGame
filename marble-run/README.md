# Marble Run (proof of concept)

**To play:** double-click `index.html`. Nothing to install, and no internet needed.

## Running

- **DROP** is a scored run. **TEST** is practice without a score: 3 of them, refilled each time a DROP finishes.
- **STOP** ends a run early. A stopped run doesn't count.
- **Space** swings the flipper while the marble is running.

## Building

- Drag a piece up from the tray, or click an empty square and pick one.
- Click a piece to move, rotate, flip or remove it. You can also just drag it. Dropping it on the tray removes it.
- **Yellow dots** can be dragged: one aims the cannon, and a clicked ramp has one at each end.
- Keys: **R** rotate, **F** flip, **Delete** remove, **Esc** cancel, **Ctrl+Z** undo, **Ctrl+Y** redo, **M** mute.
- **Starter tower** puts the first tower back. Undo returns yours.

The best score, tower, tests left and mute setting are remembered in the browser.

## Where things are

| File | What it does |
| --- | --- |
| `js/config.js` | Every number that shapes the feel: gravity, bounce, launch speeds, points |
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

Both stages of the proof of concept are done.
