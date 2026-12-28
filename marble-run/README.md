# Marble Run (proof of concept)

**To play:** double-click `index.html`. Nothing to install, and no internet needed.

- **DROP** releases the marble. **STOP** ends the run early without a score.
- **Space** swings the flipper while the marble is running.
- Drag the **yellow dot** to change the cannon's angle and power. The dots show where the shot will go.
- **Starter tower** puts everything back how it was.

## Where things are

| File | What it does |
| --- | --- |
| `js/config.js` | Every number that shapes the feel: gravity, bounce, launch speeds, points |
| `js/pieces.js` | The five pieces and what each does when hit |
| `js/physics.js` | Marble movement |
| `js/scoring.js` | Points and multiplier |
| `js/tower.js` | The starter tower, and saving in the browser |
| `js/ink.js`, `js/draw-pieces.js`, `js/draw.js` | Drawing |
| `js/controls.js` | Mouse, keyboard and buttons |
| `js/main.js` | Ties it all together |
| `tests/run-tests.js` | Automatic checks: `node tests/run-tests.js` |

## Status

Stage 1 is done: movement, all five pieces, starter tower, DROP and scoring.
Stage 2 is not started: building, practice tests, undo, camera, art polish and sound.
