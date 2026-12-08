// Harbor Cup Soccer: the match itself. One world holds both teams, the ball, the
// clock and the score, and advances in fixed steps. The human controls the
// Sunset Strikers player nearest the ball; every other player, both keepers
// included, is driven by the small AI in this file.
//
// Events come back as a bitmask so the main loop can play the matching sound
// and announce the moment without the world knowing about audio at all.
import {
  BALL, FORMATION, GOAL, GOAL_LINE_LEFT, GOAL_LINE_RIGHT, HALF_SECONDS,
  MATCH_SECONDS, PITCH, PLAYER, STEP, TEAM_AWAY, TEAM_HOME,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_GOAL_HOME = 4;
export const EVENT_GOAL_AWAY = 8;
export const EVENT_TACKLE = 16;
export const EVENT_BOUNCE = 32;
export const EVENT_HALFTIME = 64;
export const EVENT_FULLTIME = 128;
export const EVENT_SAVE = 256;

const GOAL_PAUSE = 2.8;
const HALFTIME_PAUSE = 3.2;
const SHOOT_RANGE = 260;
const KEEPER_RANGE = 150;
const SAVE_HEIGHT = 55;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a formation spot sits on the pitch for the team attacking `sign`. */
function formationSpot(team, spot) {
  const fromLeft = team.attackSign === 1 ? spot.x : 1 - spot.x;
  return {
    x: PITCH.left + fromLeft * PITCH.width,
    y: PITCH.top + spot.y * PITCH.height,
  };
}

function makePlayer(team, spot) {
  const at = formationSpot(team, spot);
  return {
    team: team.key,
    role: spot.role,
    number: spot.number,
    x: at.x,
    y: at.y,
    homeX: at.x,
    homeY: at.y,
    vx: 0,
    vy: 0,
    facingX: team.attackSign,
    facingY: 0,
    stamina: PLAYER.staminaMax,
    tackleTimer: 0,
    targetX: at.x,
    targetY: at.y,
  };
}

/** A simple steering input for an AI player: run toward a point, shoot or pass. */
function steer(player, tx, ty, shoot, pass) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return { x: 0, y: 0, shoot: !!shoot, pass: !!pass, sprint: false };
  return { x: dx / length, y: dy / length, shoot: !!shoot, pass: !!pass, sprint: length > 200 };
}

export function createWorld(random) {
  const state = {
    phase: 'play',
    phaseTimer: 0,
    clock: 0,
    half: 1,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH.centreX, y: PITCH.centreY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, looseTimer: 0 },
    controlled: 4,
    controlHold: 0,
    banner: null,
    confetti: [],
    crowdExcite: 0,
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    lastScorer: null,
    kickoffTeam: 'home',
  };

  function setupKickoff(kickoffTeam) {
    state.players = [];
    for (const spot of FORMATION) state.players.push(makePlayer(TEAM_HOME, spot));
    for (const spot of FORMATION) state.players.push(makePlayer(TEAM_AWAY, spot));
    state.ball.x = PITCH.centreX;
    state.ball.y = PITCH.centreY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.looseTimer = 0;
    const kicker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    state.ball.owner = kicker;
    state.ball.x = kicker.x + (kickoffTeam === 'home' ? -BALL.controlRadius : BALL.controlRadius);
    state.kickoffTeam = kickoffTeam;
    state.controlled = nearestOutfieldIndex('home');
    state.banner = null;
  }

  function reset() {
    state.phase = 'play';
    state.phaseTimer = 0;
    state.clock = 0;
    state.half = 1;
    state.score = { home: 0, away: 0 };
    state.confetti = [];
    state.crowdExcite = 0;
    state.shots = { home: 0, away: 0 };
    state.passes = { home: 0, away: 0 };
    state.lastScorer = null;
    setupKickoff('home');
  }

  function nearestOutfieldIndex(teamKey) {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.team !== teamKey || p.role === 'GK') continue;
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best === -1 ? 0 : best;
  }

  function goalTarget(teamKey) {
    return teamKey === 'home'
      ? { x: GOAL_LINE_RIGHT, y: PITCH.centreY }
      : { x: GOAL_LINE_LEFT, y: PITCH.centreY };
  }

  function shootBall(player, aimY) {
    const target = goalTarget(player.team);
    const dx = target.x - state.ball.x;
    const dy = (aimY ?? target.y) - state.ball.y;
    const length = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / length) * BALL.shootSpeed;
    state.ball.vy = (dy / length) * BALL.shootSpeed;
    state.ball.vz = BALL.shootRise;
    state.ball.owner = null;
    state.ball.looseTimer = 0.05;
    state.shots[player.team] += 1;
    player.facingX = dx / length;
    player.facingY = dy / length;
    return EVENT_KICK;
  }

  function passBall(player, moveDir) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > 620) continue;
      const forward = moveDir ? (dx * moveDir.x + dy * moveDir.y) / d : 0;
      const towardGoal = (goalTarget(player.team).x - player.x) * dx > 0 ? 0.5 : 0;
      const score = forward * 1.2 + towardGoal - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return EVENT_NONE;
    const dx = best.x - state.ball.x;
    const dy = best.y - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const lead = 0.18;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    const txd = tx - state.ball.x;
    const tyd = ty - state.ball.y;
    const tl = Math.hypot(txd, tyd) || 1;
    state.ball.vx = (txd / tl) * BALL.passSpeed;
    state.ball.vy = (tyd / tl) * BALL.passSpeed;
    state.ball.vz = 0;
    state.ball.owner = null;
    state.ball.looseTimer = 0.18;
    state.passes[player.team] += 1;
    player.facingX = dx / d;
    player.facingY = dy / d;
    return EVENT_PASS;
  }

  function spawnConfetti(x, y) {
    const colours = ['#f59e0b', '#14b8a6', '#f8fafc', '#facc15', '#f472b6'];
    for (let i = 0; i < 130; i += 1) {
      state.confetti.push({
        x,
        y: y + random.range(-30, 30),
        vx: random.range(-260, 260),
        vy: random.range(-320, -40),
        colour: random.pick(colours),
        size: random.range(3, 7),
        life: random.range(1.2, 2.4),
      });
    }
  }

  function celebrate(teamKey) {
    const team = teamKey === 'home' ? TEAM_HOME : TEAM_AWAY;
    state.score[teamKey] += 1;
    state.lastScorer = teamKey;
    state.phase = 'goal';
    state.phaseTimer = GOAL_PAUSE;
    state.crowdExcite = 1;
    state.banner = { text: 'GOAL!', sub: `${team.name} score — ${state.score.home} : ${state.score.away}`, timer: GOAL_PAUSE };
    const gx = teamKey === 'home' ? GOAL_LINE_RIGHT : GOAL_LINE_LEFT;
    spawnConfetti(gx, PITCH.centreY);
    return teamKey === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function movePlayer(player, input, dt) {
    const sprinting = input.sprint && player.stamina > 1;
    let speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (input.boost) speed *= input.boost;
    if (state.ball.owner === player) speed *= PLAYER.dribblePenalty;
    if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    const mx = input.x * speed * dt;
    const my = input.y * speed * dt;
    // A player carrying the ball cannot walk it behind the goal line: the
    // line stops the carrier, who must shoot or pass from there.
    const owner = state.ball.owner === player;
    const minX = owner ? GOAL_LINE_LEFT : PITCH.left - 26;
    const maxX = owner ? GOAL_LINE_RIGHT : PITCH.right + 26;
    player.x = clamp(player.x + mx, minX, maxX);
    player.y = clamp(player.y + my, PITCH.top - 6, PITCH.bottom + 6);
    player.vx = input.x * speed;
    player.vy = input.y * speed;
    if (input.x !== 0 || input.y !== 0) {
      const length = Math.hypot(input.x, input.y);
      player.facingX = input.x / length;
      player.facingY = input.y / length;
    }
  }

  /** The AI brain for one outfield player or keeper. Returns a steering input.
   *  Chances are per second (dt-scaled), so the brain behaves the same at any
   *  step size: a keeper dives at a loose ball heading for his goal, a forward
   *  shoots once he has a sight of it, and a pressed carrier passes. */
  function aiInput(player, dt) {
    const ball = state.ball;
    const ownGoal = player.team === 'home' ? GOAL_LINE_LEFT : GOAL_LINE_RIGHT;
    const attackGoal = goalTarget(player.team);
    const ballDistance = distance(player.x, player.y, ball.x, ball.y);
    const myTeamHasBall = ball.owner && ball.owner.team === player.team;
    const oppHasBall = ball.owner && ball.owner.team !== player.team;

    if (player.role === 'GK') {
      // A keeper who catches the ball clears it upfield after a beat.
      if (ball.owner === player) {
        if (random.next() < 2.5 * dt) return steer(player, attackGoal.x, attackGoal.y, false, true);
        return steer(player, player.homeX, player.homeY, false, false);
      }
      // Step off the line to cut the shooting angle, staying goal-side of the
      // carrier: a shot from close in must then beat a keeper in its lane.
      if (ball.owner && ball.owner.team !== player.team) {
        const distToGoal = Math.abs(ball.x - ownGoal);
        const inMouthY = ball.y > GOAL.mouthTop - 60 && ball.y < GOAL.mouthBottom + 60;
        if (distToGoal < 200 && inMouthY) {
          const advance = 65;
          const gx = ownGoal + (player.team === 'home' ? advance : -advance);
          const gy = clamp(ball.y, GOAL.mouthTop + 15, GOAL.mouthBottom - 15);
          const cutAngle = steer(player, gx, gy, false, false);
          return { ...cutAngle, sprint: true, boost: 1.15 };
        }
      }
      // Dive: a loose ball flying at my goal gets an intercept run at full pace.
      // The keeper reacts to where the ball is, not a perfect read of where it
      // will cross, so a well-placed shot to the far corner can beat him.
      if (ball.owner === null && ball.vx !== 0) {
        const headingHome = player.team === 'home' ? ball.vx < 0 : ball.vx > 0;
        const timeToLine = headingHome ? (ownGoal - ball.x) / ball.vx : Infinity;
        if (headingHome && timeToLine > 0 && timeToLine < 0.9) {
          const dive = steer(player, ownGoal + (player.team === 'home' ? 22 : -22), ball.y, false, false);
          return { ...dive, sprint: true, boost: 0.75 };
        }
      }
      const danger = ball.x > PITCH.right - 320 && player.team === 'home'
        ? 1 : ball.x < PITCH.left + 320 && player.team === 'away' ? 1 : 0;
      const guardX = ownGoal + (player.team === 'home' ? 26 : -26);
      const guardY = clamp(ball.y, GOAL.mouthTop + 20, GOAL.mouthBottom - 20);
      if (ball.owner === null && ballDistance < KEEPER_RANGE) {
        return steer(player, ball.x, ball.y, false, false);
      }
      // Edge off the line toward midfield as the ball moves away, the same
      // distance either way, and never more than a step or two.
      const midSign = player.team === 'home' ? 1 : -1;
      const drift = Math.min(Math.abs(ball.x - ownGoal) * 0.08, 40);
      const tx = guardX + drift * midSign * (danger ? 1 : 0.4);
      return steer(player, tx, guardY, false, false);
    }

    if (ball.owner === player) {
      const goalDistance = distance(ball.x, ball.y, attackGoal.x, attackGoal.y);
      const nearestOpp = nearestOpponent(player);
      const pressured = nearestOpp && distance(player.x, player.y, nearestOpp.x, nearestOpp.y) < 46;
      if (goalDistance < SHOOT_RANGE && Math.abs(ball.y - PITCH.centreY) < 260) {
        if (random.next() < 1.2 * dt) return steer(player, attackGoal.x, attackGoal.y, true, false);
      }
      if (pressured && random.next() < 2.2 * dt) return steer(player, attackGoal.x, attackGoal.y, false, true);
      const laneY = clamp(ball.y + (random.next() - 0.5) * 40, PITCH.top + 30, PITCH.bottom - 30);
      return steer(player, attackGoal.x, laneY, false, false);
    }

    if (myTeamHasBall) {
      const supportX = clamp(player.homeX + (attackGoal.x - player.homeX) * 0.35, PITCH.left + 40, PITCH.right - 40);
      const supportY = clamp(player.homeY + (ball.y - player.homeY) * 0.3, PITCH.top + 30, PITCH.bottom - 30);
      return steer(player, supportX, supportY, false, false);
    }

    if (oppHasBall || ball.owner === null) {
      const chasers = state.players
        .filter((p) => p.team === player.team && p.role !== 'GK')
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
      if (chasers[0] === player || chasers[1] === player) {
        return steer(player, ball.x, ball.y, false, false);
      }
      const markX = clamp(player.homeX + (ball.x - player.homeX) * 0.25, PITCH.left + 30, PITCH.right - 30);
      const markY = clamp(player.homeY + (ball.y - player.homeY) * 0.3, PITCH.top + 30, PITCH.bottom - 30);
      return steer(player, markX, markY, false, false);
    }
    return steer(player, player.homeX, player.homeY, false, false);
  }

  function nearestOpponent(player) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of state.players) {
      if (other.team === player.team) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = other;
      }
    }
    return best;
  }

  function updateBall(dt) {
    const ball = state.ball;
    let events = EVENT_NONE;
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.facingX * (PLAYER.radius + BALL.radius + 2);
      ball.y = owner.y + owner.facingY * (PLAYER.radius + BALL.radius + 2);
      // The dribbled ball never sits past the goal line: a carrier at the line
      // holds the ball on it, and must beat the keeper from there.
      ball.x = clamp(ball.x, GOAL_LINE_LEFT, GOAL_LINE_RIGHT);
      ball.y = clamp(ball.y, PITCH.top + BALL.radius, PITCH.bottom - BALL.radius);
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= 640 * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 70) {
          ball.vz = -ball.vz * 0.45;
          events |= EVENT_BOUNCE;
        } else ball.vz = 0;
      }
    }
    const decay = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= decay;
    ball.vy *= decay;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Top and bottom walls always bounce the ball back in.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
      events |= EVENT_BOUNCE;
    }
    if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
      events |= EVENT_BOUNCE;
    }
    // The goal lines: inside the mouth and under the bar is a goal; anywhere
    // else the ball bounces off the frame or the net behind it.
    const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;
    if (ball.x < GOAL_LINE_LEFT - BALL.radius) {
      if (inMouth && ball.z < GOAL.crossbarZ) return events | celebrate('away');
      if (inMouth && ball.z >= GOAL.crossbarZ) {
        ball.x = GOAL_LINE_LEFT - BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.35;
        ball.vz = -Math.abs(ball.vz) * 0.5;
        events |= EVENT_BOUNCE;
      } else {
        ball.x = GOAL_LINE_LEFT - BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.55;
        events |= EVENT_BOUNCE;
      }
    }
    if (ball.x > GOAL_LINE_RIGHT + BALL.radius) {
      if (inMouth && ball.z < GOAL.crossbarZ) return events | celebrate('home');
      if (inMouth && ball.z >= GOAL.crossbarZ) {
        ball.x = GOAL_LINE_RIGHT + BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.35;
        ball.vz = -Math.abs(ball.vz) * 0.5;
        events |= EVENT_BOUNCE;
      } else {
        ball.x = GOAL_LINE_RIGHT + BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.55;
        events |= EVENT_BOUNCE;
      }
    }
    // A loose ball is picked up by the nearest player close enough to control
    // it — nearest first, so no side wins a race by standing earlier in a list.
    if (ball.looseTimer > 0) ball.looseTimer -= dt;
    else if (ball.z < SAVE_HEIGHT) {
      let best = null;
      let bestDistance = BALL.controlRadius;
      for (const player of state.players) {
        const d = distance(player.x, player.y, ball.x, ball.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = player;
        }
      }
      if (best) {
        ball.owner = best;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
      }
    }
    return events;
  }

  function updateTackles(dt) {
    let events = EVENT_NONE;
    const owner = state.ball.owner;
    if (!owner) return events;
    for (const player of state.players) {
      player.tackleTimer = Math.max(0, player.tackleTimer - dt);
      if (player.team === owner.team || player.tackleTimer > 0) continue;
      if (distance(player.x, player.y, owner.x, owner.y) < PLAYER.radius + BALL.radius + 10) {
        if (random.next() < 2.2 * dt) {
          // The ball is knocked loose toward the tackler's side, with room to
          // run onto it: a tackle wins the ball, it does not hand it back.
          const dx = player.x - owner.x;
          const dy = player.y - owner.y;
          const length = Math.hypot(dx, dy) || 1;
          state.ball.owner = null;
          state.ball.vx = (dx / length) * 300;
          state.ball.vy = (dy / length) * 300;
          state.ball.looseTimer = 0.3;
          player.tackleTimer = PLAYER.tackleCooldown;
          events |= EVENT_TACKLE;
          break;
        }
      }
    }
    return events;
  }

  // Confetti falls off the bottom of the 720-pixel canvas.
  const CANVAS_BOTTOM = 720;

  function updateConfetti(dt) {
    for (const piece of state.confetti) {
      piece.vy += 500 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.life -= dt;
    }
    state.confetti = state.confetti.filter((p) => p.life > 0 && p.y < CANVAS_BOTTOM);
  }

  function updateControlled() {
    if (state.controlHold > 0) {
      state.controlHold -= STEP;
      return;
    }
    const owner = state.ball.owner;
    if (owner && owner.team === 'home' && owner.role !== 'GK') {
      state.controlled = state.players.indexOf(owner);
      return;
    }
    const nearest = nearestOutfieldIndex('home');
    const current = state.players[state.controlled];
    if (current && current.role !== 'GK') {
      const currentDistance = distance(current.x, current.y, state.ball.x, state.ball.y);
      const nearestDistance = distance(state.players[nearest].x, state.players[nearest].y, state.ball.x, state.ball.y);
      if (nearestDistance < currentDistance - 30) state.controlled = nearest;
    } else {
      state.controlled = nearest;
    }
  }

  /** Hand control to the next-nearest home outfield player (the C key). The
   *  automatic switcher leaves the choice alone for a few seconds after. */
  function switchControl() {
    const outfield = state.players
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.team === 'home' && p.role !== 'GK')
      .sort((a, b) => distance(a.p.x, a.p.y, state.ball.x, state.ball.y) - distance(b.p.x, b.p.y, state.ball.x, state.ball.y));
    if (outfield.length < 2) return;
    const current = outfield.findIndex(({ i }) => i === state.controlled);
    const next = outfield[(current + 1) % outfield.length];
    state.controlled = next.i;
    state.controlHold = 3;
  }

  /** The autopilot used by the title-screen demo and by the screenshot scenes:
   *  chase the ball, dribble at goal, shoot in range, pass when pressed. */
  function autopilotInput(player, dt) {
    const input = aiInput(player, dt);
    const ball = state.ball;
    if (ball.owner === player) {
      const target = goalTarget(player.team);
      const goalDistance = distance(ball.x, ball.y, target.x, target.y);
      if (goalDistance < 260 && random.next() < 3.0 * dt) return { x: input.x, y: input.y, shoot: true, pass: false, sprint: true };
      return { ...input, sprint: true };
    }
    return input;
  }

  function step(dt, humanInput, attract) {
    let events = EVENT_NONE;
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.25);
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }
    updateConfetti(dt);

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const conceded = state.lastScorer === 'home' ? 'away' : 'home';
        setupKickoff(conceded);
        state.phase = 'play';
      }
      return events;
    }
    if (state.phase === 'halftime') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        setupKickoff('away');
        state.phase = 'play';
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;

    state.clock += dt;
    if (state.clock >= HALF_SECONDS && state.half === 1) {
      state.half = 2;
      state.phase = 'halftime';
      state.phaseTimer = HALFTIME_PAUSE;
      state.banner = { text: 'HALF TIME', sub: `${TEAM_HOME.short} ${state.score.home} : ${state.score.away} ${TEAM_AWAY.short}`, timer: HALFTIME_PAUSE };
      return events | EVENT_HALFTIME;
    }
    if (state.clock >= MATCH_SECONDS) {
      state.clock = MATCH_SECONDS;
      state.phase = 'fulltime';
      state.banner = null;
      return events | EVENT_FULLTIME;
    }

    updateControlled();
    for (let i = 0; i < state.players.length; i += 1) {
      const player = state.players[i];
      let input;
      if (i === state.controlled && player.team === 'home' && !attract) {
        input = humanInput || { x: 0, y: 0, shoot: false, pass: false, sprint: false };
        if (input.clickTarget) {
          const dx = input.clickTarget.x - player.x;
          const dy = input.clickTarget.y - player.y;
          const length = Math.hypot(dx, dy);
          if (length > 14) input = { ...input, x: dx / length, y: dy / length };
          else input = { ...input, x: 0, y: 0 };
        }
      } else {
        input = autopilotInput(player, dt);
      }
      if (state.ball.owner === player) {
        if (input.shoot) events |= shootBall(player, player.y + input.y * 160);
        else if (input.pass) events |= passBall(player, { x: input.x, y: input.y });
      }
      movePlayer(player, input, dt);
    }
    events |= updateTackles(dt);
    events |= updateBall(dt);
    return events;
  }

  reset();

  return {
    state,
    reset,
    setupKickoff,
    step,
    autopilotInput,
    nearestOutfieldIndex,
    switchControl,
    /** Test hook: move the match clock (used by the scripted playtest). */
    debugSetClock(seconds) {
      state.clock = seconds;
      if (seconds < HALF_SECONDS) state.half = 1;
      else state.half = 2;
    },
  };
}
