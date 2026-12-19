# ✈ Sablewing Archipelago

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/airdropmenn-max/sablewing-archipelago-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/airdropmenn-max/sablewing-archipelago-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete, original small-plane flight game that plays offline in a desktop
browser from its own static files. Built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

![Chase view over Sable Cay, ring ahead](screenshots/1-cover.jpg)

## The sorties

You fly the Sablewing, a cream-and-red bush plane, over a seven-island
archipelago: a snow-capped volcano, palm atoll, twin peaks, a lighthouse,
wind turbines, sailboats and a village — all drawn from one heightfield, so
the ground you see is the ground you can hit.

1. **Dawn Ring Run** — thread 8 rings around the islands, then land home.
2. **Cargo for Palm Atoll** — carry the mail crate east, drop it low over the
   orange zone (X), then fly back and land on what fuel you saved.
3. **Dusk Landing Check** — a long final for runway 36: gear, flaps, PAPI
   lights, and a touchdown grade from S to D.

Bank to turn and mind your speed in the turn: hard banking bleeds lift, flaps
and gear add drag, a slow wing stalls and drops its nose, fuel burns with
throttle, and damage (belly scrapes, heavy arrivals, bent gear) follows you
home. Chase and cockpit cameras (C), the cockpit with five lit instruments,
procedural WebAudio engine/wind/chimes, pause, help and a scored debrief.

## Controls

| Input | Does |
| --- | --- |
| Mouse move | steer pitch and roll |
| W / S or wheel | throttle |
| Arrows / A D, Q / E | pitch, roll, rudder |
| F / G / B | flaps / gear / air brake |
| X | drop cargo |
| C | chase / cockpit camera |
| 1 2 3 | choose mission |
| P, H, R, M | pause, help, restart, mute |

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or simply open game/index.html in desktop Chrome — no network needed.
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Layout

`game/src/` is split one job per file: `config` (constants), `terrain`
(islands, heightfield, scenery), `flight-model` (how she flies), `missions`
(sorties and scoring), `input`, `audio` (all synthesised), `render-world`
(perspective archipelago), `aircraft` (the plane and its instruments), `hud`
(compass, gauges, mission card) and `main` (the loop). `vendor/makefun-game.ts`
is the kit library, unchanged; `main.ts` copies `game/` and `screenshots/` to
the output and writes `dossier.json`.

MIT licensed — see [LICENSE](LICENSE).
