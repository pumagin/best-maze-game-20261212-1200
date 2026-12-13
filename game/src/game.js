// Lantern of the Sunken Vault — game state, rules and the main loop.
// Find the brass key in a seeded, fog-bound maze, dodge thorn traps and
// vault wraiths, chart the map as you go, and reach the golden exit.

import { DIRS, findPath, generateMaze, keyOf, openNeighbours } from "./maze.js";
import { levelSpec, levelTitle } from "./levels.js";
import { seedFromUrl, makeRng } from "./rng.js";
import { SoundKit } from "./audio.js";
import { bindInput } from "./input.js";
import { boardGeometry, drawGame, drawMinimap, formatTime } from "./render.js";
import { applyShot, shotLevel, shotMode } from "./shots.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const minimap = document.getElementById("minimap");
const minimapCtx = minimap.getContext("2d");
const sound = new SoundKit();
const els = Object.fromEntries(
  ["level-name", "seed-label", "hud-time", "hud-par", "hud-steps", "hud-best",
   "hud-score", "hud-gems", "hud-hearts", "hud-keys", "map-percent", "objective",
   "compass-state", "oil-state", "boot-state", "overlay", "overlay-title",
   "overlay-body", "overlay-stats", "overlay-button", "toast", "sound-button"]
    .map((id) => [id, document.getElementById(id)]));

const baseSeed = seedFromUrl(20261212);
let state = null;
let heldDirs = [];
let toastUntil = 0;

function freshState(level, carryScore) {
  const spec = levelSpec(level);
  const maze = generateMaze(spec, baseSeed);
  return {
    level, spec, maze, seed: baseSeed,
    player: { x: maze.start.x, y: maze.start.y, px: maze.start.x, py: maze.start.y, face: "right", moving: false },
    target: null, pathQueue: [],
    explored: new Set(), visible: new Set(),
    gemsTaken: new Set(), oilTaken: new Set(), trapsSprung: new Set(), bootsTaken: false,
    hasKey: false, hearts: 3, gemsGot: 0,
    score: carryScore || 0, steps: 0, time: 0,
    playing: false, overlay: null, finished: false,
    compassPath: [], compassUntil: 0, compassReadyAt: 0,
    oilUntil: 0, sightNow: spec.sight, invulnerableUntil: 0, stunnedUntil: 0,
    wraiths: maze.wraithSpawns.map((cell, i) => ({
      x: cell.x, y: cell.y, px: cell.x, py: cell.y, phase: i * 1.7, nextMoveAt: 0,
    })),
    particles: [],
    rng: makeRng(baseSeed + level * 31337),
  };
}

function reveal() {
  state.sightNow = state.spec.sight + (performance.now() < state.oilUntil ? 1.7 : 0);
  state.visible = new Set();
  const { cols, rows } = state.maze;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (Math.hypot(x - state.player.px, y - state.player.py) <= state.sightNow) {
        state.visible.add(keyOf(x, y));
        state.explored.add(keyOf(x, y));
      }
    }
  }
}

function startLevel(level, carryScore, showIntro) {
  state = freshState(level, carryScore);
  reveal();
  els["level-name"].textContent = levelTitle(level);
  els["seed-label"].textContent = String(baseSeed);
  els["hud-par"].textContent = `par ${formatTime(state.spec.parSeconds)}`;
  els["hud-best"].textContent = bestSteps(level) ? `best ${bestSteps(level)} steps` : "best —";
  if (showIntro) {
    state.overlay = {
      kind: "intro",
      title: "Lantern of the Sunken Vault",
      body: "Your lantern shows only a few corridors at a time, but the vault map fills in as you walk. "
        + "Find the brass key, gather gems, mind the thorn traps and the wraiths, "
        + "and reach the golden exit before your hearts run out.",
      stats: "Move: WASD / arrows / click a lit tile / swipe\nCompass: C traces the route to key or exit",
      button: "Light the lantern",
    };
  }
  syncOverlay();
}

function bestSteps(level) {
  try { return Number(localStorage.getItem(`vault-best-${level}`)) || 0; } catch { return 0; }
}

function saveBest(level, steps) {
  try {
    const prev = bestSteps(level);
    if (!prev || steps < prev) localStorage.setItem(`vault-best-${level}`, String(steps));
  } catch { /* private mode: best simply is not kept */ }
}

function toast(message, now) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  toastUntil = now + 2600;
}

function burst(cell, color, count = 14) {
  const { tile, ox, oy } = boardGeometry(canvas, state.maze);
  const cx = ox + (cell.x + 0.5) * tile;
  const cy = oy + (cell.y + 0.5) * tile;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.2;
    state.particles.push({
      x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      r: 1.6 + Math.random() * 2.6, life: 1, color,
    });
  }
}

function tryStep(dirName, now) {
  if (!state.playing || state.target || now < state.stunnedUntil) return false;
  const dir = DIRS.find((d) => d.name === dirName);
  const { x, y } = state.player;
  const wallIndex = DIRS.indexOf(dir);
  state.player.face = dirName;
  if (state.maze.walls[y][x][wallIndex]) {
    sound.bump();
    return false;
  }
  state.target = { x: x + dir.dx, y: y + dir.dy };
  return true;
}

function enterCell(cell, now) {
  state.steps += 1;
  sound.step();
  const k = keyOf(cell.x, cell.y);
  const { maze } = state;

  if (!state.hasKey && cell.x === maze.key.x && cell.y === maze.key.y) {
    state.hasKey = true;
    state.score += 200;
    sound.key();
    burst(cell, "#ffd873", 22);
    toast("Brass key found! The golden exit can open now. +200", now);
  }
  if (maze.gems.some((g) => keyOf(g.x, g.y) === k) && !state.gemsTaken.has(k)) {
    state.gemsTaken.add(k);
    state.gemsGot += 1;
    state.score += 150;
    sound.gem();
    burst(cell, "#35e0c8");
    toast(`Gem gathered +150 (${state.gemsGot}/${maze.gems.length})`, now);
  }
  if (maze.oil.some((g) => keyOf(g.x, g.y) === k) && !state.oilTaken.has(k)) {
    state.oilTaken.add(k);
    state.oilUntil = now + 20000;
    state.score += 50;
    sound.compass();
    burst(cell, "#ff9d45");
    toast("Lantern oil! Your light widens for 20 seconds.", now);
  }
  if (maze.boots && !state.bootsTaken && cell.x === maze.boots.x && cell.y === maze.boots.y) {
    state.bootsTaken = true;
    state.score += 100;
    sound.key();
    burst(cell, "#35e0c8", 18);
    toast("Swift boots! You move faster now. +100", now);
  }
  if (maze.traps.some((g) => keyOf(g.x, g.y) === k) && !state.trapsSprung.has(k)) {
    state.trapsSprung.add(k);
    state.time += 3;
    state.score = Math.max(0, state.score - 50);
    state.stunnedUntil = now + 650;
    state.pathQueue = [];
    sound.trap();
    burst(cell, "#7ee081", 16);
    toast("Thorn trap! +3 seconds, −50 points.", now);
  }
  if (cell.x === maze.exit.x && cell.y === maze.exit.y) {
    if (state.hasKey) winLevel(now);
    else {
      sound.bump();
      toast("Locked. The golden gate needs the brass key.", now);
    }
  }
}

function winLevel(now) {
  state.playing = false;
  state.finished = true;
  const timeBonus = Math.max(0, Math.round((state.spec.parSeconds - state.time) * 10));
  const heartBonus = state.hearts * 100;
  state.score += 500 + timeBonus + heartBonus;
  saveBest(state.level, state.steps);
  sound.win();
  sound.door();
  burst(state.maze.exit, "#ffd873", 42);
  const stars = state.time <= state.spec.parSeconds && state.hearts === 3 ? "★★★"
    : state.time <= state.spec.parSeconds * 1.6 ? "★★☆" : "★☆☆";
  state.overlay = {
    kind: "win",
    title: `Vault opened! ${stars}`,
    body: "The golden gate swings wide and daylight spills down the steps.",
    stats: `Time ${formatTime(state.time)} (par ${formatTime(state.spec.parSeconds)}) · Steps ${state.steps}\n`
      + `Gems ${state.gemsGot}/${state.maze.gems.length} · Hearts ${"♥".repeat(state.hearts)} · Score ${state.score.toLocaleString()}`,
    button: `Descend to level ${state.level + 1}`,
  };
  syncOverlay();
}

function loseRun() {
  state.playing = false;
  state.finished = true;
  sound.lose();
  state.overlay = {
    kind: "lose",
    title: "The lantern goes out",
    body: "The wraiths claim another bearer. The vault, patient as ever, waits for the next light.",
    stats: `Reached level ${state.level} · Steps ${state.steps} · Score ${state.score.toLocaleString()}`,
    button: "Try the vault again",
  };
  syncOverlay();
}

function hurtByWraith(now) {
  if (now < state.invulnerableUntil || !state.playing) return;
  state.hearts -= 1;
  state.invulnerableUntil = now + 2200;
  state.pathQueue = [];
  state.target = null;
  sound.hurt();
  burst(state.player, "#b78cff", 24);
  if (state.hearts <= 0) { loseRun(); return; }
  toast(`A wraith catches you! ${state.hearts} heart${state.hearts === 1 ? "" : "s"} left — back to the steps.`, now);
  state.player.x = state.maze.start.x;
  state.player.y = state.maze.start.y;
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  reveal();
}

function moveWraiths(now, dt) {
  const { maze } = state;
  for (const wraith of state.wraiths) {
    const speed = 2.1 + state.level * 0.12;
    const dx = wraith.x - wraith.px;
    const dy = wraith.y - wraith.py;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const step = Math.min(dist, speed * dt);
      wraith.px += (dx / dist) * step;
      wraith.py += (dy / dist) * step;
    } else if (state.playing && now >= wraith.nextMoveAt) {
      wraith.nextMoveAt = now + 420;
      const toPlayer = findPath(maze.walls, maze.cols, maze.rows, wraith, state.player);
      let next = null;
      if (toPlayer.length > 1 && toPlayer.length <= 8 && state.rng.chance(0.82)) {
        next = toPlayer[1];
      } else {
        next = state.rng.pick(openNeighbours(maze.walls, maze.cols, maze.rows, wraith.x, wraith.y));
      }
      if (next) { wraith.x = next.x; wraith.y = next.y; }
    }
    if (Math.hypot(wraith.px - state.player.px, wraith.py - state.player.py) < 0.45) {
      hurtByWraith(now);
    }
  }
}

function update(now, dt) {
  if (toastUntil && now > toastUntil) { els.toast.hidden = true; toastUntil = 0; }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.life -= dt * 1.4;
  }
  if (!state.playing) return;
  state.time += dt;

  if (!state.target && state.pathQueue.length) {
    const next = state.pathQueue[0];
    const dir = DIRS.find((d) => state.player.x + d.dx === next.x && state.player.y + d.dy === next.y);
    if (dir && tryStep(dir.name, now)) state.pathQueue.shift();
    else state.pathQueue = [];
  }
  if (!state.target && heldDirs.length) tryStep(heldDirs[heldDirs.length - 1], now);

  state.player.moving = Boolean(state.target);
  if (state.target) {
    const speed = state.bootsTaken ? 9.5 : 7.2;
    const dx = state.target.x - state.player.px;
    const dy = state.target.y - state.player.py;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (step >= dist) {
      state.player.px = state.target.x;
      state.player.py = state.target.y;
      state.player.x = state.target.x;
      state.player.y = state.target.y;
      const arrived = state.target;
      state.target = null;
      reveal();
      enterCell(arrived, now);
    } else {
      state.player.px += (dx / dist) * step;
      state.player.py += (dy / dist) * step;
      reveal();
    }
  }
  moveWraiths(now, dt);
}

function syncOverlay() {
  const overlay = state.overlay;
  els.overlay.hidden = !overlay;
  if (!overlay) return;
  els["overlay-title"].textContent = overlay.title;
  els["overlay-body"].textContent = overlay.body;
  els["overlay-stats"].textContent = overlay.stats || "";
  els["overlay-button"].textContent = overlay.button;
}

function syncHud(now) {
  els["hud-time"].textContent = formatTime(state.time);
  els["hud-steps"].textContent = String(state.steps);
  els["hud-score"].textContent = state.score.toLocaleString();
  els["hud-gems"].textContent = `gems ${state.gemsGot}/${state.maze.gems.length}`;
  els["hud-hearts"].textContent = "♥".repeat(Math.max(0, state.hearts)) + "♡".repeat(Math.max(0, 3 - state.hearts));
  els["hud-keys"].textContent = state.hasKey ? "key: in hand ★" : "key: not yet";
  const total = state.maze.cols * state.maze.rows;
  els["map-percent"].textContent = `${Math.round((state.explored.size / total) * 100)}% charted`;
  els.objective.textContent = state.hasKey
    ? "Key in hand — follow the golden star to the exit."
    : "Find the brass key, then reach the golden exit.";
  const compassWait = Math.ceil((state.compassReadyAt - now) / 1000);
  els["compass-state"].textContent = compassWait > 0
    ? `recharging… ${compassWait}s`
    : `press C — traces the route to the ${state.hasKey ? "exit" : "key"}`;
  els["oil-state"].textContent = now < state.oilUntil
    ? `burning bright: ${Math.ceil((state.oilUntil - now) / 1000)}s of wide light`
    : "pick up flasks to widen your light";
  els["boot-state"].textContent = state.bootsTaken ? "worn — swift steps" : "hidden in deeper levels";
}

function useCompass(now) {
  if (!state.playing || now < state.compassReadyAt) return;
  const goal = state.hasKey ? state.maze.exit : state.maze.key;
  state.compassPath = findPath(state.maze.walls, state.maze.cols, state.maze.rows, state.player, goal);
  state.compassUntil = now + 4200;
  state.compassReadyAt = now + 12000;
  sound.compass();
  toast(state.hasKey ? "The compass traces the way out." : "The compass traces the way to the key.", now);
}

function confirmOverlay() {
  if (!state.overlay) return;
  const kind = state.overlay.kind;
  if (kind === "intro" || kind === "pause") {
    state.overlay = null;
    state.playing = true;
    sound.ensure();
  } else if (kind === "win") {
    startLevel(state.level + 1, state.score, false);
    state.playing = true;
  } else if (kind === "lose") {
    startLevel(1, 0, false);
    state.playing = true;
  }
  syncOverlay();
}

bindInput({
  onDirection(dir) {
    sound.ensure();
    state.pathQueue = [];
    tryStep(dir, performance.now());
  },
  onHeldChange(dirs) { heldDirs = dirs; },
  onBoardClick(px, py) {
    if (!state.playing) return;
    sound.ensure();
    const { tile, ox, oy } = boardGeometry(canvas, state.maze);
    const cell = { x: Math.floor((px - ox) / tile), y: Math.floor((py - oy) / tile) };
    if (cell.x < 0 || cell.y < 0 || cell.x >= state.maze.cols || cell.y >= state.maze.rows) return;
    if (!state.explored.has(keyOf(cell.x, cell.y))) {
      toast("That corridor is still dark — walk closer to chart it.", performance.now());
      return;
    }
    const path = findPath(state.maze.walls, state.maze.cols, state.maze.rows, state.player, cell);
    if (path.length > 1) state.pathQueue = path.slice(1);
  },
  onCompass: () => useCompass(performance.now()),
  onPause() {
    if (state.overlay?.kind === "pause") { confirmOverlay(); return; }
    if (!state.playing) return;
    state.playing = false;
    state.overlay = {
      kind: "pause", title: "Paused",
      body: "The lantern waits, patient as the vault.",
      stats: `Level ${state.level} · Time ${formatTime(state.time)} · Steps ${state.steps} · Score ${state.score.toLocaleString()}`,
      button: "Keep walking",
    };
    syncOverlay();
  },
  onRestart() {
    const keep = state.level > 1 ? state.score : 0;
    startLevel(state.level, keep, false);
    state.playing = true;
    toast("Level restarted — same vault, fresh lantern.", performance.now());
  },
  onSound() {
    const on = sound.toggle();
    els["sound-button"].textContent = on ? "Sound on" : "Sound off";
  },
  onNewRun() {
    startLevel(1, 0, false);
    state.playing = true;
  },
  onConfirm: confirmOverlay,
});

const mode = shotMode();
startLevel(mode ? shotLevel(mode) : 1, 0, !mode);
if (mode) {
  applyShot(state, mode, performance.now());
  reveal();
  syncOverlay();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(now, dt);
  drawGame(ctx, canvas, state, now);
  drawMinimap(minimapCtx, minimap, state);
  syncHud(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for play-testing in the browser console.
window.LanternVault = { get state() { return state; }, startLevel };
