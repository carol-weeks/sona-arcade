// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade Quest: pictures of the four games. Copyright (C) 2026 carol.
// Drawing goes through a small "pen" so the same code draws with Cairo on
// Linux and with a canvas on phones and Windows. All characters are original.
"use strict";

var PALETTES = {
  normal: { bg: [0.08, 0.1, 0.2], text: [1, 1, 1], wall: [0.25, 0.45, 0.25], wallDungeon: [0.35, 0.33, 0.4], floor: [0.55, 0.78, 0.45],
    floorDungeon: [0.22, 0.22, 0.28], grass: [0.45, 0.72, 0.35], water: [0.2, 0.45, 0.9], rock: [0.6, 0.5, 0.4], door: [0.6, 0.35, 0.1],
    gate: [0.7, 0.4, 1], hero: [0.95, 0.75, 0.2], heroCoat: [0.15, 0.55, 0.85], light: [1, 0.95, 0.5], gold: [1, 0.85, 0.1],
    red: [0.9, 0.2, 0.2], blue: [0.25, 0.5, 1], green: [0.2, 0.8, 0.3], purple: [0.7, 0.3, 0.9], slime: [0.3, 0.85, 0.4], bat: [0.4, 0.2, 0.5],
    goblin: [0.55, 0.65, 0.2], boss: [0.85, 0.15, 0.4], sky: [0.5, 0.75, 1], mountain: [0.5, 0.45, 0.42], ledge: [0.4, 0.28, 0.15],
    ladder: [0.85, 0.65, 0.3], boulder: [0.45, 0.42, 0.4], track: [0.15, 0.15, 0.3], lane: [0.6, 0.6, 0.9], dark: [0, 0, 0], white: [1, 1, 1] },
  contrast: { bg: [0, 0, 0], text: [1, 1, 1], wall: [1, 1, 1], wallDungeon: [1, 1, 1], floor: [0, 0, 0], floorDungeon: [0, 0, 0], grass: [0, 0.2, 0],
    water: [0, 0.4, 1], rock: [1, 0.6, 0], door: [1, 0.6, 0], gate: [1, 0, 1], hero: [0, 1, 1], heroCoat: [0, 1, 1], light: [1, 1, 0], gold: [1, 1, 0],
    red: [1, 0.3, 0.3], blue: [0.4, 0.6, 1], green: [0.3, 1, 0.3], purple: [1, 0.4, 1], slime: [0.3, 1, 0.3], bat: [1, 0.4, 1], goblin: [1, 1, 0],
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
};

function hud(pen, w, text, P) {
  pen.rect(0, 0, w, 34, [0, 0, 0]);
  pen.text(text, 10, 24, 18, P.text, "left");
}

// Wren: a hooded keeper holding a glowing lantern.
function drawWren(pen, x, y, s, P, facing) {
  pen.circle(x, y + s * 0.15, s * 0.32, P.heroCoat);            // cloak
  pen.circle(x, y - s * 0.18, s * 0.2, P.hero);                 // face
  pen.poly([[x - s * 0.24, y - s * 0.2], [x, y - s * 0.48], [x + s * 0.24, y - s * 0.2]], P.heroCoat); // hood
  const fx = { left: -1, right: 1, up: 0, down: 0 }[facing || "down"], fy = { up: -1, down: 1, left: 0, right: 0 }[facing || "down"];
  const lx = x + fx * s * 0.42 + (fx ? 0 : s * 0.38), ly = y + fy * s * 0.35;
  pen.circle(lx, ly, s * 0.16, P.light);                       // lantern
  pen.circle(lx, ly, s * 0.07, P.gold);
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
    else if (t === "o") { pen.circle(cx, cy, s * 0.35, P.purple); pen.circle(cx, cy - s * 0.15, s * 0.15, P.hero); pen.text("Fern", cx, Y + s - 3, s * 0.22, P.white, "center"); }
  }
  for (const m of g.monsters) {
    const cx = ox + m.x * s + s / 2, cy = top + m.y * s + s / 2;
    const col = { s: P.slime, v: P.bat, g: P.goblin, X: P.boss }[m.kind];
    if (m.kind === "v") { pen.poly([[cx - s * 0.4, cy - s * 0.1], [cx, cy + s * 0.15], [cx + s * 0.4, cy - s * 0.1], [cx, cy - s * 0.05]], col); pen.circle(cx, cy, s * 0.12, col); }
    else pen.circle(cx, cy + (m.kind === "s" ? s * 0.1 : 0), s * (m.kind === "X" ? 0.45 : m.kind === "s" ? 0.3 : 0.35), col);
    pen.circle(cx - s * 0.1, cy - s * 0.05, s * 0.06, P.white); pen.circle(cx + s * 0.1, cy - s * 0.05, s * 0.06, P.white);
  }
  drawWren(pen, ox + g.x * s + s / 2, top + g.y * s + s / 2, s, P, g.facing);
}

var PARTY_COLORS = ["red", "goldBrown", "blue", "purple"];
function drawParty(g, pen, w, h, P) {
  hud(pen, w, "Round " + g.round + " of " + g.rounds + "   " + g.players.map(p => p.short + " " + p.stars + "★ " + p.coins + "c").join("   "), P);
  const n = PARTY_BOARD.length, cx = w / 2, cy = 40 + (h - 40) / 2, R = Math.min(w, h - 40) * 0.4, s = Math.max(12, R * 0.12);
  const col = { B: P.blue, R: P.red, L: P.green, U: P.purple, S: P.gold };
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i / n * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    pen.circle(x, y, s, col[PARTY_BOARD[i]]);
    if (i === g.star) { pen.circle(x, y, s * 0.7, P.light); pen.text("★", x, y + s * 0.35, s, P.dark, "center"); }
    if (i === 0) pen.text("Start", x, y - s - 4, s * 0.8, P.text, "center");
  }
  const tok = [P.red, P.gold, P.blue, P.purple];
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

// Pip: a round brown marmot.  Grumble: a big grey troll.  Pebble: a little white goat.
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
  // Grumble and Pebble on the top ledge
  const ty = Y(PEAK_LEDGES - 1);
  pen.circle(X(0), ty - lh * 0.35, lh * 0.3, P.boulder); pen.circle(X(0) - 6, ty - lh * 0.45, 4, P.red); pen.circle(X(0) + 6, ty - lh * 0.45, 4, P.red);
  pen.circle(X(PEAK_W - 1), ty - lh * 0.25, lh * 0.18, P.white); pen.text("Pebble", X(PEAK_W - 1), ty - lh * 0.55, 12, P.text, "center");
  for (const b of g.boulders) {
    const y = b.ladder ? Y(b.ledge) + lh * (2 - b.ladder) / 2 : Y(b.ledge);
    pen.circle(X(b.x), y - sw * 0.35, Math.min(sw, lh) * 0.32, P.boulder);
  }
  const py = Y(g.ledge) - g.rung * lh / 3 - (g.air > 0 ? lh * 0.35 : 0) - lh * 0.22;
  if (!(g.dying > 0 && Math.floor(g.dying * 8) % 2)) {
    pen.circle(X(g.x), py, Math.min(sw, lh) * 0.3, P.ledge === P.white ? P.hero : [0.7, 0.45, 0.2]);
    pen.circle(X(g.x), py - Math.min(sw, lh) * 0.22, Math.min(sw, lh) * 0.18, P.hero);
  }
}

// Zip: a blue jackrabbit with long ears, seen from behind on a three-lane track.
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
    else pen.rect(x - lw * 0.2, y - rowH * 0.1, lw * 0.4, rowH * 0.3, col.spring);
  }
  const x = g.lane * lw + lw / 2, up = g.air > 0 ? rowH * 0.8 : 0, low = g.duck > 0 ? 0.6 : 1;
  if (!(g.hitT > 0 && Math.floor(g.hitT * 8) % 2)) {
    pen.circle(x, py - up, rowH * 0.45 * low, P.blue);
    pen.rect(x - rowH * 0.2, py - up - rowH * 1.1 * low, rowH * 0.13, rowH * 0.6 * low, P.blue);
    pen.rect(x + rowH * 0.07, py - up - rowH * 1.1 * low, rowH * 0.13, rowH * 0.6 * low, P.blue);
    pen.circle(x, py - up + rowH * 0.35 * low, rowH * 0.15, P.white);
  }
  if (g.started > 0) pen.text("Ready!", w / 2, h / 2, 40, P.text, "center");
}
