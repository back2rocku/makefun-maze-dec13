// Maze generation and pathfinding for Lanterndeep.
// A maze is a grid of cells; each cell knows its four walls. Generation
// carves a perfect maze with a recursive-backtracker walk, then knocks
// down a few extra walls so runs have loops to dodge shades through.

/** Deterministic PRNG so screenshot scenes are reproducible. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

/** Generate a maze of cols × rows cells. Start top-left, exit bottom-right. */
export function generateMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, 0)];
  at(0, 0).visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = current.x + d.dx, ny = current.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).visited;
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const next = at(current.x + dir.dx, current.y + dir.dy);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Braid: remove ~8% of remaining interior walls to create loops.
  for (const cell of cells) {
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (cell.walls[dir.wall] && rng() < 0.08) {
        cell.walls[dir.wall] = false;
        at(nx, ny).walls[dir.opposite] = false;
      }
    }
  }
  return { cols, rows, cells, at };
}

/** Neighbours reachable from a cell (no wall between). */
export function openNeighbours(maze, cell) {
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push(maze.at(nx, ny));
  }
  return out;
}

/** Breadth-first shortest path from (sx,sy) to (tx,ty), as a cell list. */
export function findPath(maze, sx, sy, tx, ty) {
  const key = (x, y) => y * maze.cols + x;
  const cameFrom = new Map([[key(sx, sy), null]]);
  const queue = [maze.at(sx, sy)];
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell.x === tx && cell.y === ty) break;
    for (const next of openNeighbours(maze, cell)) {
      if (!cameFrom.has(key(next.x, next.y))) {
        cameFrom.set(key(next.x, next.y), cell);
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(key(tx, ty))) return [];
  const path = [];
  let cursor = maze.at(tx, ty);
  while (cursor) {
    path.unshift(cursor);
    cursor = cameFrom.get(key(cursor.x, cursor.y));
  }
  return path;
}

/** Cells at least `minDistance` path-steps from the start, for pickups. */
export function farCells(maze, minDistance) {
  const key = (x, y) => y * maze.cols + x;
  const dist = new Map([[key(0, 0), 0]]);
  const queue = [maze.at(0, 0)];
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const next of openNeighbours(maze, cell)) {
      if (!dist.has(key(next.x, next.y))) {
        dist.set(key(next.x, next.y), dist.get(key(cell.x, cell.y)) + 1);
        queue.push(next);
      }
    }
  }
  return maze.cells.filter((c) => (dist.get(key(c.x, c.y)) || 0) >= minDistance);
}
