// Canvas rendering: lantern-lit corridors, fog of war, and the filling map.

import { keyOf } from "./maze.js";

export function boardGeometry(canvas, maze) {
  const pad = 26;
  const tile = Math.floor(Math.min((canvas.width - pad * 2) / maze.cols, (canvas.height - pad * 2) / maze.rows));
  return {
    tile,
    ox: Math.round((canvas.width - tile * maze.cols) / 2),
    oy: Math.round((canvas.height - tile * maze.rows) / 2),
  };
}

export function drawGame(ctx, canvas, state, now) {
  const { maze, spec } = state;
  const theme = spec.theme;
  const { tile, ox, oy } = boardGeometry(canvas, maze);
  const px = (x) => ox + x * tile;
  const py = (y) => oy + y * tile;

  ctx.fillStyle = theme.fog;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawBackdropStars(ctx, canvas, state.seed);

  // Explored floor tiles; currently lit tiles burn brighter.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const k = keyOf(x, y);
      if (!state.explored.has(k)) continue;
      const lit = state.visible.has(k);
      ctx.globalAlpha = lit ? 1 : 0.42;
      ctx.fillStyle = (x + y) % 2 ? theme.floor : theme.floorAlt;
      ctx.fillRect(px(x), py(y), tile, tile);
      ctx.strokeStyle = "rgba(255,255,255,0.045)";
      ctx.strokeRect(px(x) + 0.5, py(y) + 0.5, tile - 1, tile - 1);
    }
  }
  ctx.globalAlpha = 1;

  drawCompassTrail(ctx, state, tile, px, py, now);
  drawItems(ctx, state, tile, px, py, now);
  drawWalls(ctx, state, tile, px, py);
  drawExitBeacon(ctx, state, tile, px, py, now);
  for (const wraith of state.wraiths) drawWraith(ctx, state, wraith, tile, px, py, now);
  drawBearer(ctx, state, tile, px, py, now);
  drawLanternGlow(ctx, state, tile, px, py);
  drawParticles(ctx, state);
  drawVignette(ctx, canvas);
}

function drawBackdropStars(ctx, canvas, seed) {
  ctx.save();
  ctx.fillStyle = "rgba(190,205,255,0.5)";
  let s = seed * 31 + 7;
  for (let i = 0; i < 90; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const x = s % canvas.width;
    s = (s * 1103515245 + 12345) % 2147483648;
    const y = s % canvas.height;
    ctx.globalAlpha = 0.12 + (s % 40) / 160;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawWalls(ctx, state, tile, px, py) {
  const { maze, spec } = state;
  const theme = spec.theme;
  const thick = Math.max(5, Math.round(tile * 0.2));
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const k = keyOf(x, y);
      if (!state.explored.has(k)) continue;
      ctx.globalAlpha = state.visible.has(k) ? 1 : 0.45;
      const walls = maze.walls[y][x];
      ctx.fillStyle = theme.wall;
      if (walls[0]) ctx.fillRect(px(x), py(y), tile, thick);
      if (walls[2]) ctx.fillRect(px(x), py(y) + tile - thick, tile, thick);
      if (walls[3]) ctx.fillRect(px(x), py(y), thick, tile);
      if (walls[1]) ctx.fillRect(px(x) + tile - thick, py(y), thick, tile);
      // A lighter cap line makes every wall read as carved stone at a glance.
      ctx.fillStyle = theme.wallTop;
      if (walls[0]) ctx.fillRect(px(x), py(y), tile, 3);
      if (walls[3]) ctx.fillRect(px(x), py(y), 3, tile);
      if (walls[1]) ctx.fillRect(px(x) + tile - 3, py(y), 3, tile);
      if (walls[2]) ctx.fillRect(px(x), py(y) + tile - 3, tile, 3);
    }
  }
  ctx.globalAlpha = 1;
}

function drawCompassTrail(ctx, state, tile, px, py, now) {
  if (!state.compassPath.length || now > state.compassUntil) return;
  ctx.save();
  state.compassPath.forEach((cell, i) => {
    const pulse = 0.55 + 0.45 * Math.sin(now / 160 - i * 0.7);
    ctx.globalAlpha = 0.35 + 0.55 * pulse;
    ctx.fillStyle = "#ffd873";
    ctx.beginPath();
    ctx.arc(px(cell.x) + tile / 2, py(cell.y) + tile / 2, Math.max(3, tile * 0.13), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawItems(ctx, state, tile, px, py, now) {
  const { maze } = state;
  const centre = (cell) => [px(cell.x) + tile / 2, py(cell.y) + tile / 2];
  for (const gem of maze.gems) {
    if (state.gemsTaken.has(keyOf(gem.x, gem.y)) || !state.explored.has(keyOf(gem.x, gem.y))) continue;
    const [cx, cy] = centre(gem);
    drawGem(ctx, cx, cy + Math.sin(now / 300 + gem.x) * 2, tile * 0.3);
  }
  for (const trap of maze.traps) {
    if (!state.explored.has(keyOf(trap.x, trap.y))) continue;
    const [cx, cy] = centre(trap);
    drawTrap(ctx, cx, cy, tile, state.trapsSprung.has(keyOf(trap.x, trap.y)));
  }
  for (const flask of maze.oil) {
    if (state.oilTaken.has(keyOf(flask.x, flask.y)) || !state.explored.has(keyOf(flask.x, flask.y))) continue;
    const [cx, cy] = centre(flask);
    drawOilFlask(ctx, cx, cy, tile);
  }
  if (maze.boots && !state.bootsTaken && state.explored.has(keyOf(maze.boots.x, maze.boots.y))) {
    const [cx, cy] = centre(maze.boots);
    ctx.fillStyle = "#35e0c8";
    ctx.font = `bold ${Math.round(tile * 0.62)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("»", cx, cy);
  }
  if (!state.hasKey && state.explored.has(keyOf(maze.key.x, maze.key.y))) {
    const [cx, cy] = centre(maze.key);
    drawBrassKey(ctx, cx, cy + Math.sin(now / 260) * 2.5, tile);
  }
  drawExitGate(ctx, state, tile, px, py, now);
}

function drawGem(ctx, cx, cy, r) {
  ctx.save();
  ctx.shadowColor = "#35e0c8";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#35e0c8";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.75, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.75, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.75, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTrap(ctx, cx, cy, tile, sprung) {
  ctx.save();
  ctx.strokeStyle = sprung ? "#4c6b4c" : "#7ee081";
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.lineCap = "round";
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * tile * 0.22 - tile * 0.14, cy + tile * 0.26);
    ctx.quadraticCurveTo(cx + i * tile * 0.22, cy - tile * 0.3, cx + i * tile * 0.22 + tile * 0.16, cy + tile * 0.24);
    ctx.stroke();
  }
  if (!sprung) {
    ctx.fillStyle = "#c8ffb0";
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.08, Math.max(2, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOilFlask(ctx, cx, cy, tile) {
  ctx.save();
  ctx.shadowColor = "#ff9d45";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ff9d45";
  ctx.beginPath();
  ctx.arc(cx, cy + tile * 0.1, tile * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - tile * 0.07, cy - tile * 0.3, tile * 0.14, tile * 0.24);
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath();
  ctx.arc(cx, cy + tile * 0.08, tile * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBrassKey(ctx, cx, cy, tile) {
  ctx.save();
  ctx.shadowColor = "#ffc94d";
  ctx.shadowBlur = 16;
  ctx.strokeStyle = "#ffd873";
  ctx.lineWidth = Math.max(3, tile * 0.11);
  ctx.beginPath();
  ctx.arc(cx - tile * 0.16, cy, tile * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + tile * 0.34, cy);
  ctx.moveTo(cx + tile * 0.24, cy);
  ctx.lineTo(cx + tile * 0.24, cy + tile * 0.18);
  ctx.moveTo(cx + tile * 0.34, cy);
  ctx.lineTo(cx + tile * 0.34, cy + tile * 0.24);
  ctx.stroke();
  ctx.restore();
}

function drawExitGate(ctx, state, tile, px, py, now) {
  const { maze } = state;
  if (!state.explored.has(keyOf(maze.exit.x, maze.exit.y))) return;
  const cx = px(maze.exit.x) + tile / 2;
  const cy = py(maze.exit.y) + tile / 2;
  ctx.save();
  const pulse = 0.75 + 0.25 * Math.sin(now / 240);
  ctx.shadowColor = "#ffc94d";
  ctx.shadowBlur = 26 * pulse;
  ctx.fillStyle = state.hasKey ? "#ffe9b0" : "#8a5a33";
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.36, Math.PI, 0);
  ctx.lineTo(cx + tile * 0.36, cy + tile * 0.4);
  ctx.lineTo(cx - tile * 0.36, cy + tile * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = state.hasKey ? "#fff8dc" : "#5d3d20";
  ctx.beginPath();
  ctx.arc(cx, cy + tile * 0.04, tile * 0.25, Math.PI, 0);
  ctx.lineTo(cx + tile * 0.25, cy + tile * 0.4);
  ctx.lineTo(cx - tile * 0.25, cy + tile * 0.4);
  ctx.closePath();
  ctx.fill();
  if (!state.hasKey) {
    ctx.strokeStyle = "#2b1c0d";
    ctx.lineWidth = Math.max(2, tile * 0.07);
    for (const off of [-0.14, 0, 0.14]) {
      ctx.beginPath();
      ctx.moveTo(cx + off * tile, cy - tile * 0.18);
      ctx.lineTo(cx + off * tile, cy + tile * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawExitBeacon(ctx, state, tile, px, py, now) {
  // The way out is always worth finding: its light leaks through the dark.
  const { maze } = state;
  const cx = px(maze.exit.x) + tile / 2;
  const cy = py(maze.exit.y) + tile / 2;
  ctx.save();
  const pulse = 0.7 + 0.3 * Math.sin(now / 300);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 2.1);
  glow.addColorStop(0, `rgba(255, 201, 77, ${0.5 * pulse})`);
  glow.addColorStop(1, "rgba(255, 201, 77, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd873";
  ctx.font = `bold ${Math.round(tile * 0.55)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", cx, cy - tile * 0.62);
  ctx.font = `bold ${Math.max(10, Math.round(tile * 0.3))}px Georgia, serif`;
  ctx.fillText("EXIT", cx, cy + tile * 0.72);
  ctx.restore();
}

function drawBearer(ctx, state, tile, px, py, now) {
  const cx = px(state.player.px) + tile / 2;
  const cy = py(state.player.py) + tile / 2;
  const bob = state.player.moving ? Math.abs(Math.sin(now / 90)) * tile * 0.06 : 0;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.36, tile * 0.3, tile * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak
  ctx.fillStyle = "#2e8f86";
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.42 - bob);
  ctx.quadraticCurveTo(cx + tile * 0.36, cy - tile * 0.1, cx + tile * 0.3, cy + tile * 0.38);
  ctx.lineTo(cx - tile * 0.3, cy + tile * 0.38);
  ctx.quadraticCurveTo(cx - tile * 0.36, cy - tile * 0.1, cx, cy - tile * 0.42 - bob);
  ctx.fill();
  ctx.fillStyle = "#37b3a6";
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.42 - bob);
  ctx.quadraticCurveTo(cx + tile * 0.2, cy, cx + tile * 0.14, cy + tile * 0.38);
  ctx.lineTo(cx - tile * 0.05, cy + tile * 0.38);
  ctx.quadraticCurveTo(cx - tile * 0.1, cy, cx, cy - tile * 0.42 - bob);
  ctx.fill();
  // Hood and face
  ctx.fillStyle = "#f2c99a";
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.22 - bob, tile * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1f6f68";
  ctx.lineWidth = Math.max(3, tile * 0.1);
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.22 - bob, tile * 0.21, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  ctx.fillStyle = "#223";
  const look = state.player.face === "left" ? -1 : state.player.face === "right" ? 1 : 0;
  ctx.beginPath();
  ctx.arc(cx - tile * 0.06 + look * 2, cy - tile * 0.22 - bob, 2.2, 0, Math.PI * 2);
  ctx.arc(cx + tile * 0.06 + look * 2, cy - tile * 0.22 - bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand
  const lx = cx + tile * 0.36, ly = cy + tile * 0.12 - bob;
  ctx.shadowColor = "#ffc94d";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#ffd873";
  ctx.fillRect(lx - tile * 0.1, ly - tile * 0.14, tile * 0.2, tile * 0.28);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#8a5a33";
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - tile * 0.1, ly - tile * 0.14, tile * 0.2, tile * 0.28);
  ctx.restore();
}

function drawWraith(ctx, state, wraith, tile, px, py, now) {
  if (!state.visible.has(keyOf(wraith.x, wraith.y))) return;
  const cx = px(wraith.px) + tile / 2;
  const cy = py(wraith.py) + tile / 2 + Math.sin(now / 220 + wraith.phase) * tile * 0.07;
  ctx.save();
  ctx.shadowColor = "#b78cff";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "rgba(183, 140, 255, 0.92)";
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.12, tile * 0.3, Math.PI, 0);
  ctx.lineTo(cx + tile * 0.3, cy + tile * 0.34);
  for (let i = 0; i < 4; i++) {
    const x = cx + tile * 0.3 - (i + 0.5) * tile * 0.15;
    ctx.lineTo(x, cy + tile * (i % 2 ? 0.34 : 0.18));
  }
  ctx.lineTo(cx - tile * 0.3, cy + tile * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#1d1033";
  ctx.beginPath();
  ctx.arc(cx - tile * 0.11, cy - tile * 0.14, tile * 0.055, 0, Math.PI * 2);
  ctx.arc(cx + tile * 0.11, cy - tile * 0.14, tile * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.05, tile * 0.07, tile * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLanternGlow(ctx, state, tile, px, py) {
  const cx = px(state.player.px) + tile / 2;
  const cy = py(state.player.py) + tile / 2;
  const radius = tile * state.sightNow;
  const glow = ctx.createRadialGradient(cx, cy, tile * 0.4, cx, cy, radius);
  glow.addColorStop(0, "rgba(255, 214, 120, 0.20)");
  glow.addColorStop(0.55, "rgba(255, 190, 90, 0.07)");
  glow.addColorStop(1, "rgba(255, 190, 90, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVignette(ctx, canvas) {
  const v = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, canvas.height * 0.42,
    canvas.width / 2, canvas.height / 2, canvas.width * 0.72);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

export function drawMinimap(ctx, canvas, state) {
  const { maze, spec } = state;
  ctx.fillStyle = "#0a0d1d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tile = Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
  const ox = (canvas.width - tile * maze.cols) / 2;
  const oy = (canvas.height - tile * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored.has(keyOf(x, y))) continue;
      ctx.fillStyle = state.visible.has(keyOf(x, y)) ? "#46538a" : "#2a3358";
      ctx.fillRect(ox + x * tile + 0.5, oy + y * tile + 0.5, tile - 1, tile - 1);
    }
  }
  const dot = (cell, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cell.x + 0.5) * tile, oy + (cell.y + 0.5) * tile, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gem of maze.gems) {
    if (!state.gemsTaken.has(keyOf(gem.x, gem.y)) && state.explored.has(keyOf(gem.x, gem.y))) dot(gem, "#35e0c8", 2.4);
  }
  if (!state.hasKey && state.explored.has(keyOf(maze.key.x, maze.key.y))) dot(maze.key, "#ffd873", 3.4);
  // Exit star is charted from the start: the way out is always marked.
  ctx.fillStyle = "#ffc94d";
  ctx.font = `bold ${Math.max(11, tile)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", ox + (maze.exit.x + 0.5) * tile, oy + (maze.exit.y + 0.5) * tile);
  dot(state.player, "#ffffff", 3.8);
  ctx.strokeStyle = spec.theme.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * tile, oy + (state.player.y + 0.5) * tile, 6, 0, Math.PI * 2);
  ctx.stroke();
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}
