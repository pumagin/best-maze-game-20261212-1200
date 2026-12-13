// Screenshot staging: ?shot=cover|deep|frost|win poses a real mid-run state
// through the game's own rules so the maker can photograph it in a browser.

import { findPath, keyOf } from "./maze.js";

export function shotMode() {
  return new URLSearchParams(location.search).get("shot");
}

export function shotLevel(mode) {
  return { cover: 2, deep: 5, frost: 4, win: 3 }[mode] || 1;
}

function revealAround(state, cx, cy, radius) {
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) state.explored.add(keyOf(x, y));
    }
  }
}

function walkAlong(state, cells) {
  // A walked route charts a corridor band, not the whole vault at once.
  for (const cell of cells) revealAround(state, cell.x, cell.y, state.spec.sight * 0.68);
}

export function applyShot(state, mode, now) {
  const { maze } = state;
  state.overlay = null;
  state.playing = true;

  if (mode === "cover") {
    // Mid-run: key in hand, compass lit, wraith closing in, map half charted.
    const route = findPath(maze.walls, maze.cols, maze.rows, maze.start, maze.key);
    const onward = findPath(maze.walls, maze.cols, maze.rows, maze.key, maze.exit);
    walkAlong(state, route);
    const spot = onward[Math.min(6, onward.length - 2)] || maze.key;
    walkAlong(state, onward.slice(0, onward.indexOf(spot) + 1));
    state.player.x = spot.x; state.player.y = spot.y;
    state.player.px = spot.x; state.player.py = spot.y;
    state.hasKey = true;
    state.time = 47.3; state.steps = 63; state.score = 740; state.gemsGot = 2;
    maze.gems.slice(0, 2).forEach((g) => state.gemsTaken.add(keyOf(g.x, g.y)));
    state.compassPath = findPath(maze.walls, maze.cols, maze.rows, spot, maze.exit);
    state.compassUntil = now + 60000;
    revealAround(state, maze.exit.x, maze.exit.y, 2.2);
    if (state.wraiths.length) {
      const near = onward[Math.max(0, onward.indexOf(spot) - 3)] || maze.start;
      Object.assign(state.wraiths[0], { x: near.x, y: near.y, px: near.x, py: near.y });
      revealAround(state, near.x, near.y, 1.6);
    }
  }

  if (mode === "deep") {
    const route = findPath(maze.walls, maze.cols, maze.rows, maze.start, maze.key);
    walkAlong(state, route.slice(0, Math.floor(route.length * 0.8)));
    const spot = route[Math.floor(route.length * 0.8)] || maze.start;
    state.player.x = spot.x; state.player.y = spot.y;
    state.player.px = spot.x; state.player.py = spot.y;
    revealAround(state, maze.key.x, maze.key.y, 2);
    revealAround(state, maze.exit.x, maze.exit.y, 2);
    state.time = 96.8; state.steps = 141; state.score = 1830; state.gemsGot = 4; state.hearts = 2;
    maze.gems.slice(0, 4).forEach((g) => state.gemsTaken.add(keyOf(g.x, g.y)));
    state.oilUntil = now + 18000;
    state.wraiths.forEach((wraith, i) => {
      const cell = route[Math.max(0, Math.floor(route.length * 0.8) - 4 - i * 6)] || maze.start;
      Object.assign(wraith, { x: cell.x, y: cell.y, px: cell.x, py: cell.y });
      revealAround(state, cell.x, cell.y, 1.8);
    });
  }

  if (mode === "frost") {
    const route = findPath(maze.walls, maze.cols, maze.rows, maze.start, maze.exit);
    walkAlong(state, route.slice(0, Math.floor(route.length * 0.55)));
    const spot = route[Math.floor(route.length * 0.55)] || maze.start;
    state.player.x = spot.x; state.player.y = spot.y;
    state.player.px = spot.x; state.player.py = spot.y;
    state.time = 68.4; state.steps = 88; state.score = 1120; state.gemsGot = 3;
    maze.gems.slice(0, 3).forEach((g) => state.gemsTaken.add(keyOf(g.x, g.y)));
    state.compassPath = findPath(maze.walls, maze.cols, maze.rows, spot, maze.key);
    state.compassUntil = now + 60000;
    revealAround(state, maze.key.x, maze.key.y, 2.4);
    for (const trap of maze.traps.slice(0, 3)) revealAround(state, trap.x, trap.y, 1.4);
  }

  if (mode === "win") {
    const route = findPath(maze.walls, maze.cols, maze.rows, maze.start, maze.key);
    const onward = findPath(maze.walls, maze.cols, maze.rows, maze.key, maze.exit);
    walkAlong(state, route);
    walkAlong(state, onward);
    state.player.x = maze.exit.x; state.player.y = maze.exit.y;
    state.player.px = maze.exit.x; state.player.py = maze.exit.y;
    state.hasKey = true;
    state.time = 71.6; state.steps = 104; state.score = 2340; state.gemsGot = maze.gems.length - 1;
    maze.gems.slice(0, -1).forEach((g) => state.gemsTaken.add(keyOf(g.x, g.y)));
    state.playing = false;
    state.overlay = {
      kind: "win",
      title: "Vault opened! ★★★",
      body: "The golden gate swings wide and daylight spills down the steps.",
      stats: "Time 1:11.6 (par 1:39) · Steps 104\nGems 5/6 · Hearts ♥♥♥ · Score 2,340",
      button: "Descend to level 4",
    };
  }
}
