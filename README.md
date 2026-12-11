# Immune Defense

An educational tower-defense game about the immune system, played in the browser.

Germs drift in from the right of a blood vessel and head for an organ on the left. You send white blood cells to stop them. There are no lanes: cells and germs float freely, and every cell behaves the way its real counterpart does.

This build has the full engine, every menu and **World 1: Bacterial Infections** (6 levels), balanced by simulation. Worlds 2 to 5 appear on the map as "coming in the next build".

## Play it

- **No install:** open `dist/index.html` in any modern browser. It is a single self-contained file.
- **From source:** `npm install`, then `npm run dev` and open the address Vite prints. `npm run build` rebuilds `dist/index.html`.

### Controls

| Action | How |
|---|---|
| Place a chemokine signal | Tap or click anywhere in the vessel. The next cell you send swims to it, then the signal clears. |
| Send a cell | Click its card at the bottom, or press `1` to `6` in card order. |
| Focus a germ | Click it. Nearby cells attack it first, and if no signal is placed, the next cell you send swims to it. Click it again to clear. |
| Inspect or upgrade a cell | Click the cell. A click on a cell always selects it, even while it is digesting germs; just outside a cell, germs are picked first. |
| Pause | `Space` or the pause button |
| Double speed | `F` or the speed button |
| Close a popup | `Esc` |

Levels unlock one at a time. To try any level, turn on **Settings → Testing mode: unlock all levels**.

## World 1: Bacterial Infections

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 1-1 First Responders | Heart | Neutrophils, NETs | Neutrophil |
| 1-2 Bladder Infection | Bladder | Macrophages eat several germs and live long | Neutrophil, Macrophage |
| 1-3 Kidney Infection | Kidney | Dense swarms; histamine slows crowds | Neutrophil, Macrophage, Mast cell |
| 1-4 Pneumonia | Lungs (two inflows) | Encapsulated bacteria; antigens and antibodies | Neutrophil, Dendritic cell, B cell |
| 1-5 Food Poisoning | Intestines | Toxins poison cells and the organ; antibodies neutralise them | All six (new: Helper T cell) |
| 1-6 Meningitis | Brain (two inflows) | Everything at once | All six |

Each level's roster has only the cells that level needs, and the simulations check that every cell on it earns its place (see `balance-report.md`). Macrophages and mast cells sit out 1-4 because the simulations showed they made no difference there: that level is about antigens and antibodies.

### Cells

| Cell | ATP | Recharge | What it does |
|---|---|---|---|
| Neutrophil | 50 | 4.5 s | Fast, short-lived phagocyte. When it is swarmed, badly hurt, or near the end of its life with germs close by, it bursts in NETosis and leaves a sticky net that slows and damages germs. Cannot be upgraded. |
| Macrophage | 100 | 12 s | Slow "big eater" that holds two germs at once and lives for nearly two minutes. |
| Mast cell | 65 | 20 s | Releases three bursts of histamine that slow every germ nearby. Its first burst calls in two free neutrophils. |
| Dendritic cell | 60 | 14 s | Grabs an antigen from a germ, carries it to the lymph node and raises that germ's antigen level. Only offered while an antigen can still be raised. |
| B cell | 110 | 18 s | Pick the target germ from the dropdown. Fires antibodies in arcs that damage, mark germs for phagocytes (opsonisation) and neutralise toxins. Needs that germ's antigen first. |
| Helper T cell | 50 | 16 s | Moves to where B cells and phagocytes are working. B cells near it fire twice as fast and gain an antigen level; phagocytes digest faster. |

Every cell except the neutrophil can be upgraded by clicking it: the dendritic cell once, the others twice.

Cells move on their own once they arrive. Neutrophils and macrophages guard the area around the spot you sent them to, aim for where a germ is going rather than where it is, chase germs that slip past them if they can still catch them before the organ, and split up so they don't all chase the same germ. They won't swallow a live toxin bacterium that would kill them before they finish digesting it. While they wait or digest, they lean towards the nearest incoming germ. Mast cells edge towards the thickest crowd before each burst, and B cells edge towards germs of their type that are just out of range.

### Germs

| Germ | Threat |
|---|---|
| Bacteria | Splits in two if left alone too long. |
| Encapsulated bacteria | A slippery sugar capsule makes phagocytes slide off and halves NET damage, until antibodies coat it. |
| Toxin bacteria | Poisons any cell that swallows it, pulses toxin at nearby cells and slowly drains the organ, until antibodies neutralise it. |

Germ speed is drawn from a normal distribution, so every swarm spreads out a little differently.

## Difficulties

| Difficulty | Feel |
|---|---|
| **Booster Shot** | Gentler waves, extra ATP, quicker recharge and a sturdier organ. Almost always a win. |
| **Fever Pitch** | The standard game, and forgiving: tuned so that even a sloppy first-time player usually wins, with later levels asking a little more. |
| **Cytokine Storm** | Faster germs, scarce ATP, slow recharge, a fragile organ, and no help from immune memory. Very, very hard. |

## Music

Two original pieces, generated in code like everything else (no audio files):

- **Resting Pulse** plays on the menus: slow and calm. A felt piano rolls over warm pads, a soft flute sings now and then, and a faint heartbeat keeps time.
- **Patrol** plays in levels: a relaxed groove. Just keys and pads while the vessel is clear; brushed drums, bass and a marimba pattern join while germs are on the field; strings, a flute melody and tom fills lift it on the final wave or when the organ is in danger.

Every instrument is a small Web Audio synth, and they share one soft hall reverb.

The music is muffled while the game is paused. Settings has a music on/off switch and a music volume slider.

## Immunological memory

Recommendation: **memory persists across levels, but it speeds up the response instead of skipping it.**

- Real memory B cells last for years. That is how vaccines work, so carrying memory forward teaches the right idea.
- In the body, a second infection still has to be recognised; it is just answered faster and harder. So memory never hands out a free antigen level: a dendritic cell still has to bring the antigen back.
- Simulations showed that a free antigen level made later levels trivial (1-5 on Cytokine Storm went from 16% to 93% for the expert bot), so the effect is kept small.

How it works in the game:

1. Tag 10 germs of one type with antibodies in a level to earn memory against that type (★). The effect starts straight away for the rest of that level.
2. In later levels that have B cells, each dendritic cell trip raises a remembered germ's antigen two levels instead of one.
3. On Booster Shot and Fever Pitch, B cells against a remembered germ also start as plasma cells (level 2) and recharge 40% faster, like the faster, stronger secondary response.
4. On Cytokine Storm, memory carried from earlier levels has no effect. Memory earned during the level still works.

## Balance

Every level is balanced by playing it thousands of times headlessly with four bots:

- **Expert:** a good player who reads the threats and uses every cell well.
- **Average:** a decent player who chases the germs nearest the organ and follows the tutorial's advice.
- **Casual:** a sloppy first-time player. It acts every few seconds (sometimes much later), often just guards the organ, sometimes taps a card without placing a signal, never upgrades and follows the tutorial's advice late.
- **Spammer:** sends whatever is ready, wherever.

Bots don't play like people, and different levels are hard for different play styles, so Fever Pitch and Booster Shot are tuned against the casual and average bots at once and use whichever setting is easier. On Fever Pitch the casual bot should win about 95% of 1-1 easing down to about 82% of 1-6, and the average bot 98% down to 90%. On Booster Shot both should almost always win. Only the expert has a real chance on Cytokine Storm (about one game in four). The latest numbers are in `balance-report.md`.

### Simulation scripts

| Command | What it does |
|---|---|
| `npm run sim -- --seeds 100` | Win-rate report for every level, difficulty and bot. Options: `--levels 1-1,1-2`, `--diffs fever`, `--bots expert,average`, `--memory`. Writes `sim/out/report.md`. |
| `npm run tune -- --seeds 100` | Re-tunes every level and difficulty and rewrites `src/data/balance.ts`. Options: `--levels`, `--modes fever,booster,storm`. |
| `npx tsx sim/useful.ts --stress 1.12` | Removes each cell from a level's roster in turn and checks how much the expert misses it. |
| `npx tsx sim/grid.ts --levels 1-5 --int 0.8,1,1.2` | Win rates over a grid of intensities. |
| `npx tsx sim/trace.ts 1-4 fever expert 1000` | Plays one game and prints what happened, second by second. |
| `npx tsx sim/idle.ts 1-3 average 20` | How often neutrophils and macrophages sit idle, or are busy digesting, while a germ is close by. |

The simulation is deterministic (fixed 60 Hz step, seeded random numbers) and runs the exact same code as the game, so a seed always replays the same way.

## Project layout

```
src/
  core/     simulation (sim.ts), vessel geometry, maths, seeded RNG, types
  data/     cells, germs and difficulties (content.ts), levels, tuned balance
  render/   canvas renderer and procedural neon art for cells, germs and organs
  game/     in-level controller, sound effects, music, save data
  ui/       menus, world map, guides, settings, spotlight tutorial
sim/        bots, headless harness, worker pool, tuner and reports
```

TypeScript, Vite, Canvas 2D and Web Audio. No image or audio files: all art and music are made in code.
