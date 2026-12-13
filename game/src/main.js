// Lanterndeep — game loop, input, levels and screenshot staging.
// Rules live here; maze.js generates, render.js draws, audio.js bleeps.

import { farCells, findPath, generateMaze, makeRng, openNeighbours } from './maze.js';
import { drawMinimap, drawWorld } from './render.js';
import {
  isMuted, playHurt, playKey, playLocked, playPickup, playStep, playWin, setMuted,
} from './audio.js';

const LEVELS = [
  { cols: 15, rows: 11, gems: 5, shades: 1, key: false, name: 'The Drowned Stair' },
  { cols: 21, rows: 15, gems: 6, shades: 2, key: true, name: 'The Sunken Gallery' },
  { cols: 27, rows: 19, gems: 8, shades: 3, key: true, name: 'The Lighthouse Heart' },
];

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261213);

let game = null;
let screen = 'title'; // title | playing | paused | level-complete | game-over | victory
let keys = {};
let totalTime = 0;
let totalGems = 0;
let lastTimestamp = 0;

function startLevel(levelIndex) {
  const config = LEVELS[levelIndex];
  const rng = makeRng(seed + levelIndex * 7919);
  const maze = generateMaze(config.cols, config.rows, rng);
  const spots = farCells(maze, Math.floor((config.cols + config.rows) / 3));
  const pickSpot = () => spots.splice(Math.floor(rng() * spots.length), 1)[0];
  const gems = [];
  for (let i = 0; i < config.gems && spots.length > 0; i += 1) {
    const cell = pickSpot();
    gems.push({ x: cell.x, y: cell.y, taken: false });
  }
  let key = null;
  if (config.key && spots.length > 0) {
    const cell = pickSpot();
    key = { x: cell.x, y: cell.y, taken: false };
  }
  const shades = [];
  for (let i = 0; i < config.shades && spots.length > 0; i += 1) {
    const cell = pickSpot();
    shades.push({ x: cell.x + 0.5, y: cell.y + 0.5, cellX: cell.x, cellY: cell.y, moveTimer: rng() * 0.6, phase: rng() * 6 });
  }
  game = {
    levelIndex, config, maze, rng,
    player: { x: 0.5, y: 0.5, cellX: 0, cellY: 0, invulnerable: 0 },
    explored: new Set(),
    gems, key, shades,
    hearts: 3, time: 0, steps: 0, gemsTaken: 0,
    lockedNoticeTimer: 0,
  };
  revealAround();
  updateObjective();
  hideOverlay();
  screen = 'playing';
  draw();
}

function revealAround() {
  const { maze, player, explored } = game;
  const cx = Math.floor(player.x), cy = Math.floor(player.y);
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      if (Math.hypot(dx, dy) <= 3.2) explored.add(y * maze.cols + x);
    }
  }
}

function cellOf(entity) {
  return game.maze.at(
    Math.min(game.maze.cols - 1, Math.max(0, Math.floor(entity.x))),
    Math.min(game.maze.rows - 1, Math.max(0, Math.floor(entity.y))),
  );
}

/** Move the keeper with wall collision, axis by axis. */
function movePlayer(dt) {
  const speed = (keys.shift ? 5.2 : 3.4) * dt;
  let vx = 0, vy = 0;
  if (keys.left) vx -= speed;
  if (keys.right) vx += speed;
  if (keys.up) vy -= speed;
  if (keys.down) vy += speed;
  if (vx !== 0 && vy !== 0) { vx *= 0.7071; vy *= 0.7071; }
  const p = game.player;
  const radius = 0.24;
  const tryAxis = (nx, ny) => {
    const cell = cellOf({ x: nx, y: ny });
    const localX = nx - cell.x, localY = ny - cell.y;
    if (cell.walls.w && localX < radius) return false;
    if (cell.walls.e && localX > 1 - radius) return false;
    if (cell.walls.n && localY < radius) return false;
    if (cell.walls.s && localY > 1 - radius) return false;
    return true;
  };
  // Corridor assist: drift toward the cell centre on the idle axis so
  // turning corners never snags on a wall edge.
  const centreX = Math.floor(p.x) + 0.5;
  const centreY = Math.floor(p.y) + 0.5;
  if (vy !== 0 && vx === 0 && Math.abs(p.x - centreX) > 0.02) {
    const drift = Math.sign(centreX - p.x) * Math.min(Math.abs(centreX - p.x), speed);
    if (tryAxis(p.x + drift, p.y)) p.x += drift;
  }
  if (vx !== 0 && vy === 0 && Math.abs(p.y - centreY) > 0.02) {
    const drift = Math.sign(centreY - p.y) * Math.min(Math.abs(centreY - p.y), speed);
    if (tryAxis(p.x, p.y + drift)) p.y += drift;
  }
  if (vx !== 0 && tryAxis(p.x + vx, p.y)) p.x += vx;
  if (vy !== 0 && tryAxis(p.x, p.y + vy)) p.y += vy;
  const cell = cellOf(p);
  if (cell.x !== p.cellX || cell.y !== p.cellY) {
    p.cellX = cell.x;
    p.cellY = cell.y;
    game.steps += 1;
    playStep();
    revealAround();
    checkPickups(cell);
  }
}

function checkPickups(cell) {
  for (const gem of game.gems) {
    if (!gem.taken && gem.x === cell.x && gem.y === cell.y) {
      gem.taken = true;
      game.gemsTaken += 1;
      playPickup();
    }
  }
  if (game.key && !game.key.taken && game.key.x === cell.x && game.key.y === cell.y) {
    game.key.taken = true;
    playKey();
    updateObjective();
  }
  const atExit = cell.x === game.maze.cols - 1 && cell.y === game.maze.rows - 1;
  if (atExit) {
    if (game.key && !game.key.taken) {
      if (game.lockedNoticeTimer <= 0) {
        playLocked();
        game.lockedNoticeTimer = 2;
        setObjective('🔒 The exit is locked. Find the brass key 🗝️ first — it glints somewhere in the maze.');
      }
    } else {
      completeLevel();
    }
  }
}

function moveShades(dt) {
  const { maze, player } = game;
  for (const shade of game.shades) {
    shade.moveTimer -= dt;
    if (shade.moveTimer <= 0) {
      shade.moveTimer = 0.55 + game.rng() * 0.3;
      const cell = maze.at(shade.cellX, shade.cellY);
      const options = openNeighbours(maze, cell);
      if (options.length > 0) {
        // Drift toward the keeper when close, wander otherwise.
        let next = options[Math.floor(game.rng() * options.length)];
        const dist = Math.abs(shade.cellX - player.cellX) + Math.abs(shade.cellY - player.cellY);
        if (dist <= 5) {
          const path = findPath(maze, shade.cellX, shade.cellY, player.cellX, player.cellY);
          if (path.length > 1) next = path[1];
        }
        shade.cellX = next.x;
        shade.cellY = next.y;
      }
    }
    const targetX = shade.cellX + 0.5, targetY = shade.cellY + 0.5;
    shade.x += (targetX - shade.x) * Math.min(1, dt * 5);
    shade.y += (targetY - shade.y) * Math.min(1, dt * 5);
    const touching = Math.hypot(shade.x - player.x, shade.y - player.y) < 0.45;
    if (touching && player.invulnerable <= 0) {
      game.hearts -= 1;
      player.invulnerable = 1.6;
      playHurt();
      if (game.hearts <= 0) return gameOver();
      setObjective('💜 A shade grazed you! Hearts left: ' + '❤️'.repeat(game.hearts));
    }
  }
}

function update(dt) {
  if (screen !== 'playing' || !game) return;
  game.time += dt;
  game.lockedNoticeTimer -= dt;
  if (game.player.invulnerable > 0) game.player.invulnerable -= dt;
  movePlayer(dt);
  if (screen === 'playing') moveShades(dt);
}

function completeLevel() {
  playWin();
  totalTime += game.time;
  totalGems += game.gemsTaken;
  if (game.levelIndex === LEVELS.length - 1) {
    screen = 'victory';
    showOverlay('🏆 The lighthouse heart relights',
      'You carried the lantern through all three mazes. The flooded reliquary glows again.',
      `Total time <b>${formatTime(totalTime)}</b> · Gems <b>${totalGems}</b> · Steps this level <b>${game.steps}</b>`,
      'Play again');
  } else {
    screen = 'level-complete';
    showOverlay(`✨ ${game.config.name} — cleared!`,
      `The exit swings open. Deeper water, darker halls, and ${LEVELS[game.levelIndex + 1].shades} shades wait below.`,
      `Level time <b>${formatTime(game.time)}</b> · Steps <b>${game.steps}</b> · Gems <b>${game.gemsTaken}/${game.gems.length}</b> · Hearts <b>${'❤️'.repeat(game.hearts)}</b>`,
      `Descend to level ${game.levelIndex + 2}`);
  }
}

function gameOver() {
  screen = 'game-over';
  showOverlay('🌊 The lantern goes out',
    'The shades close in and the flood takes the light. The maze keeps its secrets — this time.',
    `Reached level <b>${game.levelIndex + 1}</b> · Time <b>${formatTime(game.time)}</b> · Steps <b>${game.steps}</b> · Gems <b>${game.gemsTaken}</b>`,
    'Try this level again');
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function setObjective(text) {
  document.getElementById('objective').textContent = text;
}

function updateObjective() {
  if (game.key && !game.key.taken) {
    setObjective('🗝️ Find the brass key, then reach the glowing exit in the far corner. Gather 💎 gems on the way.');
  } else {
    setObjective('🚪 The exit glows in the far corner — it is marked on your map once seen. Gather 💎 gems on the way.');
  }
}

function draw() {
  if (!game) return;
  drawWorld(ctx, game);
  drawMinimap(minimapCtx, game);
  document.getElementById('hud-level').textContent = `${game.levelIndex + 1} / 3`;
  document.getElementById('hud-time').textContent = formatTime(game.time);
  document.getElementById('hud-steps').textContent = String(game.steps);
  document.getElementById('hud-gems').textContent = `${game.gemsTaken} / ${game.gems.length}`;
  document.getElementById('hud-hearts').textContent = '❤️'.repeat(Math.max(0, game.hearts)) || '—';
  document.getElementById('hud-key').textContent = !game.key ? 'not needed' : game.key.taken ? '🗝️ carried' : 'hidden';
}

function showOverlay(title, text, stats, buttonLabel) {
  document.getElementById('overlay-title').textContent = title;
  document.getElementById('overlay-text').textContent = text;
  document.getElementById('overlay-stats').innerHTML = stats;
  document.getElementById('overlay-btn').textContent = buttonLabel;
  document.getElementById('overlay').classList.remove('hidden');
}

function hideOverlay() {
  document.getElementById('overlay').classList.add('hidden');
}

function loop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0);
  lastTimestamp = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'shift', ShiftRight: 'shift',
};

document.addEventListener('keydown', (event) => {
  if (KEYMAP[event.code]) { keys[KEYMAP[event.code]] = true; event.preventDefault(); }
  if (event.code === 'KeyP') togglePause();
  if (event.code === 'KeyM') toggleSound();
});
document.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) keys[KEYMAP[event.code]] = false;
});

function togglePause() {
  if (screen === 'playing') {
    screen = 'paused';
    showOverlay('⏸️ Paused', 'The lantern rests. The shades, politely, also rest.', `Time <b>${formatTime(game.time)}</b> · Steps <b>${game.steps}</b>`, 'Keep going');
  } else if (screen === 'paused') {
    screen = 'playing';
    hideOverlay();
  }
}

function toggleSound() {
  setMuted(!isMuted());
  document.getElementById('btn-sound').textContent = `Sound: ${isMuted() ? 'off' : 'on'}`;
}

document.getElementById('overlay-btn').addEventListener('click', () => {
  if (screen === 'title' || screen === 'victory') { totalTime = 0; totalGems = 0; startLevel(0); }
  else if (screen === 'level-complete') startLevel(game.levelIndex + 1);
  else if (screen === 'game-over') startLevel(game.levelIndex);
  else if (screen === 'paused') togglePause();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', () => startLevel(game ? game.levelIndex : 0));
document.getElementById('btn-sound').addEventListener('click', toggleSound);

/** Autopilot for screenshot scenes: walk the BFS path, collecting as it goes. */
function autopilot(seconds) {
  const dt = 1 / 30;
  let target = game.key && !game.key.taken
    ? { x: game.key.x, y: game.key.y }
    : { x: game.maze.cols - 1, y: game.maze.rows - 1 };
  for (let t = 0; t < seconds && screen === 'playing'; t += dt) {
    if (game.key && game.key.taken) target = { x: game.maze.cols - 1, y: game.maze.rows - 1 };
    const path = findPath(game.maze, game.player.cellX, game.player.cellY, target.x, target.y);
    keys = {};
    if (path.length > 1) {
      const next = path[1];
      const dx = next.x + 0.5 - game.player.x;
      const dy = next.y + 0.5 - game.player.y;
      if (Math.abs(dx) > 0.05) keys[dx > 0 ? 'right' : 'left'] = true;
      if (Math.abs(dy) > 0.05) keys[dy > 0 ? 'down' : 'up'] = true;
      keys.shift = true;
    }
    update(dt);
  }
  keys = {};
  draw();
}

function stageShot(name) {
  if (name === 'title') {
    startLevel(0);
    screen = 'title';
    showOverlay('🏮 Lanterndeep',
      'Three flooded mazes guard the old lighthouse heart. Carry your lantern through: find the brass key, gather the drowned gems, mind the shades, and reach the glowing exit before your light runs thin.',
      '', 'Enter the maze');
    draw();
    return;
  }
  if (name === 'complete') {
    startLevel(0);
    autopilot(60);
    if (screen === 'playing') completeLevel();
    draw();
    return;
  }
  if (name === 'deep') {
    startLevel(2);
    autopilot(5.5);
    if (screen !== 'playing') { startLevel(2); autopilot(3); }
    draw();
    return;
  }
  // Default: mid-run on level 2, key hunted, map partly filled.
  startLevel(1);
  autopilot(3.4);
  if (screen !== 'playing') { startLevel(1); autopilot(2); }
  draw();
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else {
  startLevel(0);
  screen = 'title';
  showOverlay('🏮 Lanterndeep',
    'Three flooded mazes guard the old lighthouse heart. Carry your lantern through: find the brass key, gather the drowned gems, mind the shades, and reach the glowing exit before your light runs thin.',
    '', 'Enter the maze');
  draw();
}
requestAnimationFrame(loop);
