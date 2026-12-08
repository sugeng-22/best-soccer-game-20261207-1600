// Harbor Cup Soccer: everything the eye sees, drawn on one canvas. The pitch
// has mown stripes and marked areas, the stands hold a seeded crowd that jumps
// when a goal goes in, players are numbered discs with shadows, and the HUD
// carries the scoreboard, the clock and the stamina of the player you control.
import {
  BALL, CANVAS_HEIGHT, CANVAS_WIDTH, CROWD_DOTS, GOAL, GOAL_LINE_LEFT,
  GOAL_LINE_RIGHT, HALF_SECONDS, MATCH_SECONDS, PITCH, PLAYER, TEAM_AWAY, TEAM_HOME,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLOURS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#a78bfa'];

function formatClock(seconds) {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

export function createRenderer(canvas, random) {
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');

  // The crowd is fixed for the life of the page: one dot per seat, with a
  // colour, a seat and a personal bounce phase.
  const crowd = [];
  for (let i = 0; i < CROWD_DOTS; i += 1) {
    const side = random.next();
    let x;
    let y;
    if (side < 0.42) {
      x = random.range(8, CANVAS_WIDTH - 8);
      y = random.range(74, 102);
    } else if (side < 0.84) {
      x = random.range(8, CANVAS_WIDTH - 8);
      y = random.range(668, 712);
    } else if (side < 0.92) {
      x = random.range(6, 48);
      y = random.range(120, 650);
    } else {
      x = random.range(1232, 1274);
      y = random.range(120, 650);
    }
    crowd.push({ x, y, colour: random.pick(CROWD_COLOURS), phase: random.range(0, Math.PI * 2) });
  }

  function drawCrowd(state, now) {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 66, CANVAS_WIDTH, 44);
    ctx.fillRect(0, 664, CANVAS_WIDTH, 56);
    ctx.fillRect(0, 110, 52, 550);
    ctx.fillRect(1228, 110, 52, 550);
    for (const dot of crowd) {
      const bounce = state.crowdExcite > 0 ? Math.abs(Math.sin(now / 160 + dot.phase)) * 7 * state.crowdExcite : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#22a355' : '#1d8f4a';
      ctx.fillRect(PITCH.left + (i * PITCH.width) / stripes, PITCH.top, PITCH.width / stripes, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.centreX, PITCH.top);
    ctx.lineTo(PITCH.centreX, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.centreX, PITCH.centreY, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.centreX, PITCH.centreY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const sign of [1, -1]) {
      const boxX = sign === 1 ? PITCH.left : PITCH.right - 168;
      ctx.strokeRect(boxX, PITCH.centreY - 132, 168, 264);
      const sixX = sign === 1 ? PITCH.left : PITCH.right - 68;
      ctx.strokeRect(sixX, PITCH.centreY - 78, 68, 156);
      ctx.beginPath();
      ctx.arc(sign === 1 ? PITCH.left + 118 : PITCH.right - 118, PITCH.centreY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const arcX = sign === 1 ? PITCH.left + 168 : PITCH.right - 168;
      ctx.arc(arcX, PITCH.centreY, 62, sign === 1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, sign === 1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const [lineX, sign] of [[GOAL_LINE_LEFT, -1], [GOAL_LINE_RIGHT, 1]]) {
      const netX = lineX + sign * GOAL.depth;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(Math.min(lineX, netX), GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let x = Math.min(lineX, netX); x <= Math.max(lineX, netX); x += 8) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL.mouthTop);
        ctx.lineTo(x, GOAL.mouthBottom);
        ctx.stroke();
      }
      for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 10) {
        ctx.beginPath();
        ctx.moveTo(Math.min(lineX, netX), y);
        ctx.lineTo(Math.max(lineX, netX), y);
        ctx.stroke();
      }
      // Frame.
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(netX, GOAL.mouthTop);
      ctx.lineTo(lineX, GOAL.mouthTop);
      ctx.lineTo(lineX, GOAL.mouthBottom);
      ctx.lineTo(netX, GOAL.mouthBottom);
      ctx.stroke();
    }
  }

  function drawPlayer(player, isControlled, now) {
    const team = player.team === 'home' ? TEAM_HOME : TEAM_AWAY;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + PLAYER.radius * 0.8, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring for the player you drive.
    if (isControlled) {
      const pulse = 3 + Math.sin(now / 240) * 1.5;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 6 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER.radius - 18);
      ctx.lineTo(player.x - 7, player.y - PLAYER.radius - 28);
      ctx.lineTo(player.x + 7, player.y - PLAYER.radius - 28);
      ctx.closePath();
      ctx.fill();
    }
    // Kit disc with trim ring and number.
    ctx.fillStyle = team.jersey;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = team.shorts === '#f8fafc' ? '#0f172a' : '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x + player.facingX * PLAYER.radius * 0.6, player.y + player.facingY * PLAYER.radius * 0.6);
    ctx.lineTo(player.x + player.facingX * (PLAYER.radius + 6), player.y + player.facingY * (PLAYER.radius + 6));
    ctx.stroke();
  }

  function drawBall(ball) {
    const shadowScale = 1 - Math.min(ball.z, 120) / 300;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL.radius * 0.7, BALL.radius * shadowScale, BALL.radius * 0.45 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - ball.z * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ball.x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    for (const [ox, oy] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) {
      ctx.beginPath();
      ctx.arc(ball.x + ox, y + oy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      ctx.fillStyle = piece.colour;
      ctx.fillRect(piece.x - piece.size / 2, piece.y - piece.size / 2, piece.size, piece.size * 0.6);
    }
  }

  function drawScoreboard(state) {
    const halfLabel = state.half === 1 ? '1st HALF' : '2nd HALF';
    const clockText = state.phase === 'fulltime' ? 'FULL TIME' : formatClock(state.clock);
    ctx.fillStyle = 'rgba(2,6,23,0.88)';
    roundRect(ctx, CANVAS_WIDTH / 2 - 250, 8, 500, 60, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(TEAM_HOME.short, CANVAS_WIDTH / 2 - 168, 30);
    ctx.fillStyle = '#14b8a6';
    ctx.fillText(TEAM_AWAY.short, CANVAS_WIDTH / 2 + 168, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, CANVAS_WIDTH / 2, 30);
    // Team names at the bar's edges, small.
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.textAlign = 'right';
    ctx.fillText(TEAM_HOME.name, CANVAS_WIDTH / 2 - 262, 30);
    ctx.fillStyle = '#5eead4';
    ctx.textAlign = 'left';
    ctx.fillText(TEAM_AWAY.name, CANVAS_WIDTH / 2 + 262, 30);
    // Clock and half on the bar's lower line.
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.fillText(`${clockText}   •   ${halfLabel}`, CANVAS_WIDTH / 2, 54);
  }

  function drawStamina(state) {
    const player = state.players[state.controlled];
    if (!player) return;
    const x = 60;
    const y = 676;
    ctx.fillStyle = 'rgba(2,6,23,0.7)';
    roundRect(ctx, x - 8, y - 8, 240, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA', x, y + 7);
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, x + 66, y, 158, 12, 6);
    ctx.fill();
    const fraction = player.stamina / 100;
    ctx.fillStyle = fraction > 0.5 ? '#22c55e' : fraction > 0.25 ? '#f59e0b' : '#ef4444';
    roundRect(ctx, x + 66, y, Math.max(8, 158 * fraction), 12, 6);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('Shift = sprint', x + 66, y + 24);
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(226,232,240,0.85)';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / Arrows move  •  Space shoot  •  X pass  •  C switch  •  P pause  •  M music', CANVAS_WIDTH - 60, 690);
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const banner = state.banner;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scale = banner.text === 'GOAL!' ? 1 + 0.12 * Math.sin(performance.now() / 90) : 1;
    ctx.save();
    ctx.translate(CANVAS_WIDTH / 2, 330);
    ctx.scale(scale, scale);
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(2,6,23,0.85)';
    ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = banner.text === 'GOAL!' ? '#facc15' : '#ffffff';
    ctx.fillText(banner.text, 0, 0);
    ctx.restore();
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(2,6,23,0.85)';
    ctx.strokeText(banner.sub, CANVAS_WIDTH / 2, 400);
    ctx.fillText(banner.sub, CANVAS_WIDTH / 2, 400);
  }

  function dim() {
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  function drawTitle(state, best) {
    dim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('HARBOR CUP', CANVAS_WIDTH / 2, 210);
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SOCCER', CANVAS_WIDTH / 2, 280);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('Sunset Strikers  vs  Harbor Rovers  •  5-a-side  •  3-minute match', CANVAS_WIDTH / 2, 340);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Move with WASD or the arrow keys — or click the pitch to run there.', CANVAS_WIDTH / 2, 396);
    ctx.fillText('Space shoots at goal, X passes to a teammate, Shift sprints, P pauses.', CANVAS_WIDTH / 2, 422);
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    const blink = Math.sin(performance.now() / 300) > -0.2;
    if (blink) ctx.fillText('Press Space or click to kick off', CANVAS_WIDTH / 2, 478);
    if (best) {
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(`Best result: ${best.label}`, CANVAS_WIDTH / 2, 522);
    }
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('An original game: no real clubs, no real players — just a harbour derby at sunset.', CANVAS_WIDTH / 2, 566);
  }

  function drawPaused() {
    dim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 330);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Press P or Space to keep playing', CANVAS_WIDTH / 2, 392);
  }

  function drawFullTime(state, best) {
    dim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 60px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 210);
    const home = state.score.home;
    const away = state.score.away;
    const result = home > away ? 'Sunset Strikers win the Harbor Cup!'
      : away > home ? 'Harbor Rovers take it this time.'
      : 'A draw — honours even at the harbour.';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAM_HOME.short} ${home}  :  ${away} ${TEAM_AWAY.short}`, CANVAS_WIDTH / 2, 292);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(result, CANVAS_WIDTH / 2, 336);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`Shots  ${state.shots.home} : ${state.shots.away}      Passes  ${state.passes.home} : ${state.passes.away}`, CANVAS_WIDTH / 2, 384);
    if (best) {
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(`Best result: ${best.label}`, CANVAS_WIDTH / 2, 424);
    }
    const blink = Math.sin(performance.now() / 300) > -0.2;
    if (blink) {
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillStyle = '#facc15';
      ctx.fillText('Press Space or click for a rematch', CANVAS_WIDTH / 2, 478);
    }
  }

  function draw(state, screen, best) {
    const now = performance.now();
    ctx.fillStyle = '#0b1f14';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawCrowd(state, now);
    drawPitch();
    drawGoals();
    for (let i = 0; i < state.players.length; i += 1) {
      drawPlayer(state.players[i], i === state.controlled && screen === SCREEN_PLAY, now);
    }
    drawBall(state.ball);
    drawConfetti(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY) {
      drawStamina(state);
      drawHints();
      drawBanner(state);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawFullTime(state, best);
  }

  return { draw, formatClock };
}
