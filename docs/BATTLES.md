# Tactical battles

An optional layer on top of the Land Game. When a combat is declared, either commander can choose **Fight it on the battlefield** instead of letting the combat tables resolve it. The hex opens into a small battlefield, both staffs play it out turn by turn, and the result is written back to the campaign map.

These are house rules, not part of the original game. The rulebook's combat procedure stays the default.

## When you can fight a battle

- The **attacker** ticks *Fight it on the battlefield* when declaring the attack, or the **defender** presses *Fight it on the battlefield* instead of *Stand to*.
- Each side may call **2 battles per Game-Turn**. After that, its fights go to the tables.
- Probes are always resolved by the tables.
- Combat CP and the attacker's ammunition are paid exactly as for a normal assault (5 CP to attack, 3 to defend).
- The campaign pauses until the battle is over. The host's **Force stage** button lets the computer finish the battle for both sides.

## The field

- A 24 × 16 square grid, built from the campaign hex. Rough and mountain hexes get rocky ground and ridges, a ridge or slope hexside puts a ridge line between the armies, and a wadi hexside puts a wadi there. A road or track through the hex becomes a track, a coastal hex puts the sea on one flank, a sand sea brings dunes, and cities and fortified hexes get buildings, ruins and minefields.
- **Deployment.** The defender sets up first, anywhere in the top half (around the **three objectives**), then the attacker on the bottom four rows. The computer suggests positions to start from: click a squad, then a cell in your shaded zone, or click another of your squads to swap them. Press **Ready** when you're done. You can't see the enemy's set-up unless your squads can spot it. An empty seat keeps the computer's positions.

| Terrain | Move (vehicle / foot) | Cover save | Notes |
|---|---|---|---|
| Open sand | 1 / 1 | none | |
| Track | ½ / 1 | none | |
| Camel scrub | 1 / 1 | 6+ | |
| Rocky ground | 2 / 1 | 5+ | |
| Ridge | 2 / 1 | 5+ | Blocks sight. Tanks on it are hull-down (−1 to hit them). |
| Dunes | 3 / 2 | 6+ | Blocks sight, hull-down. |
| Wadi | 2 / 1 | 5+ | Units in it are hard to spot. |
| Buildings, ruins | 2 / 1 | 4+ | Block sight. |
| Salt marsh | 3 / 2 | none | |
| Minefield | 1 / 1 | none | Each cell entered: on a 4+ the squad loses a strength point, takes a pin and stops. |
| Sea | — | — | Impassable. |

## Squads

Each formation's weapon elements become squads, using the same weapon chart as the rest of the game. A side has about 14 squads at most, so large formations are grouped into bigger squads. Anti-aircraft guns stay out of the ground fight.

- **Strength** is the squad's TOE points. Every unsaved hit removes one.
- **Dice** come from the weapon's ratings, scaled by strength: anti-armour against tanks, close-assault offence against soft targets, barrage for artillery.
- **Armour save** comes from armour protection: on a d6 the tank saves on 7 minus its armour (so armour 6 saves on 2+).
- **Ammunition tokens**: 4 if the formation had full supply in reach, 1 if it went in unsupplied. Every shot or assault costs one.
- **Fuel tokens** (tanks only): from the fuel within reach, 1 to 6. Every move costs one. A tank with no fuel cannot move.
- **Morale** is the formation's morale rating, minus 1 for every 6 points of disorganisation.

## A round

1. **Routed squads run** three cells towards their own edge. A squad that reaches the edge leaves the battle. It isn't destroyed, and it goes back to its formation.
2. **Initiative**: each side rolls a die and adds its average morale. The higher roll goes first (the defender wins ties).
3. **Alternate activations**: the sides take turns giving one squad one order. When one side has no squads left to act, the other finishes. *Hold the rest this round* passes.
4. **Morale**: every squad hit this round rolls 2d6 against 7 + morale − pins (+1 if dug in). Failing makes it **suppressed**. Failing by 4 or more, or failing while already suppressed, makes it **rout**.
5. **Army morale**: a side that has lost half its starting strength rolls 2d6 against 5 + average morale. If it fails, it breaks and loses the battle.

## Orders

| Order | Effect |
|---|---|
| **Move** | Full speed: tanks 6, infantry 3, guns 2. Tanks burn 1 fuel. |
| **Advance** | Half speed, then fire at the best target with −1 to hit. |
| **Fire** | One target in range and spotted. Roll the dice and every 4+ hits. Each hit gets the target's armour or cover save. |
| **Assault** | Close to contact within half a move, then both sides roll: the attacker uses its offence, the defender its defence (+1 die if dug in). If the attacker scores more hits, the defender falls back two cells (or loses another point if it can't) and the attacker takes its cell. |
| **Rally** | Roll a die per pin; each 4+ removes one. A suppressed squad with no pins recovers. |
| **Dig in** | Not tanks. Cover saves improve by 1 (6+ in the open) until the squad moves. |

Suppressed squads can only fire (at −1), rally or dig in. Routed squads can't take orders.

**To-hit modifiers** (each adds 1 to the number needed, up to 6): firing on the move, firing while suppressed, a hull-down target, and range beyond half. **Ranges**: tanks and anti-tank guns 8, infantry 4, artillery 10 direct. Artillery can also fire **indirect** at anything a friendly squad can see within 16 cells, needing 5+ (6+ against armour).

**Spotting**: an enemy squad is visible within 6 cells with line of sight, or 3 cells if it is in cover, in a wadi, or dug in. A squad that fires is visible from further away for the rest of the round. You only see what your side has spotted.

## End of the battle and results

The battle ends after **6 rounds**, or when one side breaks or has nothing left. If neither side broke, the attacker wins by holding **2 of the 3 objectives** (a squad within one cell, with no enemy squad within one cell). Otherwise the defender wins.

On the campaign map:

- Every strength point lost comes off that formation's TOE, by weapon.
- Ammunition is drawn at one Ammo per two tokens fired after the first, and fuel at one Fuel per token used, from supply in reach.
- The loser's formations lose 3 cohesion.
- If the attacker wins, the defenders retreat two hexes, losing 10% for every hex they cannot retreat, and the attackers gain the usual victory cohesion. If the defender wins, it keeps the hex.
- The battle's full log goes into the combat report.

## Not built yet

- Air support and off-map artillery from the campaign layer firing at the start of each round.
- Broken-down and knocked-out tanks going to the repair pool (losses are removed for now).
- Running the book's result in the background so you can compare the two.
- Physical dice (GoDice) for your own shots.
