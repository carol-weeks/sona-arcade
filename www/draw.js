// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade: pictures of the four games. Copyright (C) 2026 carol.
// Drawing goes through a small "pen" so the same code draws with Cairo on
// Linux and with a canvas on phones and Windows. All characters are original.
"use strict";

var PALETTES = {
  normal: { bg: [0.08, 0.1, 0.2], text: [1, 1, 1], wall: [0.25, 0.45, 0.25], wallDungeon: [0.35, 0.33, 0.4], floor: [0.55, 0.78, 0.45],
    floorDungeon: [0.22, 0.22, 0.28], grass: [0.45, 0.72, 0.35], water: [0.2, 0.45, 0.9], rock: [0.6, 0.5, 0.4], door: [0.6, 0.35, 0.1],
    gate: [0.7, 0.4, 1], hero: [0.95, 0.88, 0.75], heroCoat: [0.8, 0.35, 0.12], heroDark: [0.35, 0.15, 0.08], light: [1, 0.95, 0.5], gold: [1, 0.85, 0.1],
    red: [0.9, 0.2, 0.2], blue: [0.25, 0.5, 1], green: [0.2, 0.8, 0.3], purple: [0.7, 0.3, 0.9], slime: [0.35, 0.75, 0.85], bat: [0.75, 0.7, 0.9],
    goblin: [0.45, 0.6, 0.15], boss: [0.85, 0.15, 0.4], shell: [0.3, 0.55, 0.3], sky: [0.5, 0.75, 1], mountain: [0.5, 0.45, 0.42], ledge: [0.4, 0.28, 0.15],
    ladder: [0.85, 0.65, 0.3], boulder: [0.45, 0.42, 0.4], track: [0.15, 0.15, 0.3], lane: [0.6, 0.6, 0.9], dark: [0, 0, 0], white: [1, 1, 1] },
  contrast: { bg: [0, 0, 0], text: [1, 1, 1], wall: [1, 1, 1], wallDungeon: [1, 1, 1], floor: [0, 0, 0], floorDungeon: [0, 0, 0], grass: [0, 0.2, 0],
    water: [0, 0.4, 1], rock: [1, 0.6, 0], door: [1, 0.6, 0], gate: [1, 0, 1], hero: [1, 1, 1], heroCoat: [0, 1, 1], heroDark: [0, 0.6, 0.6], light: [1, 1, 0], gold: [1, 1, 0],
    red: [1, 0.3, 0.3], blue: [0.4, 0.6, 1], green: [0.3, 1, 0.3], purple: [1, 0.4, 1], slime: [0.3, 1, 0.3], bat: [1, 0.4, 1], goblin: [1, 1, 0], shell: [0.3, 1, 0.3],
    boss: [1, 0.2, 0.2], sky: [0, 0, 0], mountain: [0.2, 0.2, 0.2], ledge: [1, 1, 1], ladder: [1, 1, 0], boulder: [1, 0.5, 0.2], track: [0, 0, 0],
    lane: [1, 1, 1], dark: [0, 0, 0], white: [1, 1, 1] }
};

var drawGame = function (game, pen, w, h, contrast) {
  const P = PALETTES[contrast ? "contrast" : "normal"];
  pen.rect(0, 0, w, h, P.bg);
  if (game instanceof KeepGame) drawKeep(game, pen, w, h, P);
  else if (game instanceof PartyGame) drawParty(game, pen, w, h, P);
  else if (game instanceof PeakGame) drawPeak(game, pen, w, h, P);
  else if (game instanceof CometGame) drawComet(game, pen, w, h, P);
  else if (game instanceof MazeGame) drawMaze(game, pen, w, h, P);
  else if (game instanceof StackGame) drawStack(game, pen, w, h, P);
  else if (game instanceof TilesGame) drawTiles(game, pen, w, h, P);
};

function hud(pen, w, text, P) {
  pen.rect(0, 0, w, 34, [0, 0, 0]);
  pen.text(text, 10, 24, 18, P.text, "left");
}

// Rowan: a red panda ranger with a striped tail, white face marks and a lantern staff.
function drawRowan(pen, x, y, s, P, facing) {
  const fx = { left: -1, right: 1, up: 0, down: 0 }[facing || "down"], fy = { up: -1, down: 1, left: 0, right: 0 }[facing || "down"];
  const tx = x - (fx || 0.6) * s * 0.3, ty = y + s * 0.25 - fy * s * 0.1;   // tail, behind
  pen.circle(tx, ty, s * 0.14, P.heroCoat); pen.circle(tx - (fx || 0.6) * s * 0.1, ty + s * 0.05, s * 0.1, P.heroDark);
  pen.circle(x, y + s * 0.12, s * 0.26, P.heroCoat);                       // body
  pen.circle(x - s * 0.17, y - s * 0.33, s * 0.08, P.heroCoat); pen.circle(x + s * 0.17, y - s * 0.33, s * 0.08, P.heroCoat); // ears
  pen.circle(x, y - s * 0.18, s * 0.19, P.heroCoat);                       // head
  pen.circle(x - s * 0.08, y - s * 0.2, s * 0.06, P.hero); pen.circle(x + s * 0.08, y - s * 0.2, s * 0.06, P.hero); // face marks
  pen.circle(x - s * 0.08, y - s * 0.19, s * 0.025, P.dark); pen.circle(x + s * 0.08, y - s * 0.19, s * 0.025, P.dark);
  const lx = x + (fx || 1) * s * 0.36, ly = y - s * 0.05 + fy * s * 0.2;    // staff and lantern
  pen.line(lx, ly + s * 0.35, lx, ly - s * 0.1, P.heroDark, 3);
  pen.circle(lx, ly - s * 0.16, s * 0.11, P.light); pen.circle(lx, ly - s * 0.16, s * 0.05, P.gold);
}

function drawKeep(g, pen, w, h, P) {
  hud(pen, w, g.roomName() + "   Hearts " + g.hearts + "/" + g.maxHearts + "   Keys " + g.keys + "   Bombs " + g.bombs + "   Crystals " + g.crystals + "/3", P);
  const top = 40, s = Math.floor(Math.min(w / g.W, (h - top) / g.H)), ox = Math.floor((w - s * g.W) / 2);
  const dungeon = g.area !== "valley";
  for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
    const t = g.grid[y][x], X = ox + x * s, Y = top + y * s, cx = X + s / 2, cy = Y + s / 2;
    pen.rect(X, Y, s, s, t === "," ? P.grass : (dungeon ? P.floorDungeon : P.floor));
    if (t === "#") { pen.rect(X, Y, s, s, dungeon ? P.wallDungeon : P.wall); if (!dungeon) pen.circle(cx, cy, s * 0.38, P.green); }
    else if (t === "~") { pen.rect(X, Y, s, s, P.water); pen.line(X + s * 0.2, cy, X + s * 0.8, cy, P.white, 2); }
    else if (t === "c") { pen.rect(X, Y, s, s, P.rock); pen.line(X + s * 0.3, Y + s * 0.2, X + s * 0.6, Y + s * 0.8, P.dark, 3); }
    else if (t === "D") { pen.rect(X + s * 0.1, Y, s * 0.8, s, P.door); pen.circle(cx, cy, s * 0.1, P.gold); }
    else if (t === "=") { pen.rect(X, Y, s, s, P.gate); pen.text("=", cx, cy + s * 0.2, s * 0.6, P.white, "center"); }
    else if ("123<".includes(t)) { pen.rect(X + s * 0.15, Y + s * 0.1, s * 0.7, s * 0.8, P.dark); pen.text(t === "<" ? "Out" : "Door", cx, cy + 5, s * 0.25, P.white, "center"); }
    else if (t === "k") { pen.circle(X + s * 0.35, cy, s * 0.14, P.gold); pen.line(X + s * 0.45, cy, X + s * 0.8, cy, P.gold, 4); }
    else if (t === "b") { pen.circle(cx, cy, s * 0.25, P.dark); pen.line(cx, cy - s * 0.25, cx + s * 0.15, cy - s * 0.4, P.red, 3); }
    else if (t === "h" || t === "H") { pen.circle(cx - s * 0.12, cy - s * 0.05, s * 0.15, P.red); pen.circle(cx + s * 0.12, cy - s * 0.05, s * 0.15, P.red); pen.poly([[cx - s * 0.26, cy], [cx + s * 0.26, cy], [cx, cy + s * 0.3]], P.red); if (t === "H") pen.text("+", cx, cy + 4, s * 0.3, P.white, "center"); }
    else if (t === "$") pen.poly([[cx, cy - s * 0.3], [cx + s * 0.2, cy], [cx, cy + s * 0.3], [cx - s * 0.2, cy]], P.blue);
    else if (t === "C") { pen.poly([[cx, cy - s * 0.4], [cx + s * 0.25, cy], [cx, cy + s * 0.4], [cx - s * 0.25, cy]], P.light); }
    else if (t === "i") { pen.rect(X + s * 0.2, Y + s * 0.2, s * 0.6, s * 0.4, P.door); pen.rect(cx - 2, Y + s * 0.6, 4, s * 0.3, P.door); }
    else if (t === "o") { pen.circle(cx + s * 0.3, cy, s * 0.1, P.green); pen.circle(cx, cy, s * 0.3, P.shell); pen.circle(cx, cy, s * 0.15, P.green); pen.line(cx - s * 0.3, cy, cx + s * 0.3, cy, P.dark, 1); pen.text("Thistle", cx, Y + s - 3, s * 0.22, P.white, "center"); }
  }
  for (const m of g.monsters) {
    const cx = ox + m.x * s + s / 2, cy = top + m.y * s + s / 2;
    if (m.kind === "s") {          // puddle blob: a wobbly drop of water
      pen.circle(cx, cy + s * 0.12, s * 0.3, P.slime); pen.poly([[cx - s * 0.18, cy], [cx, cy - s * 0.35], [cx + s * 0.18, cy]], P.slime);
    } else if (m.kind === "v") {   // flitter moth: four soft wings
      pen.circle(cx - s * 0.2, cy - s * 0.1, s * 0.17, P.bat); pen.circle(cx + s * 0.2, cy - s * 0.1, s * 0.17, P.bat);
      pen.circle(cx - s * 0.15, cy + s * 0.15, s * 0.12, P.bat); pen.circle(cx + s * 0.15, cy + s * 0.15, s * 0.12, P.bat);
      pen.rect(cx - s * 0.04, cy - s * 0.25, s * 0.08, s * 0.5, P.heroDark);
    } else if (m.kind === "g") {   // thornling: a ball of thorns
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; pen.poly([[cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.42], [cx + Math.cos(a + 0.4) * s * 0.2, cy + Math.sin(a + 0.4) * s * 0.2], [cx + Math.cos(a - 0.4) * s * 0.2, cy + Math.sin(a - 0.4) * s * 0.2]], P.goblin); }
      pen.circle(cx, cy, s * 0.25, P.goblin);
    } else {                       // the bosses: a newt, a moth queen, a shadow dragon
      const look = { cave: [0.35, 0.65, 0.3], frost: [0.8, 0.9, 1], tower: [0.35, 0.15, 0.5] }[g.area] || P.boss;
      if (g.area !== "cave") { pen.poly([[cx, cy], [cx - s * 0.6, cy - s * 0.45], [cx - s * 0.45, cy + s * 0.2]], look); pen.poly([[cx, cy], [cx + s * 0.6, cy - s * 0.45], [cx + s * 0.45, cy + s * 0.2]], look); }
      else pen.rect(cx - s * 0.5, cy + s * 0.05, s, s * 0.18, look);
      pen.circle(cx, cy, s * 0.36, look);
      if (g.area === "tower") pen.poly([[cx - s * 0.2, cy - s * 0.3], [cx - s * 0.1, cy - s * 0.55], [cx, cy - s * 0.3]], P.red);
    }
    const eye = m.kind === "X" ? P.red : P.white;
    pen.circle(cx - s * 0.09, cy - s * 0.05, s * 0.05, eye); pen.circle(cx + s * 0.09, cy - s * 0.05, s * 0.05, eye);
  }
  drawRowan(pen, ox + g.x * s + s / 2, top + g.y * s + s / 2, s, P, g.facing);
}

var PARTY_COLORS = ["red", "goldBrown", "blue", "purple"];
function drawParty(g, pen, w, h, P) {
  hud(pen, w, g.boardInfo.name + "   Round " + g.round + " of " + g.rounds + "   " + g.players.map(p => p.short + " " + p.stars + "★ " + p.coins + "c").join("   "), P);
  const n = g.board.length, cx = w / 2, cy = 40 + (h - 40) / 2, R = Math.min(w, h - 40) * 0.4, s = Math.max(12, R * 0.12);
  const col = { B: P.blue, R: P.red, L: P.green, U: P.purple, S: P.gold, I: [0.75, 0.95, 1], V: [1, 0.5, 0.1] };
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i / n * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    pen.circle(x, y, s, col[g.board[i]]);
    if (i === g.star) { pen.circle(x, y, s * 0.7, P.light); pen.text("★", x, y + s * 0.35, s, P.dark, "center"); }
    if (i === 0) pen.text("Start", x, y - s - 4, s * 0.8, P.text, "center");
  }
  const tok = [[0.6, 0.6, 0.65], [0.35, 0.8, 0.3], [0.95, 0.3, 0.25], [0.8, 0.6, 0.35]];
  g.players.forEach((p, k) => {
    const a = -Math.PI / 2 + p.pos / n * Math.PI * 2, x = cx + Math.cos(a) * (R - s * 2 - k * s * 0.6), y = cy + Math.sin(a) * (R - s * 2 - k * s * 0.6);
    pen.circle(x, y, s * 0.55, tok[k]);
    pen.text(p.short[0], x, y + s * 0.2, s * 0.6, P.dark, "center");
  });
  const cur = g.mini ? PARTY_GAMES[g.mini.kind].name : g.p.name + "'s turn";
  pen.text(cur, cx, cy - 10, Math.max(16, R * 0.11), P.text, "center");
  if (g.mini && g.mini.kind === "catch" && g.mini.side !== null) pen.text("★", cx + [-1, 0, 1][g.mini.side] * R * 0.45, cy + 40, R * 0.25, P.light, "center");
  if (g.mini && g.mini.kind === "count" && g.mini.asking) pen.text("Your count: " + g.mini.guess, cx, cy + 30, Math.max(16, R * 0.1), P.text, "center");
  if (g.prompt && g.p.human) pen.text("Y = yes   N = no", cx, cy + 30, Math.max(14, R * 0.09), P.text, "center");
}

// Tuck: a sandy pika.  Rumbold: a stone giant.  Dot: a shaggy baby yak.
function drawPeak(g, pen, w, h, P) {
  hud(pen, w, g.L.name + "   Lives " + g.lives + "   Score " + g.score + "   Bonus " + g.bonus, P);
  const top = 50, lh = (h - top - 20) / PEAK_LEDGES, sw = (w - 40) / PEAK_W, X = x => 20 + x * sw + sw / 2;
  const Y = f => h - 20 - f * lh;
  pen.poly([[0, h], [w * 0.5, top], [w, h]], P.mountain);
  for (const [f, x] of g.L.ladders) {
    pen.line(X(x) - sw * 0.25, Y(f), X(x) - sw * 0.25, Y(f + 1), P.ladder, 3);
    pen.line(X(x) + sw * 0.25, Y(f), X(x) + sw * 0.25, Y(f + 1), P.ladder, 3);
    for (let r = 1; r < 5; r++) pen.line(X(x) - sw * 0.25, Y(f) - r * lh / 5, X(x) + sw * 0.25, Y(f) - r * lh / 5, P.ladder, 2);
  }
  for (let f = 0; f < PEAK_LEDGES; f++) pen.rect(20, Y(f), w - 40, 8, P.ledge);
  for (const gm of g.gems) pen.poly([[X(gm.x), Y(gm.ledge) - 22], [X(gm.x) + 7, Y(gm.ledge) - 12], [X(gm.x), Y(gm.ledge) - 2], [X(gm.x) - 7, Y(gm.ledge) - 12]], P.blue);
  // Rumbold and Dot on the top ledge
  const ty = Y(PEAK_LEDGES - 1);
  // Rumbold: a tall stone giant made of blocks, with glowing green eyes.
  pen.rect(X(0) - lh * 0.22, ty - lh * 0.75, lh * 0.44, lh * 0.5, P.boulder); pen.rect(X(0) - lh * 0.16, ty - lh * 0.95, lh * 0.32, lh * 0.22, P.boulder);
  pen.circle(X(0) - lh * 0.07, ty - lh * 0.85, 3.5, P.green); pen.circle(X(0) + lh * 0.07, ty - lh * 0.85, 3.5, P.green);
  pen.rect(X(0) - lh * 0.2, ty - lh * 0.25, lh * 0.12, lh * 0.25, P.boulder); pen.rect(X(0) + lh * 0.08, ty - lh * 0.25, lh * 0.12, lh * 0.25, P.boulder);
  // Dot: a shaggy dark baby yak with little curved horns.
  const dx = X(PEAK_W - 1), dy = ty - lh * 0.22, yak = P.ledge === P.white ? P.gold : [0.3, 0.2, 0.15];
  pen.circle(dx, dy, lh * 0.18, yak); pen.circle(dx - lh * 0.15, dy - lh * 0.08, lh * 0.1, yak);
  pen.line(dx - lh * 0.2, dy - lh * 0.15, dx - lh * 0.25, dy - lh * 0.25, P.white, 2); pen.line(dx - lh * 0.1, dy - lh * 0.16, dx - lh * 0.05, dy - lh * 0.26, P.white, 2);
  pen.text("Dot", dx, ty - lh * 0.55, 12, P.text, "center");
  for (const b of g.boulders) {
    const y = b.ladder ? Y(b.ledge) + lh * (2 - b.ladder) / 2 : Y(b.ledge);
    pen.circle(X(b.x), y - sw * 0.35, Math.min(sw, lh) * 0.32, P.boulder);
  }
  const py = Y(g.ledge) - g.rung * lh / 3 - (g.air > 0 ? lh * 0.35 : 0) - lh * 0.22;
  if (!(g.dying > 0 && Math.floor(g.dying * 8) % 2)) {
    // Tuck: a small round sandy pika with big round ears and no tail.
    const r = Math.min(sw, lh), fur = P.ledge === P.white ? P.hero : [0.78, 0.65, 0.48];
    pen.circle(X(g.x) - r * 0.2, py - r * 0.32, r * 0.13, fur); pen.circle(X(g.x) + r * 0.2, py - r * 0.32, r * 0.13, fur);
    pen.circle(X(g.x) - r * 0.2, py - r * 0.32, r * 0.07, P.red); pen.circle(X(g.x) + r * 0.2, py - r * 0.32, r * 0.07, P.red);
    pen.circle(X(g.x), py, r * 0.32, fur);
    pen.circle(X(g.x) - r * 0.1, py - r * 0.05, r * 0.04, P.dark); pen.circle(X(g.x) + r * 0.1, py - r * 0.05, r * 0.04, P.dark);
  }
}

// Skye: a purple swift with orange wings, seen from behind on a three-lane track.
function drawComet(g, pen, w, h, P) {
  hud(pen, w, g.zone.name + "   Lives " + g.lives + "   Sparks " + g.sparks + "   Score " + g.score, P);
  const top = 40, lw = w / 3, rowH = (h - top) / 14;
  pen.rect(0, top, w, h - top, P.track);
  for (let l = 1; l < 3; l++) pen.line(l * lw, top, l * lw, h, P.lane, 2);
  const py = h - rowH * 1.5;
  const col = { spark: P.gold, spike: P.red, bar: P.purple, wall: P.white, spring: P.green };
  for (let i = g.next; i < g.rows.length; i++) {
    const o = g.rows[i], ahead = o.row - g.pos;
    if (ahead > 13) break;
    if (o.done || ahead < -1) continue;
    const x = o.lane * lw + lw / 2, y = py - ahead * rowH;
    if (o.type === "spark") pen.circle(x, y, rowH * 0.25, col.spark);
    else if (o.type === "spike") pen.poly([[x - lw * 0.3, y + rowH * 0.3], [x, y - rowH * 0.4], [x + lw * 0.3, y + rowH * 0.3]], col.spike);
    else if (o.type === "bar") pen.rect(x - lw * 0.45, y - rowH * 0.5, lw * 0.9, rowH * 0.25, col.bar);
    else if (o.type === "wall") pen.rect(x - lw * 0.4, y - rowH * 0.6, lw * 0.8, rowH * 0.9, col.wall);
    else if (o.type === "bubble") { pen.circle(x, y, rowH * 0.35, [0.5, 0.85, 1]); pen.circle(x - rowH * 0.1, y - rowH * 0.1, rowH * 0.08, P.white); }
    else if (o.type === "bolt") pen.poly([[x - lw * 0.1, y - rowH * 0.7], [x + lw * 0.15, y - rowH * 0.1], [x, y - rowH * 0.1], [x + lw * 0.1, y + rowH * 0.5], [x - lw * 0.15, y], [x, y]], P.gold);
    else if (o.type === "gust") { for (let l = 0; l < 3; l++) pen.line(l * lw + lw * 0.2, y, l * lw + lw * 0.8, y + o.push * 6, P.white, 2); }
    else pen.rect(x - lw * 0.2, y - rowH * 0.1, lw * 0.4, rowH * 0.3, col.spring);
  }
  const x = g.lane * lw + lw / 2, up = g.air > 0 ? rowH * 0.8 : 0, low = g.duck > 0 ? 0.6 : 1;
  if (!(g.hitT > 0 && Math.floor(g.hitT * 8) % 2)) {
    const body = P.track === P.dark ? P.purple : [0.45, 0.25, 0.7], wing = [1, 0.55, 0.15], span = lw * 0.38 * low;
    for (const side of [-1, 1]) pen.poly([[x, py - up - rowH * 0.3], [x + side * span, py - up + rowH * 0.05], [x + side * span * 0.25, py - up + rowH * 0.4]], wing);
    pen.circle(x, py - up, rowH * 0.32 * low, body);
    pen.poly([[x - rowH * 0.15, py - up + rowH * 0.25], [x, py - up + rowH * 0.7 * low], [x + rowH * 0.15, py - up + rowH * 0.25]], body);  // forked tail
    pen.circle(x, py - up - rowH * 0.3 * low, rowH * 0.18, body);
  }
  if (g.started > 0) pen.text("Ready!", w / 2, h / 2, 40, P.text, "center");
}

// Kip: a round golden hamster with puffy cheeks.  The beetles: shelled bugs with six legs.
function drawMaze(g, pen, w, h, P) {
  hud(pen, w, g.M.name + "   Lives " + g.lives + "   Berries " + g.berries + "   Score " + g.score + (g.sleepy > 0 ? "   Sleepy!" : ""), P);
  const top = 40, s = Math.floor(Math.min(w / g.W, (h - top) / g.H)), ox = Math.floor((w - s * g.W) / 2);
  const hedge = P.track === P.dark ? P.wall : [0.15, 0.4, 0.2];
  for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
    const t = g.grid[y][x], X = ox + x * s, Y = top + y * s, cx = X + s / 2, cy = Y + s / 2;
    if (t === "#") { pen.rect(X, Y, s, s, hedge); pen.circle(cx, cy, s * 0.3, P.green); }
    else if (t === ".") pen.circle(cx, cy, s * 0.11, P.purple);
    else if (t === "o") { pen.circle(cx, cy, s * 0.25, P.gold); pen.circle(cx, cy, s * 0.12, P.light); }
    else if (t === "-") pen.rect(X, cy - 2, s, 4, P.white);
    else if (t === "T") { pen.circle(cx, cy, s * 0.4, P.purple); pen.circle(cx, cy, s * 0.25, P.bg); pen.circle(cx, cy, s * 0.12, P.light); }
  }
  if (g.acorn) { const ax = ox + g.acorn[0] * s + s / 2, ay = top + g.acorn[1] * s + s / 2; pen.circle(ax, ay + s * 0.08, s * 0.25, P.gold); pen.rect(ax - s * 0.25, ay - s * 0.2, s * 0.5, s * 0.15, [0.5, 0.3, 0.1]); }
  const colors = [[0.9, 0.25, 0.2], [0.2, 0.75, 0.85], [0.95, 0.6, 0.15], [0.7, 0.4, 0.95]];
  for (const e of g.beetles) {
    const cx = ox + e.x * s + s / 2, cy = top + e.y * s + s / 2;
    if (e.mode === "home") { pen.circle(cx - s * 0.1, cy, s * 0.07, P.white); pen.circle(cx + s * 0.1, cy, s * 0.07, P.white); continue; }
    const col = e.mode === "sleepy" ? (g.sleepy < 2 && Math.floor(g.sleepy * 6) % 2 ? P.white : [0.45, 0.5, 0.75]) : colors[e.i];
    for (const side of [-1, 1]) for (const k of [-1, 0, 1]) pen.line(cx, cy + k * s * 0.15, cx + side * s * 0.42, cy + k * s * 0.22, P.dark === P.bg ? col : [0.1, 0.1, 0.1], 2);
    pen.circle(cx, cy, s * 0.3, col);
    pen.line(cx, cy - s * 0.3, cx, cy + s * 0.3, P.dark, 1);
    pen.circle(cx, cy - s * 0.3, s * 0.13, col);
    if (e.mode === "sleepy") pen.text("z", cx + s * 0.3, cy - s * 0.3, s * 0.35, P.white, "center");
    else { pen.circle(cx - s * 0.06, cy - s * 0.33, s * 0.04, P.white); pen.circle(cx + s * 0.06, cy - s * 0.33, s * 0.04, P.white); }
  }
  if (!(g.caughtT > 0 && Math.floor(g.caughtT * 8) % 2)) {
    const cx = ox + g.kip.x * s + s / 2, cy = top + g.kip.y * s + s / 2, fur = P.track === P.dark ? P.gold : [0.92, 0.7, 0.35];
    pen.circle(cx - s * 0.2, cy - s * 0.25, s * 0.1, fur); pen.circle(cx + s * 0.2, cy - s * 0.25, s * 0.1, fur);
    pen.circle(cx, cy + s * 0.04, s * 0.32, fur);
    pen.circle(cx - s * 0.18, cy + s * 0.08, s * 0.11, P.white); pen.circle(cx + s * 0.18, cy + s * 0.08, s * 0.11, P.white);
    pen.circle(cx - s * 0.1, cy - s * 0.06, s * 0.04, P.dark); pen.circle(cx + s * 0.1, cy - s * 0.06, s * 0.04, P.dark);
    pen.circle(cx, cy + s * 0.04, s * 0.04, [0.9, 0.4, 0.5]);
  }
  if (g.started > 0) pen.text("Ready!", w / 2, top + (h - top) / 2, 40, P.text, "center");
}

var STACK_COLORS = { bar: [0.3, 0.8, 0.95], square: [0.98, 0.85, 0.2], tee: [0.7, 0.4, 0.95], hookL: [0.25, 0.45, 0.95], hookR: [0.98, 0.55, 0.15], stepL: [0.9, 0.3, 0.3], stepR: [0.35, 0.85, 0.35] };
function drawStack(g, pen, w, h, P) {
  hud(pen, w, "Level " + g.lvl + "   Rows " + g.lines + "/100   Score " + g.score, P);
  const top = 44, s = Math.floor(Math.min((w * 0.6) / STACK_W, (h - top - 8) / STACK_H)), ox = Math.floor((w - s * STACK_W) / 2 - s * 2);
  pen.rect(ox - 4, top - 4, s * STACK_W + 8, s * STACK_H + 8, P.text);
  pen.rect(ox, top, s * STACK_W, s * STACK_H, P.track === P.dark ? P.dark : [0.1, 0.1, 0.2]);
  const cell = (x, y, c) => { if (y < 0) return; pen.rect(ox + x * s + 1, top + y * s + 1, s - 2, s - 2, c); pen.rect(ox + x * s + 3, top + y * s + 3, s * 0.3, s * 0.3, P.white); };
  for (let y = 0; y < STACK_H; y++) for (let x = 0; x < STACK_W; x++) if (g.grid[y][x]) cell(x, y, STACK_COLORS[g.grid[y][x]]);
  if (g.piece) {
    const d = g.dropDistance(), ghost = Object.assign({}, g.piece, { y: g.piece.y + d });
    for (const [x, y] of g.cells(ghost)) if (y >= 0) { pen.rect(ox + x * s + 2, top + y * s + 2, s - 4, 3, P.text); pen.rect(ox + x * s + 2, top + y * s + s - 5, s - 4, 3, P.text); }
    for (const [x, y] of g.cells()) cell(x, y, STACK_COLORS[g.piece.kind]);
  }
  const nx = ox + s * STACK_W + s, ny = top + s;
  pen.text("Next", nx, ny, Math.max(14, s * 0.7), P.text, "left");
  for (const [x, y] of STACK_SHAPES[g.next].cells) pen.rect(nx + x * s * 0.8, ny + s * 0.6 + y * s * 0.8, s * 0.8 - 2, s * 0.8 - 2, STACK_COLORS[g.next]);
  if (g.started > 0) pen.text("Ready!", ox + s * STACK_W / 2, top + s * STACK_H / 2, 40, P.text, "center");
}

// Moon Tiles: ivory tiles with big, clear labels. Upper layers sit a little up and left.
function drawTiles(g, pen, w, h, P) {
  hud(pen, w, g.layout.name + "   Tiles " + g.tiles.length + "   Score " + g.score, P);
  const [w0, h0] = g.layout.layers[0], top = 50;
  const tw = Math.floor(Math.min((w - 40) / (w0 + 0.6), (h - top - 20) / (h0 * 1.3 + 0.6))), th = Math.floor(tw * 1.3), lift = Math.max(3, tw * 0.12);
  const ox = Math.floor((w - tw * w0) / 2), oy = top + 10;
  const cur = g.current(), suitCol = { dots: [0.1, 0.4, 0.8], bamboo: [0.1, 0.55, 0.25], characters: [0.75, 0.1, 0.15], winds: [0.15, 0.15, 0.15], dragons: [0.75, 0.1, 0.15], flowers: [0.7, 0.2, 0.6], seasons: [0.75, 0.45, 0.05] };
  const order = g.tiles.slice().sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  for (const t of order) {
    const k = g.kind(t), X = ox + t.x / 2 * tw - t.z * lift, Y = oy + t.y / 2 * th - t.z * lift;
    pen.rect(X + 3, Y + 3, tw - 2, th - 2, [0.25, 0.2, 0.15]);
    const free = g.isFree(t);
    pen.rect(X, Y, tw - 2, th - 2, t === g.sel ? P.gold : free ? [0.98, 0.96, 0.88] : [0.78, 0.76, 0.7]);
    if (t === cur) { pen.rect(X, Y, tw - 2, 4, P.red); pen.rect(X, Y + th - 6, tw - 2, 4, P.red); pen.rect(X, Y, 4, th - 2, P.red); pen.rect(X + tw - 6, Y, 4, th - 2, P.red); }
    const col = k.id === "dragon_green" ? [0.1, 0.55, 0.25] : k.id === "dragon_white" ? [0.3, 0.3, 0.6] : suitCol[k.suit];
    if (k.n) { pen.text(String(k.n), X + tw / 2, Y + th * 0.5, tw * 0.5, col, "center"); pen.text(k.suit.slice(0, 3), X + tw / 2, Y + th * 0.82, tw * 0.24, col, "center"); }
    else { pen.text(k.short.split(" ")[0], X + tw / 2, Y + th * 0.45, tw * 0.24, col, "center"); pen.text(k.suit.slice(0, k.suit.length - 1), X + tw / 2, Y + th * 0.75, tw * 0.2, col, "center"); }
  }
}
