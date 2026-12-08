// Keyboard and mouse input for Harbor Cup Soccer. Keys are read as a movement
// vector plus one-shot actions; a mouse click on the pitch sets a run-to point
// for the player you control, and a click anywhere confirms on menu screens.
//
// One-shot actions (shoot, pass, switch, pause, confirm) are queued by the
// listeners and taken once per frame by takeActions(), so a quick tap is never
// lost between frames.
export const ACTION_CONFIRM = 1;
export const ACTION_SHOOT = 2;
export const ACTION_PASS = 4;
export const ACTION_SWITCH = 8;
export const ACTION_PAUSE = 16;
export const ACTION_SPRINT = 32;

const KEY_ACTIONS = {
  Space: ACTION_SHOOT,
  KeyJ: ACTION_SHOOT,
  KeyX: ACTION_PASS,
  KeyK: ACTION_PASS,
  KeyC: ACTION_SWITCH,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
};

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let clickPoint = null;
  let clickQueued = false;

  function isMoveKey(code) {
    return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
      || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight';
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (KEY_ACTIONS[event.code] !== undefined) queued |= KEY_ACTIONS[event.code];
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    clickPoint = { x, y };
    clickQueued = true;
  });

  // The direction the controlled player should run, from keys or from a click.
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 || y !== 0) {
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length, fromKeys: true };
    }
    return { x: 0, y: 0, fromKeys: false };
  }

  return {
    direction,
    sprinting() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    takeClick() {
      if (!clickQueued) return null;
      clickQueued = false;
      return clickPoint;
    },
    clearClick() { clickQueued = false; clickPoint = null; },
  };
}
