# Game concepts

**Status:** proposals for discussion. Nothing here has been chosen or playtested.

This document collects candidate ideas so we can compare them, prototype the best one or two, and record why we chose it. All names are working titles and have not been checked for existing use.

## What we want from any concept

These are proposed ground rules, based on what made the classics work:

1. **Quick to learn.** A new player understands the goal within about 10 seconds, without a tutorial.
2. **Few controls.** One stick or four directions, plus one button at most.
3. **Short runs.** A typical run lasts two to five minutes, and restarting is instant.
4. **Greed is the danger.** The way to score more is also the way to lose.
5. **One new idea.** Each concept takes a familiar classic and changes one important rule.

## Summary

| Concept | Inspired by | The twist | Build effort | Biggest risk |
| --- | --- | --- | --- | --- |
| [Lights Out](#1-lights-out) | Pac-Man | Every dot you collect makes the maze darker | Small | Darkness feels unfair |
| [Rebound](#2-rebound) | Space Invaders, Breakout | You can't shoot, only deflect enemy fire | Small | Too much waiting |
| [Long Tail](#3-long-tail) | Frogger, Snake | Every passenger makes you longer in traffic | Small to medium | Long tails get frustrating |
| [Echo](#4-echo) | Galaga, Asteroids | Your past waves replay beside you | Medium | The screen gets unreadable |
| [Stack Climb](#5-stack-climb) | Donkey Kong, Tetris | You climb the blocks as they fall | Medium to large | Random blocks create dead ends |

Build effort is a relative estimate for a first playable version.

## The concepts

### 1. Lights Out

**Pitch:** A maze chase where the dots are the lamps. Collecting them scores points and puts out the light you need to see by.

- **Core loop:** Clear dots, dodge the hunters, and choose which parts of the maze to leave lit for later.
- **Controls:** Four directions.
- **Scoring:** Dots are worth more the darker the maze is. The player can leave through the exit at any time to bank points, or stay for the rest.
- **How a run ends:** A hunter catches you.
- **Getting harder:** Faster hunters, larger mazes, and hunters that move differently in the dark.
- **Look and sound:** Neon on black. Each hunter has its own sound, so players can listen for what they can't see.
- **Main risk:** Being caught by something unseen feels unfair. Hunters may need glowing eyes, and the game can't rely on sound alone.
- **Prototype question:** Do players plan a route through the light, or just wander?

### 2. Rebound

**Pitch:** An alien invasion, and you have no gun. Bounce the invaders' own shots back at them.

- **Core loop:** Move under a shot, angle the bounce, and hit the formation above.
- **Controls:** Left and right, plus a button for a timed "smash" return.
- **Scoring:** A shot gains value each time it is returned, so keeping one in play is worth more than a quick hit.
- **How a run ends:** Too many shots get past you, or the invaders land.
- **Getting harder:** More shots at once, shielded invaders, and shots that split or curve.
- **Look and sound:** Chunky pixels, with each return raising the pitch of the music.
- **Main risk:** The player depends on enemies firing, so quiet moments could drag.
- **Prototype question:** Is aiming the bounce satisfying with only one shot on screen?

### 3. Long Tail

**Pitch:** Drive a tram across busy roads. Every passenger adds a carriage, and every carriage has to make it across too.

- **Core loop:** Pick up passengers, thread the growing tram through traffic, and drop them at a station.
- **Controls:** Four directions. The tram never stops moving.
- **Scoring:** Passengers delivered together multiply each other, so one long trip beats several short ones.
- **How a run ends:** The front of the tram is hit. A hit further back only loses the carriages behind it.
- **Getting harder:** Faster traffic, more lanes, trains and closed roads.
- **Look and sound:** A bright toy city seen from above, with a beat that gains a layer per carriage.
- **Main risk:** With a long tram, crashes may feel unavoidable.
- **Prototype question:** Do players push for one more passenger when they know they shouldn't?

### 4. Echo

**Pitch:** A space shooter where your ship from every earlier wave returns and repeats exactly what you did.

- **Core loop:** Clear a wave, then fight the next one beside a recording of yourself. Good play now becomes help later.
- **Controls:** Move and fire.
- **Scoring:** Bonus points when an echo's shot and yours hit the same enemy close together.
- **How a run ends:** You are hit by an enemy, or by a shot from your own echo.
- **Getting harder:** The number of echoes grows along with the enemy waves.
- **Look and sound:** Bright vector lines, with older echoes fading in colour.
- **Main risk:** Many ships and shots at once may be impossible to read. A limit on active echoes is likely.
- **Prototype question:** Do players start planning for their future echoes by the third wave?

### 5. Stack Climb

**Pitch:** Blocks fall, water rises, and the only way up is the pile you are standing on.

- **Core loop:** Dodge falling blocks, push them into useful places, and climb before the water arrives.
- **Controls:** Left, right and jump. Walking into a loose block pushes it.
- **Scoring:** Height, plus a bonus for completing full rows. A completed row disappears and drops the pile, which costs height.
- **How a run ends:** You are crushed or the water reaches you.
- **Getting harder:** Faster water, awkward shapes, and icy or crumbling blocks.
- **Look and sound:** A construction site at dusk, getting stormier with height.
- **Main risk:** Random blocks can leave no way up, and the physics needs the most tuning of the five.
- **Prototype question:** Can a skilled player nearly always find a way up?

## Recommendation

Prototype **Lights Out** first. Its twist fits in one sentence, the scoring and the danger are the same action, and it needs little art to test.

Prototype **Rebound** second. It is similarly small and gives us a very different game to compare against.

## Choosing a concept

Build a rough version of each shortlisted concept with plain shapes and no final art. Have a few people who haven't seen it play, then ask:

- Did they understand it without help?
- Did they start another run without being asked?
- Did they blame themselves, not the game, when they lost?
- Can they describe the twist in their own words?

Drop any concept that fails the second question, however good it looks on paper.

## Open questions

- Which classics does the team most want to draw from?
- Where will people play: web, desktop, mobile or a physical cabinet?
- Is it for one player, or should two be able to play together?
- Are online leaderboards needed for the first release?

## Decision log

| Date | Decision | Reason |
| --- | --- | --- |
| | None yet | |

## Template for a new concept

Copy this section into "The concepts" and add a row to the summary table.

```markdown
### Working title

**Pitch:** One or two sentences.

- **Core loop:**
- **Controls:**
- **Scoring:**
- **How a run ends:**
- **Getting harder:**
- **Look and sound:**
- **Main risk:**
- **Prototype question:**
```
