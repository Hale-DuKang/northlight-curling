# Northlight Curling

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Hale-DuKang/northlight-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Hale-DuKang/northlight-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete championship curling match in the browser: eight ends, eight
stones a side, the five-rock free-guard-zone rule, hammer to the team scored
against, and an extra end if the scores finish level. You throw Ember red
against an AI skip who reads the house and calls draws, guards, freezes and
takeouts out loud — and you can answer with skip's calls of your own, solved
against the real physics, while a live house-cam inset keeps the button in
close-up.

![Cover](screenshots/1-cover.jpg)

## Play

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network requests, no external assets — ice, stones, sound
and aurora are all drawn and synthesized in code.

## Controls

- **1–4 or click a chip** — skip's call: draw, guard, freeze or takeout,
  dialled in by the same solver the AI uses; fine-tune freely afterwards
- **Mouse** — aim; the dotted line is the true predicted path, curl included
- **Mouse wheel / W / S** — set weight (guard, draw, hit & roll, takeout)
- **Q / E** — choose the handle: in-turn bends up-sheet, out-turn down-sheet
- **Click / Enter** — release the stone
- **Hold Space or mouse** — sweep: less friction, straighter line
- **H** help · **P** pause · **T** last-shot path · **M** mute · **R** restart
- **1 / 2 / 3** on the title screen — Club, Provincial or World difficulty
- **L** on the title screen — championship (8 ends) or quick match (4 ends)

## How it plays

Stones slide, curl late as they slow, and collide with real momentum, so
guards protect, freezes lock a point in, and takeouts clear the house.
Sweeping visibly bends the line back and carries the stone farther, leaving
a polished brush trail down the sheet. Only the team closest to the button
scores, one point per stone inside the opponent's best; a blank end keeps
the hammer where it is. Until four stones have been delivered, the five-rock
rule protects opponent guards in the free guard zone — knock one out and it
is replaced, your stone removed. Shot-making percentage and takeout tallies
for both skips are tracked end by end, and level scores after the last end
go to an extra end.

## Layout

- `game/src/config.js` — sheet geometry, teams, match format, physics
- `game/src/physics.js` — sliding, curl, sweeping, collisions, prediction
- `game/src/scoring.js` — house counting and end scoring
- `game/src/rules.js` — five-rock free-guard rule, hammer, extra end
- `game/src/ai.js` — both skips' calls, solved against the real physics
- `game/src/render.js` — ice, house, house cam, call chips, scoreboard
- `game/src/audio.js` — synthesized rink sound (WebAudio, no files)
- `game/src/main.js` — match flow, input, showcase states for screenshots
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Entered in the make.fun [best curling game bounty](https://make.fun/bounty/best-curling-game-20261228-2125).
MIT licensed — see `LICENSE`.
