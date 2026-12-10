// SPDX-License-Identifier: GPL-3.0-or-later
// Plays every game with computer players, to show each game can be won and
// never breaks. Run: node tests/test_games.js
"use strict";
const G = require("../www/games.js");
let SOUNDS = null;
try { SOUNDS = require("../www/sounds.js"); } catch (e) { /* sounds tested once written */ }
const used = new Set();
const songs = new Set(), speakers = new Set();
function drain(g) { for (const e of g.take()) { if (e.s) used.add(e.s); if (e.music) songs.add(e.music); if (e.who) speakers.add(e.who); if (e.say !== undefined && typeof e.say !== "string") throw new Error("bad say"); } }
const fail = m => { console.log("FAIL", m); process.exitCode = 1; };

// ---- Lantern Keep: maps line up, and a bot can win.
const OPP = { "1,0": [12, 4, 0, 4], "-1,0": [0, 4, 12, 4], "0,1": [6, 8, 6, 0], "0,-1": [6, 0, 6, 8] };
for (const a in G.KEEP_AREAS) for (const r in G.KEEP_AREAS[a].rooms) {
  const map = G.KEEP_AREAS[a].rooms[r].map, [rx, ry] = r.split(",").map(Number);
  if (map.length !== 9 || map.some(row => row.length !== 13)) fail("size " + a + r);
  for (const d in OPP) {
    const [dx, dy] = d.split(",").map(Number), [x1, y1, x2, y2] = OPP[d];
    const other = G.KEEP_AREAS[a].rooms[(rx + dx) + "," + (ry + dy)];
    const open = t => t !== "#";
    const here = map[y1][x1];
    if (!other) { if (".,".includes(here)) fail("opening to nothing " + a + " " + r + " " + d); continue; }
    if (open(here) !== open(other.map[y2][x2])) fail("edges do not match " + a + " " + r + " " + d);
  }
}

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
function keepBot(seed, difficulty) {
  const g = new G.KeepGame({ seed, difficulty });
  const visited = new Set([g.key()]);
  let actions = 0;
  while (!g.over && actions < 20000) {
    actions++;
    visited.add(g.key());
    // Fight anything next to us.
    const near = Object.keys(DIRS).find(d => g.monsterAt(g.x + DIRS[d][0], g.y + DIRS[d][1]));
    if (near) { g.facing = near; g.press("act"); drain(g); continue; }
    const step = plan(g, visited);
    if (!step) { g.press("wait"); drain(g); continue; }
    if (step.bomb) { g.facing = step.bomb; g.press("alt"); drain(g); continue; }
    g.press(step.dir); drain(g);
  }
  return { won: g.won, actions, falls: g.falls, score: g.score };
}
function plan(g, visited) {
  // Breadth-first search over the whole world from where Wren stands.
  const start = [g.area, g.roomId, g.x, g.y], seen = new Map();
  const id = s => s.join("|");
  seen.set(id(start), null);
  const queue = [start];
  const gridOf = (a, r) => g.rooms[a + " " + r];
  while (queue.length) {
    const cur = queue.shift();
    const [a, r, x, y] = cur, grid = gridOf(a, r);
    const goal = isGoal(g, a, r, x, y, grid, visited);
    if (goal && id(cur) !== id(start)) return firstStep(seen, cur, id, start);
    if (goal && goal.bomb) return goal;
    for (const d in DIRS) {
      let [dx, dy] = DIRS[d], nx = x + dx, ny = y + dy, na = a, nr = r;
      if (nx < 0 || ny < 0 || nx > 12 || ny > 8) {
        const [rx, ry] = r.split(",").map(Number); nr = (rx + dx) + "," + (ry + dy);
        if (!G.KEEP_AREAS[a].rooms[nr]) continue;
        nx = dx ? (dx > 0 ? 0 : 12) : x; ny = dy ? (dy > 0 ? 0 : 8) : y;
      }
      const t = gridOf(na, nr)[ny][nx];
      if (a === g.area && r === g.roomId && na === a && nr === r && g.monsterAt(nx, ny)) { /* walk into it: the fight */ }
      let next = [na, nr, nx, ny];
      if ("#~coi".includes(t)) continue;
      if (t === "D" && g.keys <= 0) continue;
      if (t === "=" && g.crystals < 2) continue;
      if ("123".includes(t)) { const to = { 1: "cave", 2: "frost", 3: "tower" }[t]; next = [to, { cave: "0,1", frost: "0,0", tower: "0,2" }[to], 6, 7]; }
      if (t === "<") { const ex = { cave: ["valley", "0,0", 3, 3], frost: ["valley", "2,0", 10, 2], tower: ["valley", "1,0", 5, 1] }[a]; next = ex; }
      if (seen.has(id(next))) continue;
      seen.set(id(next), { from: cur, dir: d });
      queue.push(next);
    }
  }
  return null;
}
function isGoal(g, a, r, x, y, grid, visited) {
  const t = grid[y][x];
  if ("kbH$Cwp".includes(t)) return true;
  if (t === "h" && g.hearts < g.maxHearts) return true;
  if (!visited.has(a + " " + r)) return true;
  if (!(a === g.area && r === g.roomId) && bossAlive(g, a, r)) return true;
  if (g.bombs > 0) for (const d in DIRS) { const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (grid[yy] && grid[yy][xx] === "c") return { bomb: d, here: true }; }
  if (a === g.area && r === g.roomId && g.monsters.some(m => m.kind === "X")) return Object.keys(DIRS).some(d => g.monsters.some(m => m.kind === "X" && m.x === x + DIRS[d][0] && m.y === y + DIRS[d][1]));
  return false;
}
function bossAlive(g, a, r) {
  const homes = g.homes[a + " " + r];
  if (!homes) return G.KEEP_AREAS[a].rooms[r].map.some(row => row.includes("X"));
  const i = homes.findIndex(h => h[0] === "X");
  return i >= 0 && !(g.dead[a + " " + r] || {})[i];
}
function firstStep(seen, node, id, start) {
  let cur = node, step = null;
  while (id(cur) !== id(start)) { step = seen.get(id(cur)); cur = step.from; }
  return { dir: step.dir };
}
// The side quests: a bot that wins, then walks to Old Thistle, gets the rewards.
{
  const g = new G.KeepGame({ seed: 5, difficulty: "Easy" });
  g.hasWick = true; g.pipSaved = true; g.gems = 6;
  const hearts = g.maxHearts;
  for (let i = 0; i < 3; i++) g.talk("thistle", g.sage());
  if (!(g.wickDone && g.pipDone && g.gemDone && g.maxHearts === hearts + 1)) fail("Old Thistle's rewards");
  if (!g.quests().includes("done")) fail("quests text");
  // The wick and Pipkin are really in the dungeons.
  const all = Object.values(G.KEEP_AREAS).flatMap(a => Object.values(a.rooms).flatMap(r => r.map)).join("");
  if (!all.includes("w") || !all.includes("p") || (all.match(/\$/g) || []).length < 6) fail("side quest items in the maps");
}
let keepWins = 0;
for (let s = 1; s <= 12; s++) {
  const r = keepBot(s, s % 3 === 0 ? "Hard" : s % 3 === 1 ? "Easy" : "Normal");
  if (r.won) keepWins++; else fail("Lantern Keep bot did not win, seed " + s + " " + JSON.stringify(r));
}
console.log("Lantern Keep: bot won", keepWins, "of 12");

// ---- Starfall Party: humans played by a bot that answers everything.
function partyBot(seed, humans, rounds) {
  const g = new G.PartyGame({ seed, humans, rounds });
  let t = 0, bell = false;
  while (!g.over && t < 4000) {
    t += 0.1;
    g.tick(0.1);
    const ev = g.take(); ev.forEach(e => { if (e.s) used.add(e.s); if (e.music) songs.add(e.music); if (e.who) speakers.add(e.who); });
    if (ev.some(e => e.s === "bell")) bell = true;
    const m = g.mini;
    if (m) {
      if (m.step === "ready") { g.press("act"); bell = false; }
      else if (m.step === "play") {
        if (m.kind === "quick" && bell) { g.press("act"); bell = false; }
        if (m.kind === "echo" && m.listening) g.press(m.notes[m.i] === "high" ? "up" : "down");
        if (m.kind === "count" && m.asking) { for (const c of String(m.n)) g.press("d" + c); g.press("enter"); }
        if (m.kind === "catch" && m.side !== null) g.press(["left", "up", "right"][m.side]);
      }
    } else if (g.prompt && g.p.human) g.press(seed % 2 ? "yes" : "no");
    else if (g.phase === "roll" && g.p.human) g.press("act");
    g.take().forEach(e => { if (e.s) used.add(e.s); if (e.music) songs.add(e.music); if (e.who) speakers.add(e.who); });
    if (g.players.some(p => p.coins < 0)) fail("negative coins");
  }
  if (!g.over) fail("party did not end, seed " + seed);
  return g;
}
let partyWins = 0;
for (let s = 1; s <= 30; s++) { const g = partyBot(s, 1 + (s % 4), [5, 10, 15][s % 3]); if (g.won) partyWins++; if (g.round !== g.rounds) fail("rounds"); }
console.log("Starfall Party: 30 parties ended, humans won", partyWins);

// ---- Boulder Peak: a bot that climbs and jumps on the cue.
function peakBot(seed, difficulty, startLevel) {
  const g = new G.PeakGame({ seed, difficulty });
  if (startLevel) { g.lvl = startLevel; g.loadLevel(false); g.stopAt = startLevel + 1; }
  let t = 0, cool = 0;
  while (!g.over && t < 1500 && !(g.stopAt && (g.lvl >= g.stopAt || g.loop > 0))) {
    t += 0.05; g.tick(0.05);
    const ev = g.take(); ev.forEach(e => { if (e.s) used.add(e.s); if (e.music) songs.add(e.music); if (e.who) speakers.add(e.who); });
    if (ev.some(e => e.s === "jump_now") && g.air <= 0) { g.press("act"); drain(g); continue; }
    if ((cool -= 0.05) > 0 || g.air > 0 || g.dying > 0) continue;
    cool = 0.15;
    // Wait under a boulder that is close; otherwise go for the nearest ladder up, then Pebble.
    const danger = g.boulders.some(b => !b.ladder && b.ledge === g.ledge && Math.abs(b.x - g.x) <= 2);
    if (g.rung) { g.press("up"); drain(g); continue; }
    if (g.ledge === 4) { g.press("right"); drain(g); continue; }
    const ups = G.PEAK_LEVELS[g.lvl].ladders.filter(l => l[0] === g.ledge).map(l => l[1]).sort((a, b) => Math.abs(a - g.x) - Math.abs(b - g.x));
    if (ups[0] === g.x) { if (!danger || true) g.press("up"); }
    else g.press(ups[0] > g.x ? "right" : "left");
    drain(g);
  }
  return g;
}
peakBot.start = (s, lv) => peakBot(s, "Easy", lv);
// Each mountain on its own can be climbed.
for (let lv = 0; lv < G.PEAK_LEVELS.length; lv++) {
  let ok = false;
  for (let s = 1; s <= 8 && !ok; s++) {
    const real = G.PeakGame.prototype.loadLevel;
    const g = peakBot.start(s, lv);
    ok = g.lvl > lv || g.won || g.loop > 0;
  }
  if (!ok) fail("nobody could climb mountain " + (lv + 1) + ", " + G.PEAK_LEVELS[lv].name);
}
console.log("Boulder Peak: each of the", G.PEAK_LEVELS.length, "mountains was climbed");
peakBot.start = (s, lv) => peakBot(s, "Easy", lv);
let peakLevels = 0, peakWins = 0;
for (let s = 1; s <= 20; s++) { const g = peakBot(s, ["Easy", "Normal", "Hard"][s % 3]); peakLevels += g.lvl + g.loop * 4; if (g.won) peakWins++; }
console.log("Boulder Peak: 20 games, mountains climbed", peakLevels, "wins", peakWins);
if (peakLevels < 20) fail("Boulder Peak bot climbs too little");

// ---- Comet Run: a bot that hears every warning and acts on it.
function cometBot(seed, difficulty) {
  const g = new G.CometGame({ seed, difficulty });
  let t = 0;
  while (!g.over && t < 600) {
    t += 0.02; g.tick(0.02); drain(g);
    const sp = g.speedNow();
    const soon = g.rows.filter(o => !o.done && o.type !== "spark" && o.row > g.pos && (o.row - g.pos) / sp < 0.3);
    const mine = soon.filter(o => o.lane === g.lane);
    if (mine.some(o => o.type === "wall" || o.type === "bolt")) {
      const blocked = new Set(soon.filter(o => o.type === "wall" || o.type === "bolt").map(o => o.lane));
      const to = [0, 1, 2].filter(l => !blocked.has(l)).sort((a, b) => Math.abs(a - g.lane) - Math.abs(b - g.lane))[0];
      while (to !== undefined && g.lane !== to) g.press(to < g.lane ? "left" : "right");
    } else if (mine.some(o => o.type === "spike") && g.air <= 0) g.press("act");
    else if (mine.some(o => o.type === "bar") && g.duck <= 0) g.press("down");
    drain(g);
  }
  return g;
}
let cometWins = 0;
for (let s = 1; s <= 20; s++) { const g = cometBot(s, ["Easy", "Normal", "Hard"][s % 3]); if (g.won) cometWins++; else fail("Comet bot lost seed " + s + " zone " + g.zoneN + " lives " + g.lives); }
console.log("Comet Run: perfect bot won", cometWins, "of 20");

// ---- Moonberry Maze: every berry can be reached, and a careful bot clears mazes.
for (const m of G.MAZES) {
  const rows = m.map;
  if (rows.some(r => r.length !== rows[0].length)) fail("maze row sizes " + m.name);
  const g = new G.MazeGame({ seed: 1 }); g.grid = rows.map(r => r.split("")); g.H = rows.length; g.W = rows[0].length;
  g.gates = []; rows.forEach((r, y) => [...r].forEach((t, x) => { if (t === "T") g.gates.push([x, y]); }));
  if (g.gates.length !== 0 && g.gates.length !== 2) fail("gates must come in pairs " + m.name);
  const k = rows.findIndex(r => r.includes("K")), home = [rows[k].indexOf("K"), k];
  const d = g.dist(home[0], home[1], false);
  rows.forEach((r, y) => [...r].forEach((t, x) => { if ((t === "." || t === "o") && !d.has(x + "," + y)) fail("berry out of reach " + m.name + " " + x + "," + y); }));
  const gate = rows.findIndex(r => r.includes("-"));
  if (gate < 0) fail("no gate " + m.name);
}
function mazeBot(seed, difficulty) {
  const g = new G.MazeGame({ seed, difficulty });
  let t = 0;
  while (!g.over && t < 900) {
    t += 0.03; g.tick(0.03); drain(g);
    if (g.started > 0 || g.caughtT > 0) continue;
    // Choose the step that leads to the nearest berry while staying away from awake beetles.
    const danger = g.beetles.filter(e => e.mode === "chase");
    let best = null, bestScore = -1e9;
    for (const dir of g.ways(g.kip.x, g.kip.y)) {
      const nx = g.kip.x + G.MAZE_DIRS_FOR_TEST[dir][0], ny = g.kip.y + G.MAZE_DIRS_FOR_TEST[dir][1];
      const dd = g.dist(nx, ny, false);
      let near = 99; for (const e of danger) { const n = dd.get(e.x + "," + e.y); if (n !== undefined) near = Math.min(near, n); }
      let berry = 99; for (const [key, n] of dd) { const [x, y] = key.split(",").map(Number); const c = g.grid[y][x]; if (c === "." || c === "o") { berry = Math.min(berry, n); } }
      const sleepyNear = g.beetles.filter(e => e.mode === "sleepy").map(e => dd.get(e.x + "," + e.y) ?? 99);
      const score = (near < 3 ? -1000 + near * 100 : 0) - berry + (sleepyNear.length ? -Math.min(...sleepyNear) * 0.5 : 0);
      if (score > bestScore) { bestScore = score; best = dir; }
    }
    if (best) { g.kip.want = best; if (!g.kip.dir) g.press(best); }
    drain(g);
  }
  return g;
}
let mazeCleared = 0, mazeWins = 0;
for (let s = 1; s <= 15; s++) { const g = mazeBot(s, ["Easy", "Normal", "Hard"][s % 3]); mazeCleared += g.mazeN + g.loop * 3; if (g.won) mazeWins++; }
console.log("Moonberry Maze: 15 games, mazes cleared", mazeCleared, "wins", mazeWins);
if (mazeCleared < 15) fail("Moonberry Maze looks too hard or broken");

// ---- Stack Fall: a bot that tries every place for each shape.
function stackBot(seed, difficulty) {
  const g = new G.StackGame({ seed, difficulty });
  let t = 0;
  while (!g.over && t < 4000) {
    t += 0.05; g.tick(0.05); drain(g);
    if (!g.piece || g.started > 0) continue;
    let best = null;
    for (let turn = 0; turn < 4; turn++) for (let x = -2; x < 10; x++) {
      const p = { kind: g.piece.kind, turn, x, y: g.piece.y };
      if (!g.fits(p)) continue;
      while (g.fits(Object.assign({}, p, { y: p.y + 1 }))) p.y++;
      const grid = g.grid.map(r => r.slice());
      let bad = false;
      for (const [cx, cy] of g.cells(p)) { if (cy < 0) bad = true; else grid[cy][cx] = "x"; }
      if (bad) continue;
      const lines = grid.filter(r => r.every(c => c)).length;
      const rest = grid.filter(r => !r.every(c => c));
      while (rest.length < 20) rest.unshift(new Array(10).fill(""));
      const heights = []; for (let cx = 0; cx < 10; cx++) { let y = 0; while (y < 20 && !rest[y][cx]) y++; heights.push(20 - y); }
      const bump = heights.slice(1).reduce((a, hh, i) => a + Math.abs(hh - heights[i]), 0);
      const score = lines * 8 - g.holes(rest) * 7 - heights.reduce((a, b) => a + b, 0) * 0.5 - bump * 0.4;
      if (!best || score > best.score) best = { score, turn, x };
    }
    if (!best) { g.press("act"); drain(g); continue; }
    let guard = 0;
    while (g.piece && g.piece.turn !== best.turn && guard++ < 4) { g.press("up"); drain(g); }
    guard = 0;
    while (g.piece && g.piece.x !== best.x && guard++ < 12) { g.press(g.piece.x < best.x ? "right" : "left"); drain(g); }
    g.press("act"); drain(g);
  }
  return g;
}
let stackLines = 0, stackWins = 0;
for (let s = 1; s <= 6; s++) { const g = stackBot(s, ["Easy", "Normal", "Hard"][s % 3]); stackLines += g.lines; if (g.won) stackWins++; }
console.log("Stack Fall: 6 games, rows cleared", stackLines, "wins", stackWins);
if (stackLines < 150) fail("Stack Fall bot clears too few rows");

// ---- Moon Tiles: every deal can be cleared by a bot that takes free pairs.
function tilesBot(seed) {
  const g = new G.TilesGame({ seed });
  let guard = 0;
  while (!g.over && guard++ < 2000) {
    drain(g);
    const ps = g.pairs();
    if (!ps.length) { g.press("hint"); drain(g); continue; }
    // Prefer pairs that free the most tiles: take one with a tile on a higher layer first.
    ps.sort((a, b) => (b[0].z + b[1].z) - (a[0].z + a[1].z));
    const f = g.free();
    g.cur = f.indexOf(ps[0][0]); g.press("act");
    g.cur = g.free().indexOf(ps[0][1]); g.press("act");
    g.tick(0.1);
  }
  drain(g);
  return g;
}
let tilesWins = 0;
for (let s = 1; s <= 12; s++) { const g = tilesBot(s); if (g.won) tilesWins++; }
console.log("Moon Tiles: bot cleared all three gardens in", tilesWins, "of 12 games");
if (tilesWins < 10) fail("Moon Tiles deals look unclearable");
{ // free rule
  const g = new G.TilesGame({ seed: 3 });
  const free = g.free();
  if (!free.length || free.some(t => g.tiles.some(o => o.z === t.z + 1 && Math.abs(o.x - t.x) < 2 && Math.abs(o.y - t.y) < 2))) fail("a covered tile counted as free");
}

// ---- Saving and continuing: every game comes back the same.
for (const info of G.GAMES) {
  const g = info.make({ seed: 11, humans: 1 });
  for (let i = 0; i < 40; i++) { g.tick(0.1); if (info.id !== "party") g.press(["left", "right", "up"][i % 3]); drain(g); }
  if (!G.canSave(g)) { if (info.id !== "party") fail("cannot save " + info.id); continue; }
  const text = G.saveGame(g);
  const back = G.loadGame(info, { humans: 1 }, text);
  drain(back);
  if (back.score !== g.score || back.constructor !== g.constructor) fail("save and continue " + info.id);
  for (let i = 0; i < 200 && !back.over; i++) { back.tick(0.1); back.press(["left", "act", "down", "right"][i % 4]); drain(back); }
}
console.log("Saving and continuing: all games come back");

// Random button pressing never breaks a game.
for (const info of G.GAMES) for (let s = 1; s <= 5; s++) {
  const g = info.make({ seed: s, humans: 2 }), rng = G.makeRng(s), acts = ["up", "down", "left", "right", "act", "alt", "look", "status", "around", "quests", "undo", "hint", "yes", "no", "d3", "enter", "wait"];
  for (let i = 0; i < 3000 && !g.over; i++) { g.press(rng.pick(acts)); g.tick(0.07); drain(g); }
  for (let i = 0; i < 200; i++) { g.tick(0.1); drain(g); }
}
console.log("Random play: no errors");

if (SOUNDS) {
  const missing = [...used].filter(n => !SOUNDS.SOUND_NAMES.includes(n));
  if (missing.length) fail("sounds not made: " + missing.join(", "));
  else console.log("All", used.size, "sounds used by the games are made");
}
if (SOUNDS) {
  const noSong = [...songs].filter(n => !SOUNDS.MUSIC_NAMES.includes(n));
  if (noSong.length) fail("tunes not made: " + noSong.join(", ")); else console.log("All", songs.size, "tunes the games ask for are made");
}
const noVoice = [...speakers].filter(w => !G.CHARACTERS[w]);
if (noVoice.length) fail("characters without a voice: " + noVoice.join(", "));
const silent = Object.keys(G.CHARACTERS).filter(w => !speakers.has(w));
console.log(speakers.size, "characters spoke" + (silent.length ? "; never heard in these runs: " + silent.join(", ") : ""));
console.log(process.exitCode ? "SOME TESTS FAILED" : "ALL GAME TESTS PASSED");
