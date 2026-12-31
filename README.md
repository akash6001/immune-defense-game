# Immune Defense

An educational tower-defense game about the immune system, played in the browser.

https://akash6001.github.io/immune-defense-game/

Germs drift in from the right of a blood vessel and head for an organ on the left. You send white blood cells to stop them. There are no lanes: cells and germs float freely, and every cell behaves the way its real counterpart does.

The game has five worlds of six levels each (30 levels), every menu, a guide to every cell and germ, and a tutorial for each new idea. Every level is balanced by simulation.

## Play it

- **No install:** open `dist/index.html` in any modern browser. It is a single self-contained file.
- **From source:** `npm install`, then `npm run dev` and open the address Vite prints. `npm run build` rebuilds `dist/index.html`.

### Controls

| Action | How |
|---|---|
| Place a chemokine signal | Tap or click anywhere in the vessel. The next cell you send swims to it, then the signal clears. |
| Send a cell | Click its card at the top, or press `1` to `9` in card order (`0` is the tenth card). |
| Focus a germ | Click it. Nearby cells attack it first, and if no signal is placed, the next cell you send swims to it. Click it again to clear. |
| Inspect or upgrade a cell | Click the cell. A click on a cell always selects it, even while it is digesting germs; just outside a cell, germs are picked first. |
| Pause | `Space` or the pause button |
| Double speed | `F` or the speed button |
| Close a popup | `Esc` |
| See what a card does (touch) | Press and hold the card. A note shows its name, cost and job without sending the cell. |

### Tutorials and hints

Each new idea is taught in the level where it first matters, by doing it. A step waits for its moment (a germ of that kind on screen, enough ATP for the card), stops the game, lights up one thing and says what to do in a sentence or two. Every step has **Skip tutorial**. To see one again, use **Show the tutorial** on the level's intro, **Restart with tutorial** in the pause menu, or **Settings → Replay all tutorials**. A tutorial runs once: players who have already seen a level's tutorial don't get it again unless they ask.

On a level you haven't beaten yet, a hint also appears if germs are coming and you stop sending cells. It never pauses the game, stays away on Cytokine Storm, and can be switched off in Settings. After a loss, the results say what to change based on how you played, and after two losses in a row on Fever Pitch the game offers the easy setting.

What the tutorials teach and when is in `src/ui/lessons.ts`, with no drawing code, so `npm test` can play them all.

### On a phone

On a phone the game switches to a phone layout with bigger text and buttons, and plays sideways only: held upright, it pauses and asks you to turn the phone. The cards run along the top bar. **Settings → Screen layout** picks Automatic, Phone or Desktop. To play without the browser bar, add the game to your home screen (on iPhone: Share, then **Add to Home Screen**) and start it from the icon; on Android the **Full screen** button on the home screen and in the pause menu also works. To play the built game on a phone, put `dist/index.html` anywhere the phone can open it, or run `npm run dev -- --host` and open the network address Vite prints on a phone on the same Wi-Fi.

Levels unlock one at a time, and each world opens when the last level of the one before it is beaten. To try any level, turn on **Settings → Testing mode: unlock all levels**.

## The five worlds

### World 1: Bacterial Infections

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 1-1 First Responders | Heart | Neutrophils, NETs | Neutrophil |
| 1-2 Bladder Infection | Bladder | Macrophages eat several germs and live long | Neutrophil, Macrophage |
| 1-3 Kidney Infection | Kidney | Dense swarms; histamine slows crowds | Neutrophil, Macrophage, Mast cell |
| 1-4 Pneumonia | Lungs (two inflows) | Encapsulated bacteria; antigens and antibodies | Neutrophil, Dendritic cell, B cell |
| 1-5 Food Poisoning | Intestines | Toxins poison cells and the organ; antibodies neutralise them | All six (new: Helper T cell) |
| 1-6 Meningitis | Brain (two inflows) | Everything at once | All six |

Each level's roster has only the cells that level needs, and the simulations check that every cell on it earns its place (see `balance-report.md`). Macrophages and mast cells sit out 1-4 because the simulations showed they made no difference there: that level is about antigens and antibodies.

### World 2: Viral Infections

Viruses get inside the cells of the vessel wall and turn them into virus factories. Phagocytes and antibodies can't reach a virus once it is inside, so new cells join the fight.

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 2-1 Common Cold | Airway | Infected cells; killer T cells need an antigen from a dendritic cell first | Macrophage, Dendritic cell, Killer T cell |
| 2-2 Hepatitis | Liver | Antibodies stop viruses getting into cells; killer T cells clear the ones that do | Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell |
| 2-3 Three Tributaries | Spleen (three inflows) | Viruses and bacteria together | Neutrophil, Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell |
| 2-4 Cold Sores | Nerve | Herpes hides its infected cells' ID badges, so only NK cells can see them | Macrophage, Dendritic cell, B cell, NK cell |
| 2-5 Flu Season | Lungs | A fast-spreading flu | Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell |
| 2-6 Flu Drift | Airway (two inflows) | Antigenic drift: last season's antibodies fit this season's flu badly | Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell, NK cell |

### World 3: Fungi and Parasites

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 3-1 Yeast Invasion | Kidney | Yeast buds new cells and fights back inside the phagocyte | Neutrophil, Macrophage, Mast cell |
| 3-2 Mould in the Lungs | Lungs | Spores sprout into hyphae on the wall, too big to swallow; NETs hit them hard | Neutrophil, Macrophage, Mast cell |
| 3-3 Blood Flukes | Intestines | Worms thousands of times bigger than a bacterium; eosinophils | Neutrophil, Macrophage, Eosinophil, Dendritic cell, B cell |
| 3-4 Malaria | Spleen | Parasites hide inside red blood cells within seconds | Neutrophil, Macrophage, Dendritic cell, B cell, Helper T cell |
| 3-5 Liver Flukes | Liver | Worms, bacteria and yeast together | Neutrophil, Macrophage, Mast cell, Eosinophil, Dendritic cell, B cell, Helper T cell |
| 3-6 Swamp Fever | Brain (two inflows) | Malaria and flukes at once | Neutrophil, Macrophage, Eosinophil, Dendritic cell, B cell, Helper T cell |

### World 4: Allergies and Autoimmunity

Here the danger is often the immune system itself. These levels have an **inflammation meter** (see below).

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 4-1 Hay Fever | Airway | Harmless pollen sets off sensitised mast cells; regulatory T cells calm them | Macrophage, Regulatory T cell |
| 4-2 Asthma Attack | Lungs | Allergens and real bacteria: fight one without inflaming the other | Neutrophil, Macrophage, Regulatory T cell |
| 4-3 Anaphylaxis | Heart (three inflows) | Allergens everywhere at once | Neutrophil, Macrophage, Regulatory T cell |
| 4-4 Type 1 Diabetes | Pancreas | Rogue T cells attack the body; phagocytes ignore them, regulatory T cells shut them down | Macrophage, Dendritic cell, Killer T cell, Regulatory T cell |
| 4-5 Rogue Cells | Liver | Tumour cells: killer T cells for the ones that show their badges, NK cells for the ones that hide them | Dendritic cell, Killer T cell, NK cell, Helper T cell |
| 4-6 Breach of the Barrier | Brain (two inflows) | Rogue T cells attack nerve fibres, as in multiple sclerosis, while a virus stirs them up | Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell, Regulatory T cell |

### World 5: Mixed Infections and Sepsis

| Level | Organ | New idea | Cells |
|---|---|---|---|
| 5-1 Superinfection | Lungs (two inflows) | Flu opens the way for bacteria | Neutrophil, Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell |
| 5-2 The Lymph Node | Lymph node | HIV infects your helper T cells and turns them into virus factories | Neutrophil, Macrophage, Dendritic cell, B cell, Killer T cell, Helper T cell |
| 5-3 Tropical Fevers | Spleen (two inflows) | Malaria, flukes and bacteria | Neutrophil, Macrophage, Eosinophil, Dendritic cell, B cell, Helper T cell |
| 5-4 Hospital Infection | Bladder | Toxins, capsules and yeast | Neutrophil, Macrophage, Mast cell, Dendritic cell, B cell, Helper T cell |
| 5-5 Cytokine Storm | Lungs (two inflows) | The more germs there are, the faster inflammation builds | Eight cells, all but the NK cell and eosinophil |
| 5-6 Sepsis | Heart (three inflows) | Everything at once | All ten |

### Cells

| Cell | ATP | Recharge | What it does |
|---|---|---|---|
| Neutrophil | 50 | 4.5 s | Fast, short-lived phagocyte. When it is swarmed, badly hurt, or near the end of its life with germs close by, it bursts in NETosis and leaves a sticky net that slows and damages germs. Cannot be upgraded. |
| Macrophage | 100 | 12 s | Slow "big eater" that holds two germs at once and lives for nearly two minutes. |
| Mast cell | 65 | 20 s | Releases three bursts of histamine that slow every germ nearby. Its first burst calls in two free neutrophils. |
| Dendritic cell | 60 | 14 s | Grabs an antigen from a germ, carries it to the lymph node and raises that germ's antigen level. Only offered while an antigen can still be raised. |
| B cell | 110 | 18 s | Pick the target germ from the dropdown. Fires antibodies in arcs that damage, mark germs for phagocytes (opsonisation) and neutralise toxins. Needs that germ's antigen first. |
| Helper T cell | 50 | 16 s | Moves to where B cells and phagocytes are working. B cells near it fire twice as fast and gain an antigen level; phagocytes digest faster, killer T cells and eosinophils work faster, and killer T cells tire half as fast. |
| Killer T cell | 110 | 15 s | Needs a virus or tumour antigen from a dendritic cell first. Checks the ID badges (MHC-I) of infected cells and tumour cells and makes the guilty ones self-destruct, one after another. Tires while it kills. |
| NK cell | 85 | 12 s | No antigen needed. Kills your own cells that have hidden their ID badges: hidden infected cells and stealth tumour cells. Leaves cells that still show their badges alone. Tires while it kills. |
| Eosinophil | 80 | 12 s | Clings to worms and fires six granule bursts that badly hurt them (more if antibodies coat them) and lightly hurt germs close by. Adds a little inflammation. |
| Regulatory T cell | 70 | 15 s | Attacks nothing. Mast cells inside its glow stay calm, reactions inside it cause far less inflammation, every one cools the meter, and it slows rogue T cells and makes them self-destruct. |

Every cell except the neutrophil can be upgraded by clicking it: the dendritic cell once, the others twice.

Some levels also have cells that **live in the tissue** and can't be sent or upgraded: sensitised mast cells in the allergy levels, which react whenever an allergen drifts past, and helper T cells in the lymph node, which boost your cells until HIV infects them. Click one to read about it.

Cells move on their own once they arrive. Neutrophils and macrophages guard the area around the spot you sent them to, aim for where a germ is going rather than where it is, chase germs that slip past them if they can still catch them before the organ, and split up so they don't all chase the same germ. They won't swallow a live toxin bacterium that would kill them before they finish digesting it. While they wait or digest, they lean towards the nearest incoming germ. Mast cells edge towards the thickest crowd before each burst, and B cells edge towards germs of their type that are just out of range.

Cells pick targets by priority (`TARGET_PRIORITY` in `src/data/content.ts`). Neutrophils and macrophages go for small germs they can swallow before a worm, and a cell clinging to a worm breaks off when a bacterium comes within reach. Dendritic cells go for the antigen that does the most good: germs that need an adaptive response before plain bacteria, yeast and spores, and among those, antigens nobody has brought in yet before ones already known. Two dendritic cells don't go for the same germ.

A regulatory T cell holds one spot. Sent to a chemokine signal, it settles a fixed distance from it, usually a little upstream and in towards the middle of the vessel, so its glow covers the signal and reaches out to meet what's coming. Sent with no signal, it picks the spot with the most trouble that no other regulatory T cell covers (sensitised mast cells, rogue T cells, allergens), and only moves when somewhere else has clearly more.

### Germs

| Germ | Threat |
|---|---|
| Bacteria | Splits in two if left alone too long. |
| Encapsulated bacteria | A slippery sugar capsule makes phagocytes slide off and halves NET damage, until antibodies coat it. |
| Toxin bacteria | Poisons any cell that swallows it, pulses toxin at nearby cells and slowly drains the organ, until antibodies neutralise it. |
| Virus, flu virus | Tiny and slippery. Many slip into a cell of the vessel wall and turn it into an infected cell, unless antibodies coat them first. |
| Infected cell | Part of the vessel wall. Releases new viruses, then bursts and releases more. Only killer T cells can kill it. |
| Drifted flu virus | Antibodies against last season's flu fit it at half strength. Killer T cells still recognise its infected cells. |
| Herpes virus, hidden infected cell | Its infected cells hide their ID badges, so killer T cells can't see them. Only NK cells can kill them. |
| HIV | Steers towards helper T cells and infects them: they stop helping and start releasing more HIV. |
| Yeast | Buds a new yeast cell twice over and hurts the cell that holds it. |
| Mould spore, mould hyphae | Spores sprout on the wall into branching hyphae that keep growing, shed new spores and drain the organ. Too big to swallow; NETs do triple damage to them. |
| Blood fluke | A big, slow, tough worm. Neutrophils and macrophages only nibble it; eosinophils do full damage. Cells clinging to it slowly lose HP. |
| Malaria parasite, infected red blood cell | The parasite gets into a red blood cell within seconds unless antibodies coat it, then bursts out as two more. Killer T cells can't help: red blood cells have no ID badges. Macrophages remove infected red cells. |
| Allergen | Harmless, but sets off sensitised mast cells and raises inflammation. Macrophages clear it quietly; neutrophils add a little inflammation. |
| Rogue T cell | One of your own cells, so phagocytes ignore it. Hurts the organ and raises inflammation. Regulatory T cells shut it down. |
| Tumour cell, stealth tumour cell | Slow and tough, and divides twice. Killer T cells kill tumour cells once a dendritic cell has presented the antigen; only NK cells can kill the stealth ones. |

Germ speed is drawn from a normal distribution, so every swarm spreads out a little differently.

### Exhaustion

Killer T cells and NK cells tire while they are killing.

- **Tiring:** a cell works at full speed for about 5 seconds of non-stop killing, then slows down. After 16 seconds it is exhausted and kills at about a third of its speed. It fades and loses its granules, and a small battery under it shows one bar when it is tired and none, with the word "exhausted", when it is exhausted. Tapping it shows its energy.
- **Resting:** any time it isn't killing, it recovers, from exhausted to fresh in 25 seconds. A cell that has been exhausted once only gets half its energy back.
- **Sharing the work:** send a second cell before the first wears out. Killer T cells near a helper T cell tire half as fast.

This follows real T cell exhaustion. Killer T cells that meet their antigen for weeks without a break, in a long infection or a tumour, put up "brakes" such as PD-1 and lose their killing power. Taking the antigen away early lets them recover, but later the change sticks, and it is worse without helper T cells ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4889009)). NK cells lose killing power in tumours and long infections too ([review](https://www.frontiersin.org/articles/10.3389/fimmu.2017.00760)). The game squeezes weeks into seconds. Other cells don't tire, but every cell you send still has a limited lifetime.

### Inflammation

Levels 4-1 to 4-4, 4-6, 5-5 and 5-6 have an inflammation meter under the organ bar. Immune reactions raise it: a sensitised mast cell reacting to an allergen (the most), your own mast cell bursts, NETs, eosinophil bursts, neutrophils, allergens and rogue T cells reaching the organ, and in 5-5 and 5-6 every germ loose in the blood. It cools slowly on its own. Above the line at 60 it damages the organ, faster the higher it goes. Regulatory T cells are the answer: reactions inside their glow add only a third as much, and each one cools the meter.

## Difficulties

| Difficulty | Feel |
|---|---|
| **Booster Shot** | Gentler waves, extra ATP, quicker recharge and a sturdier organ. Almost always a win. |
| **Fever Pitch** | The standard game, and forgiving: tuned so that even a sloppy first-time player usually wins, with later levels asking a little more. |
| **Cytokine Storm** | Faster germs, scarce ATP, slow recharge, a fragile organ, and no help from immune memory. Very, very hard. |

## Performance

The game draws at most 60 frames a second, even on 120 Hz displays, and 30 on menus or while paused. The vessel walls, the most expensive thing on screen, are drawn into a cached image a dozen times a second rather than every frame. **Settings → Battery saver** goes further: 30 frames a second, normal pixel density on high-resolution screens and a slower-refreshing backdrop, for laptops that run warm.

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

Bots don't play like people, and different levels are hard for different play styles, so Fever Pitch and Booster Shot are tuned against the casual and average bots at once and use whichever setting is easier. On Fever Pitch the casual bot should win about 95% of 1-1 easing down to about 82% of 1-6, and the average bot 98% down to 90%. Each later world starts a little easier than the end of the one before, because it brings new cells to learn: the casual bot should win about 90% of 2-1 easing down to about 75% of the finale, 5-6, and the average bot 97% down to 88%. Where the two bots need different settings, the easier one wins, so several levels come out easier than that. On Booster Shot both should almost always win. Only the expert has a real chance on Cytokine Storm (about one game in four). The latest numbers are in `balance-report.md`.

### Simulation scripts

| Command | What it does |
|---|---|
| `npm run sim -- --seeds 100` | Win-rate report for every level, difficulty and bot. Options: `--levels 1-1,1-2`, `--diffs fever`, `--bots expert,average`, `--memory`. Writes `sim/out/report.md`. |
| `npm run tune -- --seeds 100` | Re-tunes every level and difficulty and rewrites `src/data/balance.ts`. Options: `--levels`, `--modes fever,booster,storm`. |
| `npx tsx sim/useful.ts --stress 1.12` | Removes each cell from a level's roster in turn and checks how much the expert misses it. |
| `npx tsx sim/grid.ts --levels 1-5 --int 0.8,1,1.2` | Win rates over a grid of intensities. |
| `npx tsx sim/trace.ts 1-4 fever expert 1000` | Plays one game and prints what happened, second by second. |
| `npx tsx sim/idle.ts 1-3 average 20` | How often neutrophils and macrophages sit idle, or are busy digesting, while a germ is close by. |
| `npx tsx sim/inflam.ts 4-2 casual 16` | Peak inflammation, time spent over the line and allergic reactions per game. |

The simulation is deterministic (fixed 60 Hz step, seeded random numbers) and runs the exact same code as the game, so a seed always replays the same way.

## Project layout

```
src/
  core/     simulation (sim.ts), vessel geometry, maths, seeded RNG, types
  data/     cells, germs and difficulties (content.ts), levels, tuned balance
  render/   canvas renderer and procedural neon art for cells, germs and organs
  game/     in-level controller, sound effects, music, save data
  ui/       menus, world map, guides, settings, tutorials and hints
sim/        bots, headless harness, worker pool, tuner and reports
```

TypeScript, Vite, Canvas 2D and Web Audio. No image or audio files: all art and music are made in code.

## License

MIT, see [LICENSE](LICENSE).
