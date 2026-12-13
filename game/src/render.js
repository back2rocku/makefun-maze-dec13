// Canvas rendering for Lanterndeep: the lantern-lit maze view with a
// following camera, plus the minimap that fills in as cells are explored.

export const CELL = 44;

const FLOOR_TONES = ['#1d2a3a', '#20303f', '#1a2836', '#223444'];
const WALL_COLOR = '#5a7186';
const WALL_EDGE = '#8fb0c9';

/** Draw the whole scene: maze, pickups, shades, keeper and lantern light. */
export function drawWorld(ctx, game) {
  const { maze, player, explored } = game;
  const viewW = ctx.canvas.width, viewH = ctx.canvas.height;
  const camX = clamp(player.x * CELL + CELL / 2 - viewW / 2, 0, Math.max(0, maze.cols * CELL - viewW));
  const camY = clamp(player.y * CELL + CELL / 2 - viewH / 2, 0, Math.max(0, maze.rows * CELL - viewH));
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, viewW, viewH);

  const x0 = Math.max(0, Math.floor(camX / CELL)), x1 = Math.min(maze.cols - 1, Math.ceil((camX + viewW) / CELL));
  const y0 = Math.max(0, Math.floor(camY / CELL)), y1 = Math.min(maze.rows - 1, Math.ceil((camY + viewH) / CELL));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const cell = maze.at(x, y);
      const seen = explored.has(y * maze.cols + x);
      const px = x * CELL - camX, py = y * CELL - camY;
      if (!seen) {
        ctx.fillStyle = '#0b1119';
        ctx.fillRect(px, py, CELL, CELL);
        continue;
      }
      ctx.fillStyle = FLOOR_TONES[(x * 7 + y * 13) % FLOOR_TONES.length];
      ctx.fillRect(px, py, CELL, CELL);
      drawWalls(ctx, cell, px, py);
    }
  }

  drawExit(ctx, game, camX, camY);
  for (const gem of game.gems) {
    if (gem.taken || !explored.has(gem.y * maze.cols + gem.x)) continue;
    drawMarker(ctx, gem.x * CELL - camX + CELL / 2, gem.y * CELL - camY + CELL / 2, '💎', 22);
  }
  if (game.key && !game.key.taken && explored.has(game.key.y * maze.cols + game.key.x)) {
    drawMarker(ctx, game.key.x * CELL - camX + CELL / 2, game.key.y * CELL - camY + CELL / 2, '🗝️', 24);
  }
  for (const shade of game.shades) {
    if (!explored.has(Math.floor(shade.y) * maze.cols + Math.floor(shade.x))) continue;
    drawShade(ctx, shade, camX, camY, game.time);
  }
  drawKeeper(ctx, game, camX, camY);
  drawLanternLight(ctx, game, camX, camY);
}

function drawWalls(ctx, cell, px, py) {
  ctx.strokeStyle = WALL_COLOR;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + CELL, py); }
  if (cell.walls.s) { ctx.moveTo(px, py + CELL); ctx.lineTo(px + CELL, py + CELL); }
  if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + CELL); }
  if (cell.walls.e) { ctx.moveTo(px + CELL, py); ctx.lineTo(px + CELL, py + CELL); }
  ctx.stroke();
  ctx.strokeStyle = WALL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawExit(ctx, game, camX, camY) {
  const { maze, explored } = game;
  const ex = maze.cols - 1, ey = maze.rows - 1;
  if (!explored.has(ey * maze.cols + ex)) return;
  const px = ex * CELL - camX, py = ey * CELL - camY;
  const pulse = 0.6 + 0.4 * Math.sin(game.time * 3);
  ctx.fillStyle = game.key && !game.key.taken ? 'rgba(160,110,40,.35)' : `rgba(60,200,110,${0.3 + pulse * 0.2})`;
  ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
  drawMarker(ctx, px + CELL / 2, py + CELL / 2, game.key && !game.key.taken ? '🔒' : '🚪', 24);
}

function drawMarker(ctx, cx, cy, glyph, size) {
  ctx.font = `${size}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, cx, cy);
}

function drawShade(ctx, shade, camX, camY, time) {
  const cx = shade.x * CELL - camX, cy = shade.y * CELL - camY;
  const bob = Math.sin(time * 4 + shade.phase) * 3;
  ctx.fillStyle = 'rgba(90,50,130,.85)';
  ctx.beginPath();
  ctx.arc(cx, cy + bob, 13, Math.PI, 0);
  ctx.lineTo(cx + 13, cy + 12 + bob);
  ctx.lineTo(cx + 6, cy + 7 + bob);
  ctx.lineTo(cx, cy + 12 + bob);
  ctx.lineTo(cx - 6, cy + 7 + bob);
  ctx.lineTo(cx - 13, cy + 12 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8d9ff';
  ctx.beginPath();
  ctx.arc(cx - 5, cy - 2 + bob, 2.4, 0, Math.PI * 2);
  ctx.arc(cx + 5, cy - 2 + bob, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawKeeper(ctx, game, camX, camY) {
  const { player } = game;
  const cx = player.x * CELL - camX, cy = player.y * CELL - camY;
  if (player.invulnerable > 0 && Math.floor(game.time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ffb454';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#40260a';
  ctx.beginPath();
  ctx.arc(cx - 3.5, cy - 1, 1.8, 0, Math.PI * 2);
  ctx.arc(cx + 3.5, cy - 1, 1.8, 0, Math.PI * 2);
  ctx.fill();
  drawMarker(ctx, cx + 13, cy + 9, '🏮', 17);
  ctx.globalAlpha = 1;
}

/** Darkness outside the lantern radius; explored cells stay dimly visible. */
function drawLanternLight(ctx, game, camX, camY) {
  const { player, maze, explored } = game;
  const cx = player.x * CELL - camX, cy = player.y * CELL - camY;
  const radius = CELL * 5.2;
  const gradient = ctx.createRadialGradient(cx, cy, CELL * 0.8, cx, cy, radius);
  gradient.addColorStop(0, 'rgba(255,190,90,0.12)');
  gradient.addColorStop(0.55, 'rgba(4,6,10,0.10)');
  gradient.addColorStop(1, 'rgba(2,4,8,0.52)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // Unexplored cells are fully dark even inside the glow's edge.
  const x0 = Math.max(0, Math.floor(camX / CELL)), x1 = Math.min(maze.cols - 1, Math.ceil((camX + ctx.canvas.width) / CELL));
  const y0 = Math.max(0, Math.floor(camY / CELL)), y1 = Math.min(maze.rows - 1, Math.ceil((camY + ctx.canvas.height) / CELL));
  ctx.fillStyle = '#070b12';
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!explored.has(y * maze.cols + x)) ctx.fillRect(x * CELL - camX, y * CELL - camY, CELL, CELL);
    }
  }
}

/** The side-panel minimap: only explored cells, with live markers. */
export function drawMinimap(ctx, game) {
  const { maze, explored, player } = game;
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.fillStyle = '#0a1018';
  ctx.fillRect(0, 0, w, h);
  const cw = w / maze.cols, ch = h / maze.rows;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!explored.has(y * maze.cols + x)) continue;
      ctx.fillStyle = '#2c4258';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  const dot = (cx, cy, color, r = 3.2) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gem of game.gems) {
    if (!gem.taken && explored.has(gem.y * maze.cols + gem.x)) dot((gem.x + 0.5) * cw, (gem.y + 0.5) * ch, '#5ac9e8', 2.4);
  }
  if (game.key && !game.key.taken && explored.has(game.key.y * maze.cols + game.key.x)) {
    dot((game.key.x + 0.5) * cw, (game.key.y + 0.5) * ch, '#ffb454', 3);
  }
  const ex = maze.cols - 1, ey = maze.rows - 1;
  if (explored.has(ey * maze.cols + ex)) dot((ex + 0.5) * cw, (ey + 0.5) * ch, '#5ac97a', 4);
  for (const shade of game.shades) {
    if (explored.has(Math.floor(shade.y) * maze.cols + Math.floor(shade.x))) dot(shade.x * cw, shade.y * ch, '#b06ac9', 2.8);
  }
  dot(player.x * cw, player.y * ch, '#ffd9a0', 3.6);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
