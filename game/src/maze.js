// Procedural vault generation: carved corridors, braided loops, placed treasure.

import { makeRng } from "./rng.js";

export const DIRS = [
  { name: "up", dx: 0, dy: -1 },
  { name: "right", dx: 1, dy: 0 },
  { name: "down", dx: 0, dy: 1 },
  { name: "left", dx: -1, dy: 0 },
];

export const keyOf = (x, y) => `${x},${y}`;

export function generateMaze(spec, seed) {
  const rng = makeRng(seed * 7919 + spec.level * 104729);
  const { cols, rows } = spec;
  // walls[y][x] = [up, right, down, left] booleans
  const walls = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => [true, true, true, true]));
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));

  // Iterative depth-first carving makes a perfect maze (one route everywhere).
  const stack = [{ x: 0, y: rows - 1 }];
  visited[rows - 1][0] = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = [];
    DIRS.forEach((dir, i) => {
      const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny][nx]) {
        options.push({ nx, ny, i });
      }
    });
    if (!options.length) { stack.pop(); continue; }
    const { nx, ny, i } = rng.pick(options);
    walls[cell.y][cell.x][i] = false;
    walls[ny][nx][(i + 2) % 4] = false;
    visited[ny][nx] = true;
    stack.push({ x: nx, y: ny });
  }

  // Braiding knocks out extra walls so a wrong turn can loop back instead of
  // always ending in a dead end; deeper levels braid more.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const i of [1, 2]) {
        if (!walls[y][x][i]) continue;
        const nx = x + DIRS[i].dx, ny = y + DIRS[i].dy;
        if (nx >= cols || ny >= rows) continue;
        const deadEnd = walls[y][x].filter(Boolean).length === 3;
        if (rng.chance(spec.braid * (deadEnd ? 2.2 : 1))) {
          walls[y][x][i] = false;
          walls[ny][nx][(i + 2) % 4] = false;
        }
      }
    }
  }

  const start = { x: 0, y: rows - 1 };
  const exit = { x: cols - 1, y: 0 };
  const dist = distances(walls, cols, rows, start);
  const solution = findPath(walls, cols, rows, start, exit);

  // The brass key hides in a far dead end, off the direct solution route.
  const onSolution = new Set(solution.map((c) => keyOf(c.x, c.y)));
  const farCells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      farCells.push({ x, y, d: dist[y][x], dead: walls[y][x].filter(Boolean).length === 3 });
    }
  }
  const keyCandidates = farCells
    .filter((c) => !onSolution.has(keyOf(c.x, c.y)))
    .sort((a, b) => (b.dead - a.dead) || (b.d - a.d));
  const keyCell = keyCandidates.length
    ? keyCandidates[rng.int(Math.min(5, keyCandidates.length))]
    : farCells.sort((a, b) => b.d - a.d)[0];

  const taken = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y), keyOf(keyCell.x, keyCell.y)]);
  const scatter = (count, minDist) => {
    const pool = rng.shuffle(farCells.filter((c) => c.d >= minDist && !taken.has(keyOf(c.x, c.y))));
    const placed = [];
    for (const cell of pool) {
      if (placed.length >= count) break;
      if (placed.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 3)) continue;
      placed.push({ x: cell.x, y: cell.y });
      taken.add(keyOf(cell.x, cell.y));
    }
    return placed;
  };

  return {
    cols, rows, walls, start, exit, solution,
    key: { x: keyCell.x, y: keyCell.y },
    gems: scatter(spec.gems, 4),
    traps: scatter(spec.traps, 5),
    oil: scatter(spec.oilFlasks, 3),
    boots: spec.level >= 3 ? scatter(1, 6)[0] || null : null,
    wraithSpawns: scatter(spec.wraiths, Math.floor((cols + rows) / 2)),
  };
}

export function openNeighbours(walls, cols, rows, x, y) {
  const out = [];
  DIRS.forEach((dir, i) => {
    if (walls[y][x][i]) return;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny, dir: dir.name });
  });
  return out;
}

export function distances(walls, cols, rows, from) {
  const dist = Array.from({ length: rows }, () => Array(cols).fill(Infinity));
  const queue = [from];
  dist[from.y][from.x] = 0;
  while (queue.length) {
    const cell = queue.shift();
    for (const n of openNeighbours(walls, cols, rows, cell.x, cell.y)) {
      if (dist[n.y][n.x] === Infinity) {
        dist[n.y][n.x] = dist[cell.y][cell.x] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

export function findPath(walls, cols, rows, from, to) {
  const prev = new Map();
  const queue = [from];
  const seen = new Set([keyOf(from.x, from.y)]);
  while (queue.length) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) break;
    for (const n of openNeighbours(walls, cols, rows, cell.x, cell.y)) {
      const k = keyOf(n.x, n.y);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, cell);
      queue.push(n);
    }
  }
  if (!seen.has(keyOf(to.x, to.y))) return [];
  const path = [];
  let cell = to;
  while (cell) {
    path.push({ x: cell.x, y: cell.y });
    if (cell.x === from.x && cell.y === from.y) break;
    cell = prev.get(keyOf(cell.x, cell.y));
  }
  return path.reverse();
}
