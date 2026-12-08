// The screenshot scenes behind ?shot=start|play|goal|end. Each one stages a real
// moment of the match: the title screen over a live demo, mid-match play, a
// goal celebration with confetti, and the full-time screen after a whole
// simulated match. The same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { x: 0, y: 0, shoot: false, pass: false, sprint: false };
const DEMO_SECONDS = 2.5;
const PLAY_SECONDS = 25;
const SAMPLE = STEP;

/** Step the world in attract mode (both teams on autopilot) for `seconds`. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) world.step(SAMPLE, IDLE, true);
}

/** Step until no goal banner is showing (at most `seconds`), so the frame is
 *  plain open play rather than a celebration. */
function waitForOpenPlay(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (!world.state.banner) return;
    world.step(SAMPLE, IDLE, true);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Names other than play, goal or end are the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // A genuine mid-match frame: a fixed stretch of open play, then wait out
    // any goal celebration so the clock is running and the pitch is live.
    simulate(world, PLAY_SECONDS);
    waitForOpenPlay(world, 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Stage a real shot: the home forward takes the ball near the far corner
    // and drives it low past the keeper, then the celebration plays out. The
    // aim sits a little inside the post: the goal is only counted once the
    // ball's centre is a radius past the line, and a diagonal shot has
    // travelled further down by then.
    const state = world.state;
    const forward = state.players[4];
    forward.x = 1080;
    forward.y = 310;
    forward.facingX = 1;
    forward.facingY = 0;
    state.ball.owner = forward;
    state.ball.x = forward.x + 26;
    state.ball.y = forward.y;
    state.controlled = 4;
    world.step(SAMPLE, { x: 1, y: 0.9, shoot: true, pass: false, sprint: false }, false);
    for (let i = 0; i < 2.5 / SAMPLE; i += 1) {
      const events = world.step(SAMPLE, IDLE, true);
      if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) break;
    }
    simulate(world, 0.7);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A whole match on autopilot, both sides pressing and shooting, until the
    // full-time whistle. Three minutes at 60 steps a second is quick; the
    // bound is generous so goal pauses can never stall it.
    for (let i = 0; i < 1200 / SAMPLE; i += 1) {
      const events = world.step(SAMPLE, IDLE, true);
      if (events & EVENT_FULLTIME) break;
    }
    return { screen: SCREEN_OVER };
  }
  simulate(world, DEMO_SECONDS);
  return { screen: SCREEN_TITLE };
}
