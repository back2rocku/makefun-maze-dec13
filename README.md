# Lanterndeep

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/back2rocku/makefun-maze-dec13/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/back2rocku/makefun-maze-dec13/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game about carrying a lantern through three flooded mazes: procedurally generated labyrinths with loops, a lantern radius that reveals the dark, a minimap that fills as you explore, a glowing exit (locked behind a brass key on deeper levels), drowned gems to gather, patrolling shades that cost hearts, and every run timed and step-counted. Entry for make.fun's "Make the best maze game" bounty.

## Play it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Move with WASD or arrow keys, sprint with Shift, pause with P, mute with M.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
