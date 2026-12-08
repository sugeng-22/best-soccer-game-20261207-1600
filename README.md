[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/sugeng-22/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/sugeng-22/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Harbor Cup Soccer

A complete 5-a-side football game that runs offline in a desktop browser from
static files — no build step, no network request, no library. You play the
**Sunset Strikers** (amber) against the **Harbor Rovers** (teal) in a
three-minute harbour derby: two 90-second halves, a half-time break, and a
full-time result screen.

## The match

- A marked pitch with penalty boxes, a centre circle and corner arcs, two
  goals with nets, and a crowd in the stands that jumps when a goal goes in.
- Five players a side — a keeper, two defenders, a midfielder and a forward —
  with the keeper guarding the line, defenders pressing the ball carrier, and
  forwards shooting when they get a sight of goal.
- Passing, shooting, tackling and stamina: sprinting with Shift is faster but
  drains stamina, and a tired player runs slower. A shot rises over the
  keeper; a pass travels to a teammate's run.
- The scoreboard shows the score, the match clock and the half. A goal brings
  a whistle, a crowd cheer, confetti and a GOAL! banner, then a kickoff to the
  team that conceded. At 03:00 the full-time whistle blows and the result
  screen shows the score, shots and passes — and your best win, kept in the
  browser for the next match.

## Controls

| Key / mouse | Action |
| --- | --- |
| WASD or arrow keys | Move the ringed player (auto-switches to the player nearest the ball) |
| Click the pitch | Run the controlled player to that spot |
| Space | Shoot at goal (aims slightly with your movement) |
| X | Pass to a teammate |
| C | Switch to the next-nearest player |
| Shift | Sprint (drains stamina) |
| P or Esc | Pause |
| M | Toggle the music |
| Enter / Space / click | Kick off, or start a rematch after full time |

A live demo match plays behind the title screen while you decide.

## How to run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser.

Screenshot scenes (deterministic, same seed gives the same frame):

- `?shot=start&seed=1` — the title screen over a live demo
- `?shot=play&seed=1` — mid-match play
- `?shot=goal&seed=1` — a goal celebration, confetti and all
- `?shot=end&seed=1` — the full-time screen after a whole match

`?seed=N` on its own fixes the match randomness for a normal game.

## Files

- `game/index.html` — the page, one canvas and a screen-reader status line
- `game/src/config.js` — every number that shapes the match
- `game/src/random.js` — the seeded random generator
- `game/src/audio.js` — WebAudio synthesis: kicks, whistles, cheers, music
- `game/src/input.js` — keyboard and mouse input
- `game/src/world.js` — match state, ball physics, the AI, goals and the clock
- `game/src/render.js` — everything drawn on the canvas
- `game/src/shots.js` — the deterministic screenshot scenes
- `game/src/main.js` — boot, the game loop and the four screens
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`
- `serve.ts` — a tiny static server for local play

## License

MIT — see `LICENSE`.
