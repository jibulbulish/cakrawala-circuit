[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jibulbulish/cakrawala-circuit/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jibulbulish/cakrawala-circuit/reward.svg)](https://make.fun)

# Cakrawala Circuit — a top-down circuit racing game

An original 2D circuit racer for make.fun's **best racing game** bounty. Four drivers, three
laps around a fictional circuit, no libraries, no network requests — plain canvas and ES
modules under `game/`, all art drawn in code.

## How to play

Serve it and open http://localhost:8080:

```
node serve.ts
```

- **Drive:** ↑ / W accelerate, ↓ / S brake and reverse, ← → / A D steer
- **Start:** Enter, Space, or click
- **Restart:** R — **Pause:** P or Esc — **Mute:** M

Beat Sari (#12), Bimo (#23) and Dewi (#44) over 3 laps. Corners reward braking early: the
racing line cuts the apex, the grass slows you down, and the wall scrubs your speed. The HUD
shows the lap, your live position (P1–P4), race time, best lap, a speedometer and a minimap.
Cross the checkered line after lap 3 for the results: finishing order, total and best lap
times, and every lap time.

## The circuit

Cakrawala Circuit is a closed loop with a long main straight, a hairpin, S-curves and a fast
sweeper, drawn with red/white kerbs on the bends, a grandstand, tyre walls, a sand trap and
tree-lined grass. The title screen shows the whole circuit; the camera follows your car
during the race.

## Sound

Synthesised WebAudio only — an engine hum that follows your speed, tyre noise when you drift
or scrape the wall, beeps for the start lights, and a short fanfare at the finish. No audio
files. Sound starts on your first key press or click.

## Screenshots

The three screenshots in `screenshots/` are real renders of this game's own code, taken in
headless Chrome at 1280×720 from the deterministic scenes in `shots.json`:

- `1-start.jpg` — `?shot=start&seed=1`: the grid and the countdown lights
- `2-play.jpg` — `?shot=play&seed=1`: mid-race on lap 2, full HUD
- `3-end.jpg` — `?shot=end&seed=1`: the finish and the results panel

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | The page: canvas, status line, one module script |
| `game/src/main.js` | Boot, the fixed-step loop, the five screens |
| `game/src/config.js` | Every tuning number, colour and driver |
| `game/src/track.js` | The spline circuit, its curvature, grid and scenery |
| `game/src/car.js` | Driving physics, the racing-line driver, collisions |
| `game/src/race.js` | Countdown, laps, checkpoints, timing, finishing order |
| `game/src/render.js` | The painted circuit, cars, HUD, minimap, screens |
| `game/src/audio.js` | Synthesised engine, skid and beep sounds |
| `game/src/input.js` | Keyboard and pointer input |
| `game/src/random.js` | Seeded random numbers (repeatable scenes) |
| `game/src/shots.js` | The deterministic screenshot scenes |

## Handing it in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored `vendor/makefun-game.ts` library.

## License

MIT — see `LICENSE`.
