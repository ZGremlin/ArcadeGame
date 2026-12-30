# Marble Run (proof of concept)

**To play:** double-click `index.html`. Nothing to install, and no internet needed.

## The start menu

- **New Game** starts from level 1. If there is anything to lose it asks first, then clears the stars, coins and everything built in the levels. The sandbox and the settings stay.
- **Continue Game** goes back to the last level played, with its pieces where they were left.
- **Sandbox Mode** opens the empty page with endless pieces.
- **Settings** turns the sound on or off and picks the marble's color.
- The **Menu** tab at the top left comes back here.
- The game has no name yet. Once it does, put it in `MR.NAME` at the top of `js/config.js` and it appears above the buttons.

## Running

- **DROP** is a scored run. **TEST** is practice without a score: 3 of them, refilled each time a DROP finishes.
- **STOP** ends a run early. A stopped run doesn't count.
- **Space**, or the red **FLIPPER** button that takes the tray's place during a run, swings the flipper.
- When a **revolver** catches the marble, the run waits for you. Aim with the **up and down** buttons, the arrow keys, or by pointing at the page, then press **FIRE** or **Space**.

## Levels

- **Sandbox** opens as an empty page. Place the ball where it should drop from, a cup where it should land, and as many of every other piece as you like. DROP works as soon as there is a ball. **Clear all** empties the page again. Its page is three times as wide and tall as a level's.
- **Thirty levels**, steadily harder: the pages get bigger, the cups get smaller and it takes more pieces to get there (one or two in level 1, seven to nine at the very least from level 26). **All levels** shows them twelve at a time: turn the page with **Back** and **Next**, a swipe, the mouse wheel or the arrow keys. Reaching the cup earns one star; the score targets earn two and three. Nothing is locked.
- Each level starts with just the marble and the cup. Its pieces wait in the tray at the bottom, and working out which to use is the puzzle.
- After a run, a pencil line shows where the marble went.

## Coins and the shop

- Reaching the cup in a scored run pays a coin for every 100 points (5 to 100 coins), and each new star pays 50. Misses and TEST runs pay nothing.
- **Shop** (top row, in every level) sells extra pieces of all 17 kinds, including kinds the level doesn't come with. They stay yours in that level. Each extra of the same kind costs half as much again.
- **Undo** beside a piece gives a full refund until you close the shop.
- Every level can be beaten with three stars without buying anything. Coins only come from playing.

## The view

- **+**, **−** and **Whole page** (top right) zoom, and so do the mouse wheel, the **+**, **−** and **0** keys, and a pinch. Drag an empty part of the page to move around.
- **Action camera** on: a run is followed up close. Off: the whole page stays in view. Your choice is remembered.
- After a run, the view goes far enough out to show where the marble went. A long empty fall at the end is left out.

## Building

- Drag a piece up from the tray, or click an empty square and pick one. In the sandbox the tray has four tabs: Ball and cup, Ramps, Launchers and Movers.
- Click a piece to move, rotate, flip or remove it. You can also just drag it. Dropping it on the tray removes it.
- **Yellow dots** can be dragged: they aim cannons and slingshots, and a clicked ramp or straight has one at each end.
- Click a **funnel** to pick one of its five shapes.
- The sandbox's cup comes in **small, medium and large**. Pick one from the **Ball, cup** tab, or click the cup and choose there. Its menu also changes the **Shape** (funnel, mug, goblet or bottle).
- Keys: **R** rotate, **F** flip, **Delete** remove, **Esc** cancel, **Ctrl+Z** undo, **Ctrl+Y** redo, **M** mute.
- **Clear all** (or **Start over** in a level) goes back to the beginning. Undo returns yours.

## Pieces

| Piece | What it does |
| --- | --- |
| Ramp, Curve, Ski jump | Roll the marble along, turn a fall sideways, or kick it up at the end |
| Straight | A flat track, 1 to 8 squares long. It clicks onto the ends of ramps, curves, loops and flippers, and the marble rolls across the join without a bump |
| Loop | Carries the marble right round, from either side, if it arrives fast enough: a drop of about 4 squares for the small one, 6 for the big one. Too slow and it rolls back out |
| Spring, Cannon, Slingshot, Flipper, Boxing glove | Launch the marble, twice each per run. The glove waits for the marble to land on its platform. The flipper throws the marble forward, the way it points: flip early for a high throw, late for a low one |
| Revolver | The marble drops into its open cylinder. It closes, swings up and waits: you aim it and choose when to fire. Two shots per run |
| Funnel | Catches the marble in a wide mouth and lets it out of a narrow spout: straight, bent or slanted, to the left or the right |
| Pinwheel | Throws the marble the way it turns, and adds 1 to the multiplier |
| See-saw | Tips under the marble. Marbles roll on best when the pivot is level with the end of a ramp |
| Bucket | Catches the marble, then tips over and pours it out |
| Ferris wheel | Carries the marble over the top and lets go on the other side |
| Fan | Blows a marble that falls past it. Other pieces block the breeze |

The levels bring these in a few at a time: launchers and springs first, then the movers, then long mixed runs. The funnel and the revolver are in the sandbox and the shop; no level comes with them yet.

Each level's best score, stars and tower are remembered in the browser.

## Where things are

| File | What it does |
| --- | --- |
| `js/config.js` | Every number that shapes the feel: gravity, bounce, launch speeds, points |
| `js/shop.js` | What extra pieces cost, what runs pay, and the shop's page |
| `js/levels.js` | The sandbox and the levels: start, cup, pieces and star targets |
| `js/pieces.js`, `js/machines.js` | The first five pieces, the later ones, and what each does |
| `js/physics.js` | Marble movement |
| `js/scoring.js` | Points and multiplier |
| `js/tower.js` | Saving in the browser |
| `js/builder.js` | Building rules, supply limits, undo and redo |
| `js/ink.js`, `js/draw-pieces.js`, `js/draw-machines.js`, `js/draw.js` | Drawing: `ink.js` has the pencil lines, shading and brush lettering |
| `js/camera.js` | Zooming, moving around the page and following the marble |
| `js/sound.js` | Sounds, all made in code |
| `js/menu.js` | The start menu and settings |
| `js/controls.js` | Mouse, keyboard and buttons |
| `js/main.js` | Ties it all together |
| `make-one-file.js` | Packs the game into `../play-marble-run.html`, one file that is easy to share |
| `tests/run-tests.js` | Automatic checks: `node tests/run-tests.js` |

## Status

Proof of concept done, plus round 1: three test levels, an easier flipper and the last-run line. The levels then got an opening piece each, a gentler third level, and a slim result strip that keeps the run in view. After that came the full set of twelve levels, then nine new pieces, a sandbox that starts empty and has endless pieces, and eight levels for the new pieces. The newest round added the straight, cups in four shapes and three sizes, zooming, a much bigger sandbox and the action camera. Then the levels were redone as thirty, in one steady climb, and got a shop for extra pieces. Most recently the opening pieces went: every level now starts with just the marble and the cup. The newest round gave the game its pencil look, turned the level list into pages, and added the funnel and the revolver. After that came the start menu with its settings, cup sizes in the sandbox, and the earlier lettering back in place of the pencil writing.
Next is a playtest with people who haven't seen it.
