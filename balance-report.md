# Immune Defense: balance report

Every level was balanced by playing it many times in a headless simulation that runs the same code as the game. This report gives the final numbers, how they were measured, and the design changes the simulations led to. World 1 comes first, then Worlds 2 to 5.

## How it was measured

- **Same code as the game.** The simulation uses a fixed 60 Hz step and seeded random numbers, so a seed always replays the same way.
- **Four bots play every level:**
  - **Expert:** a good player who reads the threats and uses every cell well.
  - **Average:** a decent player who chases the germs nearest the organ and follows the tutorial's advice.
  - **Casual:** a sloppy first-time player. It acts every 2 to 4.5 seconds (sometimes 6 to 10 seconds later, as if reading a popup), aims roughly, guards the organ instead about a third of the time, sometimes taps a card without placing a signal, never upgrades, never focuses a germ, and follows the tutorial's advice about dendritic cells and B cells late and not every time.
  - **Spammer:** sends whatever card is ready, wherever.
- **Bots are not people.** No bot plays like a person, and different levels are hard for different play styles: the casual bot's habit of guarding the organ is weak in 1-1 to 1-3 but strong in the levels where two inflows merge. So Fever Pitch and Booster Shot are tuned against the casual and average bots at once, and each level uses whichever setting is easier. A level only counts as fair when both of them usually win.
- **Targets:**
  - **Fever Pitch:** the casual bot wins 95% of 1-1, 93% of 1-2, 90% of 1-3, 88% of 1-4, 85% of 1-5 and 82% of 1-6, and the average bot wins 98% easing down to 90%. The later worlds have their own targets (see below).
  - **Booster Shot:** the casual bot wins 98% and the average bot 99%, and it is never harder than Fever Pitch.
  - **Cytokine Storm:** the expert bot wins about 25%.
- **Smooth scaling.** Scaled wave sizes are rounded up or down at random, weighted by the fraction. A small change in difficulty is then a small change in win rate, not a jump of a whole germ.
- **Final check.** 200 games per level, difficulty and bot: 14,400 games in all, on seeds the tuner never saw.

## World 1: final win rates

No immune memory carried in (a first playthrough). World 1 was not re-tuned when the later worlds were added; a 7,200-game check afterwards matched these numbers to within a few points.

| Level | Booster Shot, casual | Booster Shot, average | Fever Pitch, casual | Fever Pitch, average | Fever Pitch, expert | Cytokine Storm, expert | Cytokine Storm, average |
|---|---|---|---|---|---|---|---|
| 1-1 First Responders | 99% | 100% | 95% | 100% | 100% | 32% | 14% |
| 1-2 Bladder Infection | 98% | 100% | 91% | 100% | 100% | 23% | 0% |
| 1-3 Kidney Infection | 98% | 100% | 95% | 100% | 100% | 21% | 4% |
| 1-4 Pneumonia | 100% | 100% | 100% | 94% | 100% | 21% | 0% |
| 1-5 Food Poisoning | 98% | 100% | 82% | 99% | 100% | 29% | 0% |
| 1-6 Meningitis | 100% | 99% | 97% | 87% | 100% | 21% | 0% |

- **Fever Pitch is forgiving.** A sloppy first-time player usually wins every level, and a decent one almost always does.
- **Booster Shot is almost always a win**, even for the casual bot.
- **Mashing cards mostly fails.** The spammer wins 40% of 1-1 on Fever Pitch (it is the first level, with only neutrophils) and at most 9% of any other level.
- **Cytokine Storm is still very, very hard.** The expert wins about 1 game in 4, and the other bots almost never do.

## Worlds 2 to 5

The 24 new levels were tuned the same way, with the same four bots. The bots were taught the new cells first: they send killer T cells at infected cells once a dendritic cell has brought back the antigen, NK cells at cells that have hidden their ID badges, eosinophils at worms (sized to the worm health that is left), and regulatory T cells over sensitised mast cells, rogue T cells and the busiest fighting.

**Targets on Fever Pitch.** Each world starts a little easier than the one before ended, because it brings new cells and germs to learn.

| World | Casual bot | Average bot |
|---|---|---|
| 2 Viral Infections | 90% easing to 82% | 97% easing to 92% |
| 3 Fungi and Parasites | 88% easing to 80% | 96% easing to 90% |
| 4 Allergies and Autoimmunity | 87% easing to 80% | 95% easing to 90% |
| 5 Mixed Infections and Sepsis | 85% easing to 75% | 94% easing to 88% |

Booster Shot and Cytokine Storm have the same targets as World 1. The numbers below are the tuner's own check at the setting it chose: 120 games per bot, no immune memory carried in. With 120 games, each figure is good to within about 5 points. No separate final run was made for these worlds.

### World 2: Viral Infections

| Level | Booster Shot, casual | Booster Shot, average | Fever Pitch, casual | Fever Pitch, average | Fever Pitch, expert | Cytokine Storm, expert | Cytokine Storm, average |
|---|---|---|---|---|---|---|---|
| 2-1 Common Cold | 98% | 100% | 93% | 96% | 100% | 28% | 8% |
| 2-2 Hepatitis | 99% | 100% | 93% | 98% | 100% | 28% | 3% |
| 2-3 Three Tributaries | 100% | 100% | 100% | 98% | 99% | 26% | 0% |
| 2-4 Cold Sores | 98% | 100% | 84% | 93% | 100% | 18% | 3% |
| 2-5 Flu Season | 98% | 100% | 82% | 96% | 99% | 34% | 0% |
| 2-6 Flu Drift | 98% | 100% | 85% | 90% | 92% | 21% | 19% |

### World 3: Fungi and Parasites

| Level | Booster Shot, casual | Booster Shot, average | Fever Pitch, casual | Fever Pitch, average | Fever Pitch, expert | Cytokine Storm, expert | Cytokine Storm, average |
|---|---|---|---|---|---|---|---|
| 3-1 Yeast Invasion | 100% | 100% | 88% | 100% | 100% | 32% | 1% |
| 3-2 Mould in the Lungs | 100% | 100% | 87% | 100% | 100% | 45% | 47% |
| 3-3 Blood Flukes | 99% | 99% | 83% | 93% | 100% | 23% | 26% |
| 3-4 Malaria | 98% | 100% | 80% | 96% | 100% | 27% | 0% |
| 3-5 Liver Flukes | 99% | 100% | 94% | 94% | 100% | 26% | 4% |
| 3-6 Swamp Fever | 100% | 99% | 98% | 97% | 100% | 24% | 23% |

### World 4: Allergies and Autoimmunity

| Level | Booster Shot, casual | Booster Shot, average | Fever Pitch, casual | Fever Pitch, average | Fever Pitch, expert | Cytokine Storm, expert | Cytokine Storm, average |
|---|---|---|---|---|---|---|---|
| 4-1 Hay Fever | 100% | 100% | 100% | 100% | 100% | 26% | 42% |
| 4-2 Asthma Attack | 98% | 100% | 88% | 99% | 100% | 31% | 42% |
| 4-3 Anaphylaxis | 98% | 100% | 81% | 99% | 100% | 21% | 0% |
| 4-4 Type 1 Diabetes | 98% | 100% | 83% | 98% | 100% | 28% | 5% |
| 4-5 Rogue Cells | 100% | 100% | 83% | 100% | 100% | 28% | 0% |
| 4-6 Breach of the Barrier | 98% | 100% | 78% | 83% | 93% | 19% | 3% |

### World 5: Mixed Infections and Sepsis

| Level | Booster Shot, casual | Booster Shot, average | Fever Pitch, casual | Fever Pitch, average | Fever Pitch, expert | Cytokine Storm, expert | Cytokine Storm, average |
|---|---|---|---|---|---|---|---|
| 5-1 Superinfection | 99% | 98% | 99% | 96% | 100% | 33% | 16% |
| 5-2 The Lymph Node | 99% | 100% | 87% | 93% | 98% | 26% | 13% |
| 5-3 Tropical Fevers | 100% | 100% | 100% | 92% | 98% | 23% | 11% |
| 5-4 Hospital Infection | 98% | 100% | 75% | 100% | 100% | 24% | 3% |
| 5-5 Cytokine Storm | 100% | 98% | 94% | 91% | 99% | 26% | 20% |
| 5-6 Sepsis | 99% | 98% | 97% | 79% | 96% | 29% | 10% |

- **Fever Pitch stays forgiving.** The casual bot wins at least 75% of every level (the lowest are 5-4 at 75% and 4-6 at 78%), and the average bot at least 79%.
- **Booster Shot is almost always a win:** 98% or more for both bots on every level.
- **Some levels came out easier than their targets.** The tuner uses whichever bot needs the easier setting, and the average bot struggles in 2-3, 3-5, 3-6, 5-1, 5-3 and 5-5, where it spreads its energy over too many threats. There the casual bot wins 94% to 100%.
- **The finale, 5-6 Sepsis, is at the easiest setting the tuner allows.** Even there the average bot wins 79%, below its 88% target, while the casual bot wins 97% and the expert 96%. See the design changes below.
- **4-1 Hay Fever is at the hardest setting the tuner allows** and still every bot wins it. It is the gentle introduction to regulatory T cells.
- **Mashing cards fails.** The spammer wins 99% of 2-1 (only three cards, all useful there) and 11% of 5-6, and at most 3% of any other new level.
- **Cytokine Storm:** the expert wins 18% to 34% of every level but 3-2 Mould in the Lungs, where it wins 45% even at the hardest setting the search tried. The expert bot is not perfect either: on Storm the casual bot beats it on 3-6 (55%), and the average bot beats it on 4-1 and 4-2 (42%), so a skilled player will likely find those three a little easier than one game in four.
- Immune memory and the cell check below were measured for World 1 only.

## Immune memory (World 1)

These runs carry memory of every germ into each level, the most a player can bring into World 1. Only 1-4 to 1-6 have B cells, so memory only matters there.

| Level | Fever Pitch, casual | Fever Pitch, average | Cytokine Storm, expert |
|---|---|---|---|
| 1-4 | 100% → 100% | 94% → 94% | 21% → 21% |
| 1-5 | 82% → 87% | 99% → 99% | 29% → 29% |
| 1-6 | 97% → 99% | 87% → 86% | 21% → 21% |

Memory gives a small edge where a level is still a fight, and it never makes a level trivial. Cytokine Storm ignores memory carried from earlier levels, so its numbers do not move.

The first memory design gave each remembered germ a free antigen level. That made later levels trivial: 1-5 on Cytokine Storm went from 16% to 93% for the expert. Memory now speeds up the response instead:

- A dendritic cell still has to bring the antigen back, but each trip raises a remembered germ's antigen two levels.
- On Booster Shot and Fever Pitch, B cells against a remembered germ start as plasma cells and recharge 40% faster.

## Does every cell earn its place? (World 1)

Each level is played with one cell taken out of its roster. The expert plays Fever Pitch made 1.5× and 2.2× harder, so it is not already winning every game; the casual bot plays Fever Pitch as it is. Dendritic cells and B cells work as a pair (no antigen means no antibodies), so removing either one gives the same result.

| Level | Player | Full roster | Without macrophage | Without mast cell | Without dendritic cell or B cell | Without helper T |
|---|---|---|---|---|---|---|
| 1-2 | Expert, 2.2× | 19% | 2% | | | |
| 1-2 | Casual | 95% | 65% | | | |
| 1-3 | Expert, 1.5× | 100% | 66% | 97% (organ 91% → 88%) | | |
| 1-3 | Casual | 91% | 79% | 92% | | |
| 1-4 | Expert, 1.5× | 100% | | | 27% | |
| 1-4 | Casual | 100% | | | 1% | |
| 1-5 | Expert, 2.2× | 85% | 78% | 80% | 0% | 79% |
| 1-5 | Casual | 83% | 99% | 88% | 94% | 86% |
| 1-6 | Expert, 2.2× | 77% | 87% | 71% | 3% | 74% |
| 1-6 | Casual | 98% | 99% | 98% | 89% | 99% |

- **Neutrophils, macrophages (in 1-2 and 1-3), dendritic cells and B cells are essential.** Taking any of them out costs a lot.
- **Mast cells and helper T cells help a skilled player** but make little difference to a sloppy one on Fever Pitch.
- **Macrophages struggle once toxins arrive.** In 1-5 the casual bot does better without them (99% against 83%): they are slow and expensive, and toxin clouds wear them down. In 1-6 even the expert does slightly better without them. A follow-up worth considering: let helper T cells protect macrophages from toxins, or have the 1-5 intro warn that macrophages need antibodies on toxin bacteria first.

## Changes after the second playtest

The first levels still felt far too hard on Fever Pitch. The new casual bot confirmed it: on the previous build it won 4% of 1-1, 3% of 1-2 and 3% of 1-3 on Fever Pitch, and barely more on Booster Shot.

**Smarter cells.** Neutrophils and macrophages used to wait at their post while digesting and ignored germs just outside a short leash, so they often sat still with a germ close by. Now they:

- guard the area around their post and notice germs near themselves, including on the way there;
- aim for where a germ is going, not where it is;
- chase germs that slip past them, unless the chase is hopeless (it would take more than 4 seconds or the germ would reach the organ first);
- split up so they don't all chase the same germ, and stick with a target unless another is clearly better;
- refuse a live toxin bacterium that would kill them before they finish digesting it;
- lean towards the nearest incoming germ while they wait or digest.

Mast cells edge towards the thickest crowd before each burst, and B cells edge towards germs of their type that are just out of range. With the average bot on 1-3, the time phagocytes spend with no target while a germ is within 200 units fell from 7.8% to 3.0%. Two other ideas were tried and dropped because they made cells worse: having a full cell escort the next germ, and a big bonus for chasing germs that slipped past.

**Easier germs on Fever Pitch.** The per-level intensity was re-tuned with the new targets:

| Level | Germs per wave | Germ health | Casual bot on Fever Pitch, before → after |
|---|---|---|---|
| 1-1 | −11% | −29% | 4% → 95% |
| 1-2 | −11% | −28% | 3% → 91% |
| 1-3 | −16% (final swarm 52 → 43) | −18% | 3% → 95% |
| 1-4 | −13% | −9% | 98% → 100% |
| 1-5 | −21% | −15% | 27% → 82% |
| 1-6 | −9% | −6% | 89% → 97% |

Cytokine Storm was re-tuned on top so the expert still wins about one game in four.

## Design changes the simulations led to

- **Memory rework.** Memory makes the response faster instead of skipping it (see above), and Cytokine Storm ignores memory from earlier levels.
- **Smooth difficulty scaling.** Wave sizes are now rounded at random, weighted by the fraction. Before, plain rounding made win rates jump: 1-3 on Cytokine Storm went from 43% to 22% between two almost identical settings.
- **1-4 roster trim.** 1-4 now has only neutrophils, dendritic cells and B cells.
- **Mast cells.** A mast cell holds three histamine bursts, 7 seconds apart, and each burst slows nearby germs by 55% for 4.5 seconds. The first burst also calls in two neutrophils, so a mast cell placed ahead of a swarm pays for itself.
- **Leukocidin.** A live toxin bacterium does 12 damage per second to the cell that swallows it, until antibodies neutralise its toxin. Toxins are dangerous to eat, which is why antibodies matter in 1-5.
- **Capsules.**
  - Phagocytes grab an encapsulated bacterium only 6% of the time, and digest it at half speed, until antibodies coat it.
  - The capsule also halves NET damage and lets the germ wriggle through a NET faster.
  - Once coated (opsonised), the germ is digested 1.6× faster and moves 20% slower.
- **Helper T rework.**
  - B cells inside a helper T's glow fire twice as fast, and their antibodies hit one antigen level harder.
  - Phagocytes inside the glow digest 1.6× faster.
  - The top upgrade raises these to 2.5× and 2×.
- **NETosis triggers automatically.** A neutrophil bursts into a NET when any of these is true within 80 units:
  - 8 or more germs are nearby.
  - 3 or more germs are nearby and it is below 30% health.
  - 2 or more germs are nearby and it has under 2 seconds to live.
- **Navigation.** Cells follow the vessel around bends to reach a far signal, instead of swimming into the wall.

## Design changes for Worlds 2 to 5

- **Slower viral spread.** In the first version a single cold could snowball to nearly 80 infected cells in one game, faster than any player could answer. Viruses now get into a wall cell less often (cold virus and herpes 40%, flu 45%), and an infected cell releases two viruses a few seconds apart before it bursts with two more. Left alone, viruses still spread, so a viral level still runs away if nobody answers it, but killer T cells and antibodies can catch up.
- **Worms.** Eosinophils were too weak to finish a blood fluke. Each granule burst now does 40 damage to a worm (60% more if antibodies coat it), and a fluke that reaches the organ does 18 damage instead of 24.
- **Allergies.** At first the allergy levels were no threat: inflammation peaked between 8 and 29 for every bot. Sensitised mast cells now sit further up the vessel so allergens pass them early, react from a little further away and more often, and each reaction adds 12 inflammation. Inflammation also cools more slowly, and an allergen that reaches the organ adds 8. A sloppy player now sees real asthma attacks, and regulatory T cells are the way out.
- **The finale had too many viruses.** Its pre-infected wall cells kept an outbreak going however far the waves were scaled down, so even the expert lost a quarter of its games at the easiest setting. 5-6 now has about 40% fewer viruses and two pre-infected cells instead of ten. At the same setting the expert went from 76% to 96%, the average bot from 49% to 79% and the casual bot from 81% to 97%.
- **A better average bot.** It used to spend its ATP on helper T cells and macrophages and rarely had enough left for a killer T cell. It now saves up for the specialist the level needs, unless a germ is about to reach the organ, and sends a helper T cell only beside the cells it boosts.

## Exhaustion (killer T cells and NK cells)

Killer T cells and NK cells now tire while they kill (see the README). Without retuning, that made 4-5 Rogue Cells unwinnable for the casual and average bots (77% and 100% down to 0% and 6%) and cost the casual bot 8 to 17 points on 2-1, 2-4, 2-5, 4-4 and 4-6. So 2-1, 2-4, 2-5, 2-6, 4-4, 4-5 and 4-6 were retuned on Fever Pitch, and 2-3, 2-6, 4-4 and 4-5 on Cytokine Storm. The largest change is 4-5, which now sends about half the intensity.

Fever Pitch win rates before and after: 400 games per bot on seeds the tuner never saw. Each figure is good to within about 4 points.

| Level | Casual | Average | Expert |
|---|---|---|---|
| 2-1 | 94% → 92% | 98% → 97% | 100% → 100% |
| 2-2 | 95% → 90% | 97% → 95% | 100% → 100% |
| 2-3 | 98% → 98% | 97% → 96% | 100% → 100% |
| 2-4 | 89% → 91% | 96% → 98% | 100% → 100% |
| 2-5 | 83% → 87% | 94% → 96% | 100% → 100% |
| 2-6 | 84% → 85% | 94% → 94% | 96% → 94% |
| 4-4 | 86% → 88% | 98% → 98% | 99% → 100% |
| 4-5 | 82% → 87% | 100% → 100% | 100% → 100% |
| 4-6 | 82% → 80% | 92% → 93% | 94% → 95% |
| 5-1 | 99% → 99% | 96% → 95% | 100% → 100% |
| 5-2 | 85% → 85% | 91% → 92% | 98% → 98% |
| 5-5 | 98% → 97% | 87% → 87% | 99% → 99% |
| 5-6 | 99% → 99% | 83% → 83% | 92% → 92% |

- The other 17 levels have no killer T or NK cells. 3,825 games on them came out the same before and after.
- **Booster Shot:** 97% or more for both bots on every one of these levels (200 games each, before the last small easing of 2-6 and 4-5).
- **Cytokine Storm:** the expert wins 22% to 42% (200 games each).

**How often it happens** (Fever Pitch, 60 games per bot). On 2-1, 2-2, 2-4, 2-5, 4-4 and 4-6, 24% to 40% of the casual bot's killers end up exhausted, 7% to 24% of the average bot's and 0% to 12% of the expert's. In 4-5 it is 69%, 38% and 16%. In 5-1, 5-2, 5-5 and 5-6 almost none do.

**Does managing it pay?** `sim/relay.ts` plays the same games with bots that never replace tired killers, replace exhausted ones, or replace them as soon as they look tired. On 4-5 on Cytokine Storm the expert wins 1%, 24% and 20% (300 games each). On the eight levels of Worlds 2 and 4 besides 4-5 the three habits are within 2 points of each other (1,600 games each), so there it is pressure more than a decision. A paid "wake up" button was tried and gained about 1 point there, so it was left out.

- **Random players** (`sim/chaos.ts`): 540 games of random presses on every level and difficulty, 4.7 million steps, with no impossible state.
- The average and expert bots send a fresh killer for each one that is exhausted. The casual bot does not.
- The tables above for these levels are from before this change.

## Reproduce these numbers

| Command | What it gives |
|---|---|
| `npm run sim -- --seeds 200 --bots expert,average,casual,spammer` | The final win-rate table (all levels, difficulties and bots) |
| `npm run sim -- --seeds 200 --memory --levels 1-4,1-5,1-6 --bots expert,average,casual` | The memory table |
| `npx tsx sim/useful.ts --seeds 100 --stress 2.2` | The cell check for the expert (also `--stress 1.5`); add `--bot casual --stress 1 --seeds 200` for the casual rows |
| `npx tsx sim/idle.ts 1-3 average 20` | How often phagocytes sit idle while a germ is close by |
| `npm run tune -- --seeds 120` | Re-tunes every level and rewrites `src/data/balance.ts`. Add `--levels 2-1,2-2` to re-tune only some levels; it prints the Worlds 2 to 5 numbers above as it goes |
| `npx tsx sim/relay.ts --seeds 200` | Win rates when tired killers are replaced never, late or early |
| `npx tsx sim/chaos.ts --games 6` | Random players on every level, checking for impossible states |
| `npx tsx sim/inflam.ts 4-2 casual 16` | Peak inflammation and allergic reactions per game in an allergy level |
