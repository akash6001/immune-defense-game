# Immune Defense: World 1 balance report

Every World 1 level was balanced by playing it thousands of times in a headless simulation that runs the same code as the game. This report gives the final numbers, how they were measured, and the design changes the simulations led to.

## How it was measured

- **Same code as the game.** The simulation uses a fixed 60 Hz step and seeded random numbers, so a seed always replays the same way.
- **Four bots play every level:**
  - **Expert:** a good player who reads the threats and uses every cell well.
  - **Average:** a decent player who chases the germs nearest the organ and follows the tutorial's advice.
  - **Casual:** a sloppy first-time player. It acts every 2 to 4.5 seconds (sometimes 6 to 10 seconds later, as if reading a popup), aims roughly, guards the organ instead about a third of the time, sometimes taps a card without placing a signal, never upgrades, never focuses a germ, and follows the tutorial's advice about dendritic cells and B cells late and not every time.
  - **Spammer:** sends whatever card is ready, wherever.
- **Bots are not people.** No bot plays like a person, and different levels are hard for different play styles: the casual bot's habit of guarding the organ is weak in 1-1 to 1-3 but strong in the levels where two inflows merge. So Fever Pitch and Booster Shot are tuned against the casual and average bots at once, and each level uses whichever setting is easier. A level only counts as fair when both of them usually win.
- **Targets:**
  - **Fever Pitch:** the casual bot wins 95% of 1-1, 93% of 1-2, 90% of 1-3, 88% of 1-4, 85% of 1-5 and 82% of 1-6, and the average bot wins 98% easing down to 90%.
  - **Booster Shot:** the casual bot wins 98% and the average bot 99%, and it is never harder than Fever Pitch.
  - **Cytokine Storm:** the expert bot wins about 25%.
- **Smooth scaling.** Scaled wave sizes are rounded up or down at random, weighted by the fraction. A small change in difficulty is then a small change in win rate, not a jump of a whole germ.
- **Final check.** 200 games per level, difficulty and bot: 14,400 games in all, on seeds the tuner never saw.

## Final win rates

No immune memory carried in (a first playthrough).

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

## Immune memory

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

## Does every cell earn its place?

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

## Reproduce these numbers

| Command | What it gives |
|---|---|
| `npm run sim -- --seeds 200 --bots expert,average,casual,spammer` | The final win-rate table (all levels, difficulties and bots) |
| `npm run sim -- --seeds 200 --memory --levels 1-4,1-5,1-6 --bots expert,average,casual` | The memory table |
| `npx tsx sim/useful.ts --seeds 100 --stress 2.2` | The cell check for the expert (also `--stress 1.5`); add `--bot casual --stress 1 --seeds 200` for the casual rows |
| `npx tsx sim/idle.ts 1-3 average 20` | How often phagocytes sit idle while a germ is close by |
| `npm run tune -- --seeds 120` | Re-tunes every level and rewrites `src/data/balance.ts` |
