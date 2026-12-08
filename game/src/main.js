// Harbor Cup Soccer: boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between four screens:
// title, play, paused and full time.
//
// ?seed=N fixes the match randomness. ?shot=start|play|goal|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__world exposes the live match
// for scripted playtesting.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_BOUNCE, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_HALFTIME, EVENT_KICK, EVENT_PASS, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed + 7));
const audio = createAudio();
window.__world = world;

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw);
    if (typeof record.label !== 'string') return null;
    return record;
  } catch {
    return null;
  }
}

function saveBest(record) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(record));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let clickTarget = null;
  // Shoot / pass / switch taps are queued by handleActions() once per frame
  // and spent by the next simulation step, so a quick tap is never lost.
  let pendingActions = 0;

  // Screen readers (and anyone watching the page's text) hear screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.startMusic();
    world.reset();
    clickTarget = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Sunset Strikers versus Harbor Rovers. Three minute match.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const home = world.state.score.home;
    const away = world.state.score.away;
    if (home > away) {
      const margin = home - away;
      if (!best || margin > best.margin) {
        best = { margin, home, away, label: `won ${home}-${away} vs Harbor Rovers` };
        saveBest(best);
      }
    }
    const result = home > away ? `Sunset Strikers win ${home} to ${away}.`
      : away > home ? `Harbor Rovers win ${away} to ${home}.`
      : `A ${home} all draw.`;
    announce(`Full time. ${result}`);
  }

  function playSounds(events) {
    if (events & EVENT_GOAL_HOME) {
      audio.whistle();
      audio.cheer();
    } else if (events & EVENT_GOAL_AWAY) {
      audio.whistle();
      audio.groan();
    }
    if (events & EVENT_HALFTIME) audio.whistle();
    if (events & EVENT_FULLTIME) audio.whistle(true);
    if (events & EVENT_KICK) audio.kick(1);
    else if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick(0.6);
    if (events & EVENT_BOUNCE) audio.bounce();
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        return;
      }
      if (screen === SCREEN_PLAY) clickTarget = click;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    pendingActions |= actions & (ACTION_SHOOT | ACTION_PASS | ACTION_SWITCH);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // A live demo plays behind the title, both teams on autopilot.
      world.step(STEP, { x: 0, y: 0, shoot: false, pass: false, sprint: false }, true);
      return;
    }
    const dir = input.direction();
    if (dir.fromKeys) clickTarget = null;
    // A click on the ball is a chase order, not a spot on the grass: while the
    // target sits near the ball it follows the ball, even across a switch of
    // the controlled player.
    if (clickTarget) {
      const ball = world.state.ball;
      if (Math.hypot(clickTarget.x - ball.x, clickTarget.y - ball.y) < 80) {
        clickTarget = { x: ball.x, y: ball.y };
      }
    }
    const actions = pendingActions;
    pendingActions = 0;
    if (actions & ACTION_SWITCH) world.switchControl();
    const humanInput = {
      x: dir.x,
      y: dir.y,
      shoot: !!(actions & ACTION_SHOOT),
      pass: !!(actions & ACTION_PASS),
      sprint: input.sprinting(),
      clickTarget,
    };
    const events = world.step(STEP, humanInput, false);
    playSounds(events);
    if (events & EVENT_FULLTIME) endGame();
    else if (events & EVENT_HALFTIME) announce(`Half time. ${world.state.score.home} to ${world.state.score.away}.`);
    else if (events & EVENT_GOAL_HOME) announce(`Goal for the Sunset Strikers. ${world.state.score.home} to ${world.state.score.away}.`);
    else if (events & EVENT_GOAL_AWAY) announce(`Goal for the Harbor Rovers. ${world.state.score.home} to ${world.state.score.away}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // M toggles the music; it is not part of the queued actions.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) {
      const on = audio.toggleMusic();
      announce(on ? 'Music on.' : 'Music off.');
    }
  });

  // Leaving the tab pauses a running game rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbor Cup Soccer. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
