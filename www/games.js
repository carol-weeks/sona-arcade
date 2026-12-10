// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade: the rules of the four games. Copyright (C) 2026 carol.
// This file has no screen code. The Linux app (GTK 3, GJS) and the phone and
// Windows app (web) both use it, so the games work the same everywhere.
// Every game gives out "events": sounds to play ({s, pan, vol}) and words to
// say ({say, urgent}). All names, places, characters and music are original.
"use strict";

// ---- Helpers ----------------------------------------------------------------
var makeRng = function (seed) {
  let a = (seed >>> 0) || 1;
  const r = function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  return r;
};

var plural = function (n, word, many) {
  return n + " " + (n === 1 ? word : (many || word + "s"));
};

// "3 right, 2 up" from a difference in x and y (y grows downward).
var offsetText = function (dx, dy) {
  const parts = [];
  if (dx) parts.push(Math.abs(dx) + (dx > 0 ? " right" : " left"));
  if (dy) parts.push(Math.abs(dy) + (dy > 0 ? " down" : " up"));
  return parts.length ? parts.join(", ") : "here";
};

var DIFFICULTY = { Easy: 0.75, Normal: 1, Hard: 1.3 };

// Every character's voice: pitch from -100 (deep) to 100 (high), speed (1 is normal),
// and the little sound it makes before it speaks.
var CHARACTERS = {
  rowan: { name: "Rowan", pitch: 15, rate: 1.05, call: "voice_rowan" },
  thistle: { name: "Old Thistle", pitch: -45, rate: 0.8, call: "voice_thistle" },
  bogwhistle: { name: "Bogwhistle", pitch: -60, rate: 0.85, call: "voice_bogwhistle" },
  mothqueen: { name: "The Ice Moth Queen", pitch: 50, rate: 0.9, call: "voice_mothqueen" },
  morrow: { name: "Morrow", pitch: -80, rate: 0.8, call: "voice_morrow" },
  maple: { name: "Maple", pitch: 25, rate: 1.1, call: "voice_maple" },
  sprout: { name: "Sprout", pitch: 50, rate: 1.15, call: "voice_sprout" },
  tango: { name: "Tango", pitch: 70, rate: 1.25, call: "voice_tango" },
  willow: { name: "Willow", pitch: 5, rate: 0.95, call: "voice_willow" },
  tuck: { name: "Tuck", pitch: 55, rate: 1.15, call: "voice_tuck" },
  rumbold: { name: "Rumbold", pitch: -90, rate: 0.75, call: "voice_rumbold" },
  dot: { name: "Dot", pitch: 85, rate: 1.0, call: "voice_dot" },
  skye: { name: "Skye", pitch: 40, rate: 1.25, call: "voice_skye" },
  kip: { name: "Kip", pitch: 75, rate: 1.1, call: "voice_kip" },
  pipkin: { name: "Pipkin", pitch: 95, rate: 1.2, call: "voice_pipkin" },
  bea: { name: "Bea", pitch: 20, rate: 1.05, call: "voice_bea" },
  lotus: { name: "Lotus", pitch: 10, rate: 0.9, call: "voice_lotus" }
};

var GameBase = class {
  constructor(opts) {
    this.opts = opts || {};
    this.rng = makeRng(this.opts.seed || Date.now());
    this.level = DIFFICULTY[this.opts.difficulty] || 1;
    this.events = [];
    this.score = 0;
    this.over = false;
    this.won = false;
  }
  snd(name, pan, vol) { this.events.push({ s: name, pan: pan || 0, vol: vol === undefined ? 1 : vol }); }
  say(text, urgent, who) { if (text) this.events.push({ say: text, urgent: !!urgent, who: who || null }); }
  // A character speaks, in its own voice: "Maple: My turn!"
  talk(who, text, urgent) { this.say(CHARACTERS[who].name + ": " + text, urgent, who); }
  music(name) { if (name !== this.song) { this.song = name; this.events.push({ music: name }); } }
  // Quiet sounds of the place, now and then.
  ambient(dt, names, every) {
    if (this.opts.ambient === false || !names.length) return;
    this.ambT = (this.ambT === undefined ? every * 0.5 : this.ambT) - dt;
    if (this.ambT <= 0) { this.ambT = every * (0.7 + this.rng() * 0.6); this.snd(this.rng.pick(names), (this.rng() - 0.5) * 1.6, 0.35); }
  }
  take() { const e = this.events; this.events = []; return e; }
  tick(_dt) { }
  release(_action) { }
  quests() { return "No quests in this game."; }
};

// ---- 1. Lantern Keep: an adventure ---------------------------------------------
// The valley and three dungeons are made of rooms, 13 steps wide and 9 tall.
// # wall  . ground  , grass  ~ water  c cracked rock (a bomb opens it)
// D locked door (a small key opens it)  = the crystal gate (needs 2 crystals)
// 1 2 3 dungeon doors  < the way out of a dungeon
// k key  b bombs  h heart  H heart container (one more heart)  $ gem
// i sign  o Old Thistle the tortoise  s puddle blob  v flitter moth  g thornling  X the dungeon's boss
var KEEP_AREAS = {
  valley: {
    name: "Lantern Valley",
    rooms: {
      "0,0": { name: "Whispering Woods", map: [
        "#############",
        "#..,,..#,,..#",
        "#.#1#..#..s.#",
        "#.....,,....#",
        "#..i.........",
        "#,,...##..,.#",
        "#..~~~.#..s.#",
        "#..~~~......#",
        "######.######"] },
      "1,0": { name: "Old Ruins", map: [
        "#####3#######",
        "#....=......#",
        "#.#.....#.#.#",
        "#...g.......#",
        ".............",
        "#.#.......#.#",
        "#....i..g...#",
        "#...........#",
        "######.######"] },
      "2,0": { name: "Frost Ridge", map: [
        "#############",
        "#.....####2##",
        "#.v...####c##",
        "#.....#.....#",
        ".......,....#",
        "#...##......#",
        "#..i....v...#",
        "#..$........#",
        "######.######"] },
      "0,1": { name: "Lake Shore", map: [
        "######.######",
        "#~~~~.......#",
        "#~~~~..s....#",
        "#~~H.......$#",
        "#~~~~........",
        "#~~~~...s...#",
        "#...........#",
        "#..$....h...#",
        "#############"] },
      "1,1": { name: "Home Meadow", map: [
        "######.######",
        "#,,.........#",
        "#..o....,,..#",
        "#...........#",
        ".............",
        "#..,,....i..#",
        "#.....,,....#",
        "#.h.........#",
        "#############"] },
      "2,1": { name: "Sunny Hills", map: [
        "######.######",
        "#.....#.....#",
        "#..$..#..v..#",
        "#...........#",
        ".......s....#",
        "#.##....##..#",
        "#..s....$...#",
        "#.......h...#",
        "#############"] }
    }
  },
  cave: {
    name: "Mossy Cave", boss: "Bogwhistle the swamp newt", bossHp: 4,
    rooms: {
      "0,1": { name: "Cave mouth", map: [
        "######D######",
        "#...........#",
        "#.s.....#...#",
        "#...#.......#",
        "#............",
        "#.......s...#",
        "#...........#",
        "#...........#",
        "######<######"] },
      "1,1": { name: "Key chamber", map: [
        "#############",
        "#....s......#",
        "#.####.####.#",
        "#.#....p..#.#",
        "..#...k...#.#",
        "#.#.......#.#",
        "#.##.###.##.#",
        "#.....s.....#",
        "#############"] },
      "0,0": { name: "Dripping hall", map: [
        "#############",
        "#.b.....#...#",
        "#...v...#.k.#",
        "#.......#...#",
        "#..g........D",
        "#.....$.....#",
        "#.##....##..#",
        "#...........#",
        "######.######"] },
      "1,0": { name: "Newt's pool", map: [
        "#############",
        "#...........#",
        "#..~.....~..#",
        "#.....X.....#",
        "............#",
        "#..~.....~..#",
        "#...........#",
        "#...........#",
        "#############"] }
    }
  },
  frost: {
    name: "Frost Hall", boss: "the Ice Moth Queen", bossHp: 6,
    rooms: {
      "0,0": { name: "Icy entrance", map: [
        "#############",
        "#.v......#H.#",
        "#........c..#",
        "#....k...####",
        "#...........D",
        "#..v.....w..#",
        "#...........#",
        "#...........#",
        "######<######"] },
      "1,0": { name: "Frozen moat", map: [
        "#############",
        "#..g....~~~.#",
        "#.......~k~.#",
        "#.......~.~.#",
        ".........g..D",
        "#...........#",
        "#.~~~...v...#",
        "#..h........#",
        "#############"] },
      "2,0": { name: "Moth Queen's hall", map: [
        "#############",
        "#...........#",
        "#..~.....~..#",
        "#.....X.....#",
        "............#",
        "#..~.....~..#",
        "#...........#",
        "#...........#",
        "#############"] }
    }
  },
  tower: {
    name: "Shadow Tower", boss: "Morrow the shadow dragon", bossHp: 8,
    rooms: {
      "0,2": { name: "Tower gate", map: [
        "######D######",
        "#...........#",
        "#.g.......g.#",
        "#...#...#...#",
        "#.....k.....#",
        "#...#...#...#",
        "#...........#",
        "#.....h.....#",
        "######<######"] },
      "0,1": { name: "Winding stair", map: [
        "######D######",
        "#v.........v#",
        "#..#.....#..#",
        "#..s.....k..#",
        "#..#..#..#..#",
        "#.....#..s..#",
        "#.g.........#",
        "#.....h.....#",
        "######.######"] },
      "0,0": { name: "Top of the tower", map: [
        "#############",
        "#...........#",
        "#.#.......#.#",
        "#.....X.....#",
        "#...........#",
        "#.#.......#.#",
        "#...........#",
        "#...........#",
        "######.######"] }
    }
  }
};
// Doors between the valley and the dungeons: where you arrive.
var KEEP_DOORS = {
  "1": { area: "cave", room: "0,1", x: 6, y: 7 },
  "2": { area: "frost", room: "0,0", x: 6, y: 7 },
  "3": { area: "tower", room: "0,2", x: 6, y: 7 }
};
var KEEP_EXITS = {
  cave: { area: "valley", room: "0,0", x: 3, y: 3 },
  frost: { area: "valley", room: "2,0", x: 10, y: 2 },
  tower: { area: "valley", room: "1,0", x: 5, y: 1 }
};
var KEEP_SIGNS = {
  "valley 0,0": "The sign says: Mossy Cave is just to the north west. Old Thistle says a giant newt lives inside.",
  "valley 1,0": "The sign says: The crystal gate opens only for a hero with two crystals.",
  "valley 2,0": "The sign says: Cracked rock blocks Frost Hall. Something that goes boom could open it.",
  "valley 1,1": "The sign says: Home Meadow. Mossy Cave is up and to the left. Frost Ridge is up and to the right."
};
var KEEP_BOSS = { cave: "bogwhistle", frost: "mothqueen", tower: "morrow" };
var KEEP_TAUNT = {
  cave: "Blub, blub! Nobody splashes in my pool, little ranger!",
  frost: "Flutter away, or my frost will freeze your lantern!",
  tower: "So, the lantern keeper comes at last. Your light ends here!"
};
var KEEP_BEATEN = {
  cave: "Glub... all right, all right. The pool is yours.",
  frost: "My wings... they are melting! Take your crystal.",
  tower: "No! The light... it is too bright!"
};
var KEEP_MONSTERS = {
  s: { name: "puddle blob", hp: 1, points: 10 },
  v: { name: "flitter moth", hp: 1, points: 15 },
  g: { name: "thornling", hp: 2, points: 30 },
  X: { name: "boss", hp: 5, points: 200 }
};
var KEEP_TILES = {
  "#": "wall", "~": "water", "c": "cracked rock", "D": "locked door", "=": "crystal gate",
  "1": "the door to Mossy Cave", "2": "the door to Frost Hall", "3": "the door to the Shadow Tower",
  "<": "the way out", "k": "a key", "b": "bombs", "h": "a heart", "H": "a heart container",
  "$": "a gem", "w": "Old Thistle's lantern wick", "p": "Pipkin the mouse", "i": "a sign", "o": "Old Thistle the tortoise", "C": "a crystal"
};
var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
var DIR_WORD = { up: "north", down: "south", left: "west", right: "east" };

var KeepGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Lantern Keep";
    this.W = 13; this.H = 9;
    // Each room's tiles are copied so that keys, doors and rocks stay changed.
    this.rooms = {};
    for (const a in KEEP_AREAS)
      for (const r in KEEP_AREAS[a].rooms)
        this.rooms[a + " " + r] = KEEP_AREAS[a].rooms[r].map.map(row => row.split(""));
    this.dead = {};          // monsters beaten, per room
    this.hearts = 3; this.maxHearts = 3;
    this.keys = 0; this.bombs = 0; this.gems = 0; this.crystals = 0;
    this.falls = 0; this.turn = 0;
    this.facing = "up";
    this.easyAim = this.opts.easyAim !== false;
    this.start = { area: "valley", room: "1,1", x: 6, y: 5 };
    this.enter(this.start.area, this.start.room, this.start.x, this.start.y, true);
  }
  intro() {
    return "Lantern Keep. You are Rowan the red panda, ranger of the valley lantern. Morrow the shadow dragon has stolen " +
      "the light of the three crystals. Find the crystals in Mossy Cave, Frost Hall and the " +
      "Shadow Tower. Arrow keys walk one step. Space swings your staff the way you face. " +
      "B throws a bomb. L looks around. W tells you what is next to you.";
  }
  key() { return this.area + " " + this.roomId; }
  tile(x, y) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return " ";
    return this.grid[y][x];
  }
  setTile(x, y, t) { this.grid[y][x] = t; }
  enter(area, roomId, x, y, quiet) {
    this.area = area; this.roomId = roomId;
    this.grid = this.rooms[this.key()];
    this.x = x; this.y = y;
    this.monsters = [];
    const dead = this.dead[this.key()] || {};
    for (let yy = 0; yy < this.H; yy++)
      for (let xx = 0; xx < this.W; xx++) {
        const t = this.grid[yy][xx];
        if (KEEP_MONSTERS[t]) {
          this.grid[yy][xx] = ".";
          this.monsters.push({ kind: t, x: xx, y: yy, hp: 0, home: [xx, yy], wait: 0 });
        }
      }
    // Remember where monsters start, so the room can be filled again later.
    if (!this.homes) this.homes = {};
    if (!this.homes[this.key()]) this.homes[this.key()] = this.monsters.map(m => [m.kind, m.x, m.y]);
    this.monsters = this.homes[this.key()].filter((_m, i) => !dead[i]).map(([k, mx, my]) => ({
      kind: k, x: mx, y: my, id: this.homes[this.key()].findIndex(h => h[1] === mx && h[2] === my),
      hp: k === "X" ? (KEEP_AREAS[area].bossHp || 5) : KEEP_MONSTERS[k].hp, wait: 0
    }));
    this.monsters = this.monsters.filter(m => !(m.x === x && m.y === y));
    this.bossTimer = 0;
    if (!quiet) this.snd("room");
    this.say(this.roomText(), true);
    const boss = this.monsters.find(m => m.kind === "X");
    if (boss) {
      this.music("keep_boss");
      this.talk(KEEP_BOSS[area], KEEP_TAUNT[area], false);
    } else this.music(area === "valley" ? "keep" : "keep_dungeon");
  }
  roomName() { return KEEP_AREAS[this.area].rooms[this.roomId].name; }
  exitsText() {
    const out = [];
    const mid = { up: [6, 0], down: [6, 8], left: [0, 4], right: [12, 4] };
    for (const d in mid) {
      const t = this.tile(mid[d][0], mid[d][1]);
      if (t === "." || t === ",") out.push(DIR_WORD[d]);
      else if (t === "D") out.push(DIR_WORD[d] + " through a locked door");
    }
    return out.length ? "Exits: " + out.join(", ") + "." : "";
  }
  things() {
    const list = [];
    for (let y = 0; y < this.H; y++)
      for (let x = 0; x < this.W; x++) {
        const t = this.grid[y][x];
        if ("kbhH$wpio123C=c<".includes(t) || (t === "D" && x > 0 && x < 12 && y > 0 && y < 8))
          list.push({ what: KEEP_TILES[t], x, y });
      }
    for (const m of this.monsters) list.push({ what: this.monsterName(m), x: m.x, y: m.y, monster: true });
    list.sort((a, b) => (Math.abs(a.x - this.x) + Math.abs(a.y - this.y)) - (Math.abs(b.x - this.x) + Math.abs(b.y - this.y)));
    return list;
  }
  monsterName(m) { return m.kind === "X" ? KEEP_AREAS[this.area].boss : KEEP_MONSTERS[m.kind].name; }
  roomText() {
    let t = KEEP_AREAS[this.area].name + ", " + this.roomName() + ". " + this.exitsText();
    const things = this.things();
    if (things.length) t += " You see: " + things.slice(0, 6).map(s => s.what + " " + offsetText(s.x - this.x, s.y - this.y)).join("; ") + ".";
    return t;
  }
  look() { return this.roomText() + " You face " + DIR_WORD[this.facing] + ". " + this.statusText(); }
  around() {
    const out = [];
    for (const d in DIRS) {
      const [dx, dy] = DIRS[d], x = this.x + dx, y = this.y + dy;
      const m = this.monsterAt(x, y), t = this.tile(x, y);
      let w = m ? this.monsterName(m) : (t === "." || t === "," ? "open" : (t === " " ? "the edge of the room" : KEEP_TILES[t] || "open"));
      if ((t === "." || t === ",") && (x === 0 || y === 0 || x === 12 || y === 8)) w = "an exit";
      out.push(DIR_WORD[d] + ": " + w);
    }
    return out.join(". ") + ".";
  }
  statusText() {
    return plural(this.hearts, "heart") + " of " + this.maxHearts + ". " + plural(this.keys, "key") + ", " +
      plural(this.bombs, "bomb") + ", " + plural(this.crystals, "crystal") + " of 3. Score " + this.score + ".";
  }
  status() { return this.statusText(); }
  pan(x) { return (x - 6) / 6 * 0.9; }
  tick(dt) { this.ambient(dt, this.area === "valley" ? ["amb_bird", "amb_bird2", "amb_breeze"] : ["amb_drip", "amb_drip2", "amb_echo"], 7); }
  monsterAt(x, y) { return this.monsters.find(m => m.x === x && m.y === y); }
  free(x, y, forMonster) {
    const t = this.tile(x, y);
    if (forMonster) return (t === "." || t === ",") && x > 0 && y > 0 && x < 12 && y < 8 && !this.monsterAt(x, y) && !(x === this.x && y === this.y);
    return !"#~c D=".includes(t) || t === "";
  }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "around") { this.say(this.around(), true); return; }
    if (a === "status") { this.say(this.statusText(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (DIRS[a]) { this.facing = a; this.step(a); return; }
    if (a === "act") { this.swing(); return; }
    if (a === "alt") { this.bomb(); return; }
    if (a === "wait") { this.snd("tick"); this.monstersTurn(); }
  }
  step(d) {
    const [dx, dy] = DIRS[d];
    const nx = this.x + dx, ny = this.y + dy;
    // Walking off the edge goes to the next room.
    if (nx < 0 || ny < 0 || nx >= this.W || ny >= this.H) return this.changeRoom(dx, dy);
    if (this.monsterAt(nx, ny)) { this.snd("bump_monster", this.pan(nx)); this.say(this.monsterName(this.monsterAt(nx, ny)) + ". Press Space to attack.", true); return; }
    const t = this.tile(nx, ny);
    if (t === "#") { this.snd("bump", this.pan(nx)); return; }
    if (t === "~") { this.snd("splash", this.pan(nx)); this.say("Water.", true); return; }
    if (t === "c") { this.snd("bump", this.pan(nx)); this.say("Cracked rock. A bomb could open it.", true); return; }
    if (t === "=") {
      if (this.crystals >= 2) { this.setTile(nx, ny, "."); this.snd("gate"); this.say("The two crystals glow. The crystal gate opens!", true); }
      else { this.snd("locked"); this.say("The crystal gate is shut. You need two crystals. You have " + this.crystals + ".", true); }
      return;
    }
    if (t === "D") {
      if (this.keys > 0) { this.keys--; this.setTile(nx, ny, "."); this.snd("unlock", this.pan(nx)); this.say("You unlock the door.", true); }
      else { this.snd("locked", this.pan(nx)); this.say("Locked door. Find a key.", true); }
      return;
    }
    if (t === "o") { this.snd("talk"); this.talk("thistle", this.sage(), true); return; }
    if (t === "i") { this.snd("talk"); this.say(KEEP_SIGNS[this.key()] || "The sign is too worn to read.", true); return; }
    this.x = nx; this.y = ny;
    this.snd(t === "," ? "step_grass" : (this.area === "valley" ? "step" : "step_stone"), this.pan(nx), 0.7);
    this.pickUp(t);
    if (this.over) return;
    if ("123".includes(t)) { const to = KEEP_DOORS[t]; this.snd("door"); this.enter(to.area, to.room, to.x, to.y); return; }
    if (t === "<") { const to = KEEP_EXITS[this.area]; this.snd("door"); this.enter(to.area, to.room, to.x, to.y); return; }
    if (nx === 0 || ny === 0 || nx === 12 || ny === 8) { this.snd("edge", this.pan(nx), 0.5); }
    this.monstersTurn();
  }
  quests() {
    const q = [];
    q.push("Main quest: find the three crystals. You have " + this.crystals + ".");
    q.push(this.wickDone ? "The lost wick: done." : this.hasWick ? "The lost wick: you have it. Bring it to Old Thistle in Home Meadow." : "The lost wick: Old Thistle lost his lantern wick somewhere cold. Find it.");
    q.push(this.pipDone ? "Pipkin the mouse: done." : this.pipSaved ? "Pipkin the mouse: you found him. Tell Old Thistle." : "Pipkin the mouse: Old Thistle's young friend is lost in Mossy Cave. Find him.");
    q.push(this.gemDone ? "Six gems: done." : "Six gems: bring Old Thistle 6 gems. You have " + this.gems + ".");
    return q.join(" ");
  }
  // Old Thistle rewards finished side quests first, then gives advice.
  sageReward() {
    if (this.hasWick && !this.wickDone) {
      this.wickDone = true; this.maxHearts++; this.hearts = this.maxHearts; this.score += 300; this.snd("heart_container");
      return "My lantern wick! Thank you, Rowan. Take this heart container. You now have " + this.maxHearts + " hearts.";
    }
    if (this.pipSaved && !this.pipDone) {
      this.pipDone = true; this.bombs = Math.min(9, this.bombs + 5); this.score += 300; this.snd("item");
      return "Pipkin is home safe! Here are 5 bombs for you.";
    }
    if (this.gems >= 6 && !this.gemDone) {
      this.gemDone = true; this.score += 1000; this.keys++; this.snd("key");
      return "Six shining gems! Take 1000 points and a spare key.";
    }
    return null;
  }
  sage() {
    const reward = this.sageReward();
    if (reward) return reward;
    if (this.crystals === 0) return "Hello, Rowan. Mossy Cave is up and to the left. Use keys on locked doors, and swing your staff with Space. Good luck!";
    if (this.crystals === 1) return "One crystal! Frost Hall is past Frost Ridge, up and to the right. Bombs from the cave can open cracked rock.";
    return "Two crystals! The crystal gate in the Old Ruins will open for you now. The Shadow Tower waits beyond it.";
  }
  pickUp(t) {
    const here = () => this.setTile(this.x, this.y, ".");
    if (t === "k") { this.keys++; here(); this.snd("key"); this.say("You found a key. You have " + plural(this.keys, "key") + ".", true); }
    else if (t === "b") { this.bombs = Math.min(9, this.bombs + 3); here(); this.snd("item"); this.say("You found 3 bombs. Press B to throw one the way you face.", true); }
    else if (t === "h") { here(); this.hearts = this.maxHearts; this.snd("heart"); this.say("A heart. Your hearts are full: " + this.hearts + ".", true); }
    else if (t === "H") { here(); this.maxHearts++; this.hearts = this.maxHearts; this.snd("heart_container"); this.say("A heart container! You now have " + this.maxHearts + " hearts.", true); }
    else if (t === "$") { here(); this.gems++; this.score += 50; this.snd("gem"); this.say("A gem. 50 points. You have " + this.gems + (this.gemDone ? "." : " of 6 for Old Thistle."), true); }
    else if (t === "w") { here(); this.hasWick = true; this.snd("item"); this.say("You found Old Thistle's lantern wick! Bring it to him in Home Meadow.", true); }
    else if (t === "p") { here(); this.pipSaved = true; this.score += 100; this.snd("heart"); this.talk("pipkin", "Rowan! You found me! I'll run straight home to Old Thistle!", true); }
    else if (t === "C") {
      here(); this.crystals++; this.score += 500; this.hearts = this.maxHearts;
      this.snd("crystal");
      if (this.crystals >= 3) { this.over = true; this.won = true; this.music("victory"); this.talk("rowan", "The lantern shines again! Thank you, Old Thistle!", true); this.say("You found all three crystals! The valley lantern shines again. You win! Score " + this.score + ".", true); return; }
      const to = KEEP_EXITS[this.area];
      this.talk("rowan", "I found it! The crystal glows in my lantern.", true);
      this.say("You found the crystal of " + KEEP_AREAS[this.area].name + "! You have " + this.crystals + " of 3. You are carried back to the valley.", true);
      this.enter(to.area, to.room, to.x, to.y, true);
    }
  }
  changeRoom(dx, dy) {
    const [rx, ry] = this.roomId.split(",").map(Number);
    const next = (rx + dx) + "," + (ry + dy);
    if (!KEEP_AREAS[this.area].rooms[next]) { this.snd("bump"); return; }
    let x = dx ? (dx > 0 ? 0 : 12) : this.x, y = dy ? (dy > 0 ? 0 : 8) : this.y;
    this.snd("door");
    this.enter(this.area, next, x, y);
    // Step inside, off the edge.
    if (this.free(x + dx, y + dy)) { this.x += dx; this.y += dy; }
  }
  swing() {
    let [dx, dy] = DIRS[this.facing];
    if (this.easyAim && !this.monsterAt(this.x + dx, this.y + dy)) {
      // Easy aim: turn to the only monster next to you.
      const near = Object.keys(DIRS).filter(d => this.monsterAt(this.x + DIRS[d][0], this.y + DIRS[d][1]));
      if (near.length === 1) { this.facing = near[0]; [dx, dy] = DIRS[this.facing]; }
    }
    const m = this.monsterAt(this.x + dx, this.y + dy);
    if (!m) { this.snd("swing", this.pan(this.x + dx)); this.monstersTurn(); return; }
    this.hurt(m, 1);
    this.monstersTurn();
  }
  hurt(m, n) {
    m.hp -= n;
    if (m.hp > 0) { this.snd(m.kind === "X" ? "boss_hit" : "hit", this.pan(m.x)); if (m.kind === "X") this.say(m.hp + " more", true); return; }
    this.monsters = this.monsters.filter(o => o !== m);
    const info = KEEP_MONSTERS[m.kind];
    this.score += info.points;
    if (m.id >= 0 && this.area !== "valley") { (this.dead[this.key()] = this.dead[this.key()] || {})[m.id] = true; }
    if (m.kind === "X") {
      this.dead[this.key()] = this.dead[this.key()] || {};
      this.dead[this.key()][m.id] = true;
      this.monsters = [];   // its helpers run away
      this.setTile(m.x, m.y, "C");
      this.snd("boss_down");
      this.talk(KEEP_BOSS[this.area], KEEP_BEATEN[this.area], true);
      this.music("keep_dungeon");
      this.say("You beat " + KEEP_AREAS[this.area].boss + "! A crystal appears " + offsetText(m.x - this.x, m.y - this.y) + ".", true);
    } else {
      this.snd("defeat", this.pan(m.x));
      this.say(this.monsterName(m) + " gone.", false);
    }
  }
  bomb() {
    if (this.bombs <= 0) { this.snd("locked"); this.say("You have no bombs.", true); return; }
    this.bombs--;
    const [dx, dy] = DIRS[this.facing], bx = this.x + dx, by = this.y + dy;
    this.snd("bomb", this.pan(bx));
    let opened = false;
    for (let yy = by - 1; yy <= by + 1; yy++)
      for (let xx = bx - 1; xx <= bx + 1; xx++) {
        if (this.tile(xx, yy) === "c") { this.setTile(xx, yy, "."); opened = true; }
        const m = this.monsterAt(xx, yy); if (m) this.hurt(m, 2);
      }
    if (opened) { this.snd("secret"); this.say("Boom! The cracked rock breaks open.", true); }
    this.monstersTurn();
  }
  monstersTurn() {
    this.turn++;
    for (const m of this.monsters.slice()) {
      // A monster that just hit you rests for one turn.
      if (m.rest) { m.rest = 0; continue; }
      const dx = this.x - m.x, dy = this.y - m.y, dist = Math.abs(dx) + Math.abs(dy);
      let moveIt = false, toward = true;
      if (m.kind === "s") { moveIt = this.rng() < 0.5; toward = this.rng() < 0.5; }
      else if (m.kind === "v") { moveIt = true; toward = this.rng() < 0.6; }
      else if (m.kind === "g") { m.wait = (m.wait + 1) % 2; moveIt = m.wait === 0 || dist === 1; }
      else if (m.kind === "X") {
        m.wait = (m.wait + 1) % (this.area === "tower" || this.level > 1.1 ? 1 : 2); moveIt = m.wait === 0 || dist === 1;
        this.bossTimer++;
        if (this.bossTimer % 6 === 0 && this.monsters.length < 3) this.summon(m);
      }
      if (this.level < 0.9 && m.kind !== "X" && this.rng() < 0.3) moveIt = false;
      if (!moveIt) continue;
      if (dist === 1 && toward) {
        const dmg = 1;
        this.hearts -= dmg;
        m.rest = 1;
        this.snd("ouch", this.pan(m.x));
        if (this.hearts <= 0) { this.fall(); return; }
        this.say("Ouch! The " + this.monsterName(m) + " hits you. " + plural(this.hearts, "heart") + " left.", true);
        continue;
      }
      let opts = [];
      if (toward) {
        const sx = Math.sign(dx), sy = Math.sign(dy);
        if (Math.abs(dx) >= Math.abs(dy)) opts = [[sx, 0], [0, sy || 1], [0, -(sy || 1)]];
        else opts = [[0, sy], [sx || 1, 0], [-(sx || 1), 0]];
      } else opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => this.rng() - 0.5);
      for (const [ox, oy] of opts) {
        if ((ox || oy) && this.free(m.x + ox, m.y + oy, true)) { m.x += ox; m.y += oy; break; }
      }
    }
    // Monsters close by make their sound, from their side.
    for (const m of this.monsters) {
      const d = Math.abs(m.x - this.x) + Math.abs(m.y - this.y);
      if (d <= 4) this.snd(m.kind === "X" ? "growl_boss" : "growl_" + m.kind, this.pan(m.x), Math.max(0.25, 1 - (d - 1) * 0.2));
    }
  }
  summon(boss) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (this.free(boss.x + ox, boss.y + oy, true)) {
        this.monsters.push({ kind: this.area === "frost" ? "v" : (this.area === "tower" ? "g" : "s"), x: boss.x + ox, y: boss.y + oy, hp: this.area === "tower" ? 2 : 1, id: -1, wait: 0 });
        this.snd("summon", this.pan(boss.x));
        this.say(KEEP_AREAS[this.area].boss + " calls a helper.", false);
        return;
      }
    }
  }
  fall() {
    this.falls++;
    this.hearts = this.maxHearts;
    this.snd("fall");
    const start = this.area === "valley" ? this.start : { area: this.area, room: KEEP_DOORS[{ cave: "1", frost: "2", tower: "3" }[this.area]].room, x: 6, y: 7 };
    this.say("You fainted! Old Thistle's lantern brings you back. Your hearts are full again.", true);
    this.enter(start.area, start.room, start.x, start.y, true);
  }
};

// ---- 2. Starfall Party: a board game ------------------------------------------
// Four friends go round the Moonlit Garden board, gather coins and buy stars.
// B blue: 3 coins.  R red: lose 3.  L lucky.  U unlucky.  S shop.
var PARTY_BOARD = "BBLBRBSBBUBBLBRBSBBUBRBB".split("");
var PARTY_SPACE = { B: "blue space", R: "red space", L: "lucky space", U: "unlucky space", S: "shop", I: "icy space", V: "steam vent" };
// Three boards. I: an icy space slides you 3 spaces on.  V: a steam vent blows you on, or burns coins.
var PARTY_BOARDS = [
  { name: "Moonlit Garden", spaces: PARTY_BOARD.join("") },
  { name: "Frosty Pier", spaces: "BBIBRBSBIBBLBIRBBSBIBUBBRBI" },
  { name: "Ember Picnic", spaces: "BBVBRBSBLBVBBUBRVBSBBLBVRBBUB" }
];
var PARTY_PLAYERS = ["Maple the raccoon", "Sprout the frog", "Tango the parrot", "Willow the deer"];
var PARTY_IDS = ["maple", "sprout", "tango", "willow"];
var PARTY_LINES = {
  maple: ["My turn! Paws crossed!", "Let me sneak up on that star.", "Shiny coins, here I come!"],
  sprout: ["Hop, hop, hooray, my turn!", "Ribbit! Watch me roll!", "One big leap for a frog!"],
  tango: ["Squawk! Tango's turn! Tango's turn!", "Big numbers, big numbers!", "Fly, little dice, fly!"],
  willow: ["Gently now. My turn.", "Let's see where the path leads.", "Quietly, carefully, here I go."]
};
var PARTY_GAMES = {
  quick: { name: "Quick Draw", how: "Wait for the bell, then press Space as fast as you can. Do not press too soon!" },
  echo: { name: "Echo Notes", how: "Listen to the notes. Then play them back: Up arrow for a high note, Down arrow for a low note." },
  count: { name: "Coin Count", how: "Count the coins as they drop. Then type how many, and press Enter. Up and Down arrows also change the number." },
  rhythm: { name: "Rhythm Tap", how: "Two clicks count you in. Then a drum plays six steady beats: press Space on every beat." },
  catch: { name: "Star Catch", how: "A star twinkles on the left, in the middle, or on the right. Press Left, Up or Right arrow to catch it before it fades." }
};
var STAR_PRICE = 20;

var PartyGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Starfall Party";
    this.humans = Math.max(1, Math.min(4, this.opts.humans || 1));
    this.rounds = this.opts.rounds || 10;
    this.round = 1;
    this.boardInfo = PARTY_BOARDS[this.opts.board || 0] || PARTY_BOARDS[0];
    this.board = this.boardInfo.spaces.split("");
    this.players = PARTY_PLAYERS.map((name, i) => ({ name, id: PARTY_IDS[i], short: name.split(" ")[0], human: i < this.humans, pos: 0, coins: 10, stars: 0, item: null, wins: 0, earned: 0, luck: 0 }));
    this.cur = 0;
    this.star = this.newStar();
    this.phase = "start"; this.wait = 0.3;
    this.mini = null;
    this.prompt = null;
  }
  intro() {
    return "Starfall Party, on the " + this.boardInfo.name + " board. " + plural(this.humans, "player") + " and " + (4 - this.humans) + " computer friends race around the Moonlit Garden for " + this.rounds + " rounds. " +
      "Land on blue spaces for coins, and buy a star for " + STAR_PRICE + " coins when you pass it. After each round, everyone plays a sound game. Most stars wins. " +
      "At the end there are bonus stars for the best sound game player, the biggest coin collector and the luckiest friend. " +
      "Press Space to roll. L tells you about the board, S tells you the scores, Q tells you the bonus star quests.";
  }
  get p() { return this.players[this.cur]; }
  newStar() {
    const blue = this.board.map((t, i) => t === "B" ? i : -1).filter(i => i >= 0 && i !== this.star && !(this.players || []).some(p => p.pos === i));
    return this.rng.pick(blue);
  }
  pan(i) { return Math.sin(i / this.board.length * Math.PI * 2) * 0.8; }
  scores() {
    return this.players.map(p => p.short + ": " + plural(p.stars, "star") + ", " + plural(p.coins, "coin")).join(". ") + ".";
  }
  quests() {
    const lead = (key, what) => {
      const best = Math.max(...this.players.map(p => p[key]));
      return what + ": " + (best > 0 ? this.players.filter(p => p[key] === best).map(p => p.short).join(" and ") + " lead with " + best : "nobody yet");
    };
    return "Bonus stars at the end of the party. " + [lead("wins", "Sound game champion"), lead("earned", "Coin collector"), lead("luck", "Luckiest friend")].join(". ") + ".";
  }
  status() { return "Round " + this.round + " of " + this.rounds + ". " + this.scores(); }
  look() {
    const p = this.p, ahead = (this.star - p.pos + this.board.length) % this.board.length;
    const next = [];
    for (let i = 1; i <= 6; i++) next.push(PARTY_SPACE[this.board[(p.pos + i) % this.board.length]]);
    return p.name + " is on space " + (p.pos + 1) + " of " + this.board.length + ", a " + PARTY_SPACE[this.board[p.pos]] + ". The star is " + (ahead ? plural(ahead, "space") + " ahead" : "right here") +
      ". The next six spaces: " + next.join(", ") + "." + (p.item ? " You hold a double dice." : "");
  }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (this.mini) { this.miniPress(a); return; }
    if (this.prompt && this.p.human) {
      if (a === "yes" || a === "act") this.answer(true);
      else if (a === "no" || a === "back") this.answer(false);
      return;
    }
    if (this.phase === "roll" && this.p.human && a === "act") this.roll();
  }
  tick(dt) {
    if (this.over) return;
    this.ambient(dt, ["amb_garden", "amb_bird2", "amb_breeze"], 9);
    if (this.mini) { this.miniTick(dt); return; }
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.phase === "start") { this.beginTurn(); return; }
    if (this.phase === "roll" && !this.p.human) { this.roll(); return; }
    if (this.prompt && !this.p.human) { this.answer(this.prompt.cpu()); return; }
    if (this.phase === "move") { this.moveStep(); return; }
  }
  beginTurn() {
    const p = this.p;
    this.phase = "roll";
    this.snd("turn", this.pan(p.pos));
    this.music("party");
    this.say(p.name + "'s turn.", true);
    this.talk(p.id, this.rng.pick(PARTY_LINES[p.id]), false);
    if (p.human) this.say(this.humans > 1 ? "Press Space to roll." : "Your turn! Press Space to roll.", false);
    this.wait = 1.2;
  }
  roll() {
    const p = this.p;
    let n = this.rng.int(1, 6), text;
    if (p.item === "double") { const n2 = this.rng.int(1, 6); text = "Double dice: " + n + " and " + n2; n += n2; p.item = null; }
    else text = "Rolled " + n;
    this.left = n;
    this.snd("dice");
    this.say(p.short + ". " + text + ".", true);
    this.phase = "move"; this.wait = 1.0;
  }
  moveStep() {
    const p = this.p;
    p.pos = (p.pos + 1) % this.board.length;
    this.left--;
    if (p.pos === 0) { p.coins += 5; p.earned += 5; this.snd("coins"); this.say("Passed the start. 5 coins.", false); }
    this.snd("hop_" + Math.min(12, this.left), this.pan(p.pos), 0.8);
    this.wait = 0.3;
    if (p.pos === this.star) { this.offerStar(); return; }
    if (this.left <= 0) this.land();
  }
  offerStar() {
    const p = this.p;
    this.snd("star_here");
    if (p.coins < STAR_PRICE) {
      this.say(p.short + " reaches the star, but needs " + STAR_PRICE + " coins and has " + p.coins + ".", true);
      this.wait = 1.5; this.afterStar(); return;
    }
    this.ask(p.human ? "You reached the star! Buy it for " + STAR_PRICE + " coins? You have " + p.coins + ". Press Y for yes or N for no." : p.short + " reached the star.",
      () => true, yes => {
        if (yes) {
          p.coins -= STAR_PRICE; p.stars++;
          this.snd("star_get"); this.snd("amb_cheer", 0, 0.5);
          this.talk(p.id, "A star! A real star! Hooray!", false);
          this.say(p.short + " gets a star! " + plural(p.stars, "star") + " now. The star flies to a new space.", true);
          this.star = this.newStar();
        } else this.say("Not this time.", true);
        this.wait = 1.5; this.afterStar();
      });
  }
  afterStar() { if (this.left <= 0) this.land(true); }
  ask(text, cpu, done) {
    this.prompt = { text, cpu, done };
    this.say(text, true);
    this.wait = 1.5;
  }
  answer(yes) {
    const pr = this.prompt; this.prompt = null;
    this.snd(yes ? "yes" : "no");
    pr.done(yes);
  }
  land(late) {
    const p = this.p, t = this.board[p.pos];
    this.phase = "landed";
    const after = () => { this.wait = Math.max(this.wait, 1.6); this.phase = "next"; this.wait = 1.8; this.queueNext(); };
    if (t === "B") { p.coins += 3; p.earned += 3; this.snd("coins", this.pan(p.pos)); this.say(p.short + " lands on a blue space. 3 coins. " + plural(p.coins, "coin") + " now.", !late); }
    else if (t === "R") { const lost = Math.min(3, p.coins); p.coins -= lost; this.snd("lose_coins", this.pan(p.pos)); this.say(p.short + " lands on a red space. Lost " + plural(lost, "coin") + ".", !late); }
    else if (t === "L") { p.luck++; this.lucky(); }
    else if (t === "I") {
      p.pos = (p.pos + 3) % this.board.length;
      this.snd("party_slide", this.pan(p.pos));
      this.say("Icy space! " + p.short + " slides 3 spaces on, to a " + PARTY_SPACE[this.board[p.pos]] + ".", !late);
      if (p.pos === this.star) { this.left = 0; this.offerStar(); return; }
    } else if (t === "V") {
      if (this.rng() < 0.5) { p.pos = (p.pos + 4) % this.board.length; p.luck++; this.snd("party_vent", this.pan(p.pos)); this.say("Steam vent! Whoosh, " + p.short + " is blown 4 spaces on.", !late); if (p.pos === this.star) { this.left = 0; this.offerStar(); return; } }
      else { const n = Math.min(p.coins, 5); p.coins -= n; this.snd("party_vent", this.pan(p.pos)); this.say("Steam vent! Hot, hot! " + p.short + " drops " + plural(n, "coin") + ".", !late); }
    }
    else if (t === "U") { this.unlucky(); }
    else if (t === "S") {
      if (p.coins >= 6 && !p.item) {
        this.ask(p.human ? "The shop! Buy a double dice for 6 coins? Next turn you roll two dice. Press Y or N." : p.short + " visits the shop.",
          () => p.coins >= 16 || this.rng() < 0.5, yes => {
            if (yes) { p.coins -= 6; p.item = "double"; this.snd("buy"); this.say(p.short + " buys a double dice.", true); }
            else this.say("Nothing bought.", true);
            after();
          });
        return;
      }
      this.snd("shop"); this.say(p.short + " visits the shop, but " + (p.item ? "already has a double dice." : "has too few coins."), !late);
    }
    after();
  }
  lucky() {
    const p = this.p, r = this.rng.int(0, 2);
    this.snd("lucky", this.pan(p.pos));
    if (r === 0) { const n = this.rng.int(5, 10); p.coins += n; p.earned += n; this.say("Lucky space! A friendly breeze brings " + n + " coins.", true); }
    else if (r === 1) { p.item = "double"; this.say("Lucky space! A free double dice.", true); }
    else { this.star = this.newStar(); const ahead = (this.star - p.pos + this.board.length) % this.board.length; this.say("Lucky space! The star moves. It is now " + plural(ahead, "space") + " ahead.", true); }
  }
  unlucky() {
    const p = this.p, r = this.rng.int(0, 1);
    this.snd("unlucky", this.pan(p.pos));
    if (r === 0) { const n = Math.min(p.coins, this.rng.int(4, 8)); p.coins -= n; this.say("Unlucky space! A sneaky crow takes " + plural(n, "coin") + ".", true); }
    else { const back = this.rng.int(2, 4); p.pos = (p.pos - back + this.board.length) % this.board.length; this.say("Unlucky space! A gust blows " + p.short + " back " + back + " spaces.", true); }
  }
  queueNext() {
    this.cur++;
    if (this.cur < 4) { this.phase = "start"; return; }
    this.cur = 0;
    this.startMini();
  }
  // ---- sound games after each round
  startMini() {
    const kind = this.rng.pick(Object.keys(PARTY_GAMES));
    this.mini = { kind, results: [], who: this.players.filter(p => p.human), turn: 0, step: "intro", t: 0 };
    this.snd("minigame");
    this.music("party_game");
    this.say("Round " + this.round + " is over. Sound game: " + PARTY_GAMES[kind].name + "! " + PARTY_GAMES[kind].how, true);
    this.mini.t = 3;
  }
  miniPlayer() { return this.mini.who[this.mini.turn]; }
  miniReady() {
    const m = this.mini, p = this.miniPlayer();
    m.step = "ready"; m.score = 0;
    this.say(p.name + ", press Space when you are ready.", true);
  }
  miniBegin() {
    const m = this.mini;
    m.step = "play"; m.score = 0;
    if (m.kind === "quick") { m.bell = 1.5 + this.rng() * 2.5; m.since = -1; this.snd("ready_go"); }
    if (m.kind === "echo") { m.notes = []; for (let i = 0; i < 6; i++) m.notes.push(this.rng() < 0.5 ? "high" : "low"); m.i = 0; m.t = 0.6; m.listening = false; }
    if (m.kind === "count") { m.n = this.rng.int(5, 12); m.dropped = 0; m.t = 0.8; m.guess = 0; m.asking = false; }
    if (m.kind === "catch") { m.left = 8; m.t = 1; m.side = null; }
    if (m.kind === "rhythm") { m.clock = 0; m.gap = 0.6; m.beats = []; for (let i = 0; i < 8; i++) m.beats.push({ at: 0.8 + i * m.gap, count: i < 2, hit: false }); m.next = 0; }
  }
  miniPress(a) {
    const m = this.mini;
    if (m.step === "ready" && (a === "act" || a === "yes")) { this.miniBegin(); return; }
    if (m.step !== "play") return;
    if (m.kind === "quick" && a === "act") {
      if (m.since < 0) { this.snd("buzz"); this.say("Too soon!", true); this.miniDone(0, "pressed too soon"); }
      else { const ms = Math.round(m.since * 1000); this.snd("yes"); this.miniDone(Math.max(1, 2000 - ms), ms + " milliseconds"); }
    } else if (m.kind === "echo" && m.listening && (a === "up" || a === "down")) {
      const want = m.notes[m.i], got = a === "up" ? "high" : "low";
      this.snd("note_" + got);
      if (want !== got) { this.snd("buzz"); this.miniDone(m.i, m.i + " notes right"); return; }
      m.i++;
      if (m.i >= m.notes.length) this.miniDone(m.i, "all " + m.i + " notes right");
    } else if (m.kind === "count" && m.asking) {
      if (/^d\d$/.test(a)) { m.guess = Math.min(99, (m.typed ? m.guess * 10 : 0) + Number(a[1])); m.typed = true; this.say(String(m.guess), true); }
      else if (a === "up" || a === "down") { m.guess = Math.max(0, m.guess + (a === "up" ? 1 : -1)); m.typed = false; this.say(String(m.guess), true); }
      else if (a === "act" || a === "enter") {
        const off = Math.abs(m.guess - m.n);
        this.snd(off ? "no" : "yes");
        this.miniDone(Math.max(0, 10 - off), "you said " + m.guess + ", there were " + m.n);
      }
    } else if (m.kind === "rhythm" && a === "act") {
      const b = m.beats.find(b => !b.count && !b.hit && Math.abs(b.at - m.clock) < 0.17);
      if (b) { b.hit = true; m.score++; this.snd("catch", 0, 0.5); } else this.snd("miss", 0, 0.5);
    } else if (m.kind === "catch" && m.side !== null && ["left", "up", "down", "right"].includes(a)) {
      const side = a === "left" ? 0 : a === "right" ? 2 : 1;
      if (side === m.side) { m.score++; this.snd("catch", [-0.8, 0, 0.8][side]); } else this.snd("miss");
      m.side = null; m.t = 0.5 + this.rng() * 0.7;
      m.left--; if (m.left <= 0) this.miniDone(m.score, m.score + " of 8 caught");
    }
  }
  miniTick(dt) {
    const m = this.mini;
    if (m.step === "intro") { m.t -= dt; if (m.t <= 0) { if (m.who.length) this.miniReady(); else this.miniFinish(); } return; }
    if (m.step === "between") { m.t -= dt; if (m.t <= 0) { if (m.turn < m.who.length) this.miniReady(); else this.miniFinish(); } return; }
    if (m.step === "end") { m.t -= dt; if (m.t <= 0) this.miniEnd(); return; }
    if (m.step !== "play") return;
    if (m.kind === "quick") {
      if (m.since >= 0) { m.since += dt; if (m.since > 2) { this.snd("no"); this.miniDone(0, "too slow"); } }
      else { m.bell -= dt; if (m.bell <= 0) { m.since = 0; this.snd("bell"); } }
    } else if (m.kind === "echo" && !m.listening) {
      m.t -= dt;
      if (m.t <= 0) {
        if (m.i < m.notes.length) { this.snd("note_" + m.notes[m.i]); m.i++; m.t = 0.55; }
        else { m.listening = true; m.i = 0; this.snd("your_turn"); this.say("Now you.", true); }
      }
    } else if (m.kind === "count" && !m.asking) {
      m.t -= dt;
      if (m.t <= 0) {
        if (m.dropped < m.n) { this.snd("coin_drop", (this.rng() - 0.5) * 1.2); m.dropped++; m.t = 0.2 + this.rng() * 0.25; }
        else { m.asking = true; m.typed = false; this.say("How many coins? Type the number and press Enter.", true); }
      }
    } else if (m.kind === "rhythm") {
      m.clock += dt;
      while (m.next < m.beats.length && m.beats[m.next].at <= m.clock) { this.snd(m.beats[m.next].count ? "rhythm_count" : "rhythm_beat"); m.next++; }
      if (m.clock > m.beats[m.beats.length - 1].at + 0.6) this.miniDone(m.score, m.score + " of 6 beats on time");
    } else if (m.kind === "catch") {
      m.t -= dt;
      if (m.side === null && m.t <= 0) { m.side = this.rng.int(0, 2); m.t = 1.3 / Math.max(0.8, this.level); this.snd("twinkle", [-0.85, 0, 0.85][m.side]); }
      else if (m.side !== null && m.t <= 0) { this.snd("miss"); m.side = null; m.t = 0.6; m.left--; if (m.left <= 0) this.miniDone(m.score, m.score + " of 8 caught"); }
    }
  }
  miniDone(score, text) {
    const m = this.mini, p = this.miniPlayer();
    m.results.push({ p, score });
    m.turn++; m.step = "between"; m.t = 2;
    this.say(p.short + ": " + text + ".", false);
  }
  miniFinish() {
    const m = this.mini;
    for (const p of this.players.filter(q => !q.human)) {
      let s;
      if (m.kind === "quick") s = 2000 - this.rng.int(260, 620);
      else if (m.kind === "echo") s = this.rng.int(2, 6);
      else if (m.kind === "count") s = 10 - this.rng.int(0, 2);
      else if (m.kind === "rhythm") s = this.rng.int(2, 6);
      else s = this.rng.int(4, 8);
      m.results.push({ p, score: s });
    }
    const best = Math.max(...m.results.map(r => r.score));
    const winners = m.results.filter(r => r.score === best && best > 0).map(r => r.p);
    for (const w of winners) { w.coins += 10; w.earned += 10; w.wins++; }
    if (winners.length) this.talk(winners[0].id, "I did it! Ten coins for me!", false);
    this.snd(winners.some(w => w.human) ? "win_small" : "lose_small");
    this.say((winners.length ? winners.map(w => w.short).join(" and ") + (winners.length > 1 ? " win" : " wins") + " " + PARTY_GAMES[m.kind].name + " and 10 coins!" : "Nobody wins this time.") + " " + this.scores(), true);
    m.step = "end"; m.t = 3;
  }
  miniEnd() {
    this.mini = null;
    if (this.round >= this.rounds) { this.finish(); return; }
    this.round++;
    if (this.round === this.rounds) { this.snd("last_round"); this.say("Last round!", true); }
    this.phase = "start"; this.wait = 1.5;
  }
  finish() {
    const bonus = [["wins", "the sound game champion"], ["earned", "the coin collector"], ["luck", "the luckiest friend"]].map(([key, what]) => {
      const best = Math.max(...this.players.map(p => p[key]));
      if (best <= 0) return null;
      const who = this.players.filter(p => p[key] === best);
      for (const p of who) p.stars++;
      return "A bonus star for " + what + ": " + who.map(p => p.short).join(" and ") + ".";
    }).filter(Boolean);
    if (bonus.length) { this.snd("star_get"); this.say("Bonus stars! " + bonus.join(" "), true); }
    const order = this.players.slice().sort((a, b) => b.stars - a.stars || b.coins - a.coins);
    this.over = true;
    this.won = order[0].human;
    this.music("victory");
    this.talk(order[0].id, "What a party! Thank you, friends!", false);
    this.score = this.players.filter(p => p.human).reduce((s, p) => Math.max(s, p.stars * 100 + p.coins), 0);
    this.snd(this.won ? "win" : "gameover");
    this.say("The party is over! " + order.map((p, i) => ["First", "Second", "Third", "Fourth"][i] + ": " + p.name + ", " + plural(p.stars, "star") + " and " + plural(p.coins, "coin")).join(". ") + ". " +
      (this.won ? "Well done!" : "Good game!"), true);
  }
};

// ---- 3. Boulder Peak: a climbing game -----------------------------------------
// Tuck the pika climbs five ledges, each 16 steps wide, to reach Dot, the
// little goat at the top right. Rumbold the stone giant, at the top left,
// rolls boulders. They roll along a ledge, drop off its end to the ledge
// below, and roll back the other way. Sometimes they tumble down a ladder.
var PEAK_W = 16, PEAK_LEDGES = 5;
var PEAK_LEVELS = [
  { name: "Pinecone Hill", ladders: [[0, 13], [1, 3], [2, 12], [3, 4]], gems: [[1, 8], [3, 10]] },
  { name: "Granite Gorge", ladders: [[0, 10], [0, 14], [1, 2], [2, 9], [3, 5], [3, 12]], gems: [[0, 5], [2, 4], [3, 14]] },
  { name: "Thunder Cliffs", ladders: [[0, 7], [1, 1], [1, 11], [2, 14], [3, 3], [3, 9]], gems: [[1, 6], [2, 2], [4, 8]] },
  { name: "Rumbold's Summit", ladders: [[0, 14], [1, 6], [2, 1], [2, 13], [3, 8]], gems: [[0, 3], [2, 7], [3, 13], [4, 6]] },
  // The far side of the mountains: fast boulders (fast: how many of them), and double throws.
  { name: "Icicle Ridge", ladders: [[0, 4], [0, 12], [1, 8], [2, 3], [2, 14], [3, 10]], gems: [[0, 8], [1, 2], [2, 10], [3, 5]], fast: 0.25 },
  { name: "Echo Canyon", ladders: [[0, 15], [1, 0], [1, 9], [2, 6], [3, 1], [3, 13]], gems: [[0, 6], [1, 12], [2, 1], [3, 8], [4, 4]], fast: 0.3 },
  { name: "Storm Spire", ladders: [[0, 2], [0, 9], [1, 13], [2, 5], [3, 11]], gems: [[1, 4], [2, 9], [3, 2], [4, 10]], fast: 0.3, double: true },
  { name: "Cloud Crown", ladders: [[0, 11], [1, 4], [1, 14], [2, 8], [3, 2], [3, 15]], gems: [[0, 2], [1, 9], [2, 13], [3, 6], [4, 3]], fast: 0.4, double: true }
];
// A ledge's boulders roll right on even ledges and left on odd ones (the top, 4, rolls right).
var peakDir = f => (f % 2 === 0 ? 1 : -1);

var PeakGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Boulder Peak";
    this.lives = 3; this.loop = 0; this.lvl = 0;
    this.beacon = this.opts.beacon !== false;
    this.loadLevel(true);
  }
  intro() {
    return "Boulder Peak. You are Tuck the pika. Rumbold the stone giant has carried Dot the baby yak to the top of the mountain. " +
      "Climb the ladders to the top ledge and walk right to Dot. Left and Right arrows walk. Up and Down climb a ladder. Space jumps over a boulder. " +
      "A rumble from one side means a boulder is rolling toward you, and gets louder and higher as it comes. Two fast high beeps mean jump now! " +
      "L tells you where you are and where the ladders are.";
  }
  get L() { return PEAK_LEVELS[this.lvl]; }
  speed() { return this.level * (1 + this.loop * 0.25) * (1 + this.lvl * 0.12); }
  loadLevel(first) {
    this.ledge = 0; this.x = 0; this.rung = 0;    // rung 1 or 2: part way up a ladder
    this.air = 0; this.boulders = []; this.spawnT = 1.5; this.moveT = 0; this.beaconT = 1;
    this.bonus = 3000; this.bonusT = 0; this.safe = 0;
    this.gems = this.L.gems.map(g => ({ ledge: g[0], x: g[1] }));
    this.gemQuest = false;
    this.snd(first ? "go" : "level");
    this.music("peak");
    this.say(this.L.name + ", mountain " + (this.lvl + 1) + " of " + PEAK_LEVELS.length + ". " + (first ? "" : "Go!") + " Quest: pick up all " + this.gems.length + " gems for 500 bonus points." +
      (this.L.fast ? " Watch out for fast boulders: their rumble is higher." : "") + (this.L.double ? " Rumbold throws two at a time here!" : ""), true);
    this.talk("dot", ["Help! Tuck, please climb up and get me!", "Tuck! He took me again! Up here!", "Hurry, Tuck, it's windy up here!", "Tuck, this is the very top! Be careful!",
      "Brr! Tuck, it's icy over here!", "Tuck! Tuck! Tuck! Hear my echo?", "The storm is loud, Tuck, but I can hear you!", "We're above the clouds, Tuck! One last climb!"][this.lvl], false);
    this.talk("rumbold", ["Ho ho! Rumble, tumble, down they go!", "Little pika, you will never reach the top!", "More boulders! Bigger boulders!", "This is my mountain! Go home!",
      "My icy boulders roll faster! Ho ho!", "ROLL! Roll... roll... roll...", "Two at a time! Can you jump them both?", "This is my last mountain, and my best boulders!"][this.lvl], false);
    this.throws = 0;
  }
  ladderUp(f, x) { return this.L.ladders.some(l => l[0] === f && l[1] === x); }
  ladderDown(f, x) { return f > 0 && this.ladderUp(f - 1, x); }
  pan(x) { return (x - this.x) / 8 * 0.9; }
  absPan(x) { return (x - 7.5) / 7.5 * 0.9; }
  ladderText() {
    const up = this.L.ladders.filter(l => l[0] === this.ledge).map(l => l[1] - this.x);
    const down = this.L.ladders.filter(l => l[0] === this.ledge - 1).map(l => l[1] - this.x);
    const say = (list, w) => list.map(d => d === 0 ? w + " here" : w + " " + Math.abs(d) + (d > 0 ? " right" : " left")).join(", ");
    const bits = [];
    if (this.ledge === PEAK_LEDGES - 1) bits.push("Dot " + (PEAK_W - 1 - this.x) + " steps right");
    if (up.length) bits.push(say(up, "ladder up"));
    if (down.length) bits.push(say(down, "ladder down"));
    return bits.join(". ");
  }
  look() {
    let t = "Ledge " + (this.ledge + 1) + " of " + PEAK_LEDGES + ", step " + (this.x + 1) + " of " + PEAK_W + ". ";
    if (this.rung) t = "On a ladder between ledge " + (this.ledge + 1) + " and " + (this.ledge + 2) + ". ";
    t += this.ladderText() + ". ";
    const mine = this.boulders.filter(b => b.ledge === this.ledge && !b.ladder);
    t += mine.length ? plural(mine.length, "boulder") + " on your ledge: " + mine.map(b => Math.abs(b.x - this.x) + (b.x > this.x ? " right" : " left") + ((b.x - this.x) * b.dir < 0 ? ", coming" : ", going away")).join("; ") + "." : "No boulders on your ledge.";
    return t;
  }
  status() { return plural(this.lives, "life", "lives") + ". Score " + this.score + ". Bonus " + this.bonus + ". " + this.L.name + "."; }
  quests() { return "Mountain " + (this.lvl + 1) + " of " + PEAK_LEVELS.length + ", " + this.L.name + ". Main quest: reach Dot at the top right. Gem quest: " + (this.gemQuest ? "done." : plural(this.gems.length, "gem") + " left to find. " + this.gems.map(g => "ledge " + (g.ledge + 1) + " step " + (g.x + 1)).join(", ") + "."); }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (this.dying > 0) return;
    if (a === "act" || a === "jump") {
      if (this.air > 0 || this.rung) return;
      this.air = 0.75 / Math.min(1.25, Math.max(0.85, this.speed())); this.snd("jump", 0, 0.8); return;
    }
    if (a === "left" || a === "right") {
      if (this.rung) { this.snd("bump"); return; }
      const nx = this.x + (a === "left" ? -1 : 1);
      if (nx < 0 || nx >= PEAK_W) { this.snd("bump", a === "left" ? -0.8 : 0.8); return; }
      this.x = nx;
      this.snd("step_" + this.ledge, this.absPan(this.x), 0.6);
      this.arrive();
      return;
    }
    if (a === "up") {
      if (this.air > 0) return;
      if (this.rung || this.ladderUp(this.ledge, this.x)) {
        this.rung++; this.snd("climb_" + Math.min(14, this.ledge * 3 + this.rung), this.absPan(this.x), 0.7);
        if (this.rung >= 3) { this.rung = 0; this.ledge++; this.snd("ledge"); this.say("Ledge " + (this.ledge + 1) + ".", false); this.arrive(); }
      } else this.snd("no_ladder");
      return;
    }
    if (a === "down") {
      if (this.air > 0) return;
      if (this.rung) {
        this.rung--; this.snd("climb_" + Math.min(14, this.ledge * 3 + this.rung), this.absPan(this.x), 0.7);
        if (this.rung === 0) this.arrive();
      } else if (this.ladderDown(this.ledge, this.x)) {
        this.ledge--; this.rung = 2; this.snd("climb_" + (this.ledge * 3 + 2), this.absPan(this.x), 0.7);
      } else this.snd("no_ladder");
    }
  }
  arrive() {
    const g = this.gems.find(g => g.ledge === this.ledge && g.x === this.x);
    if (g) {
      this.gems = this.gems.filter(o => o !== g); this.score += 50; this.snd("gem");
      if (!this.gems.length && !this.gemQuest) { this.gemQuest = true; this.score += 500; this.snd("extralife_peak"); this.say("Gem quest done! 500 bonus points.", false); }
    }
    if (this.ledge === PEAK_LEDGES - 1 && this.x === PEAK_W - 1) { this.reachTop(); return; }
    const up = this.ladderUp(this.ledge, this.x), down = this.ladderDown(this.ledge, this.x);
    if (up && down) this.snd("ladder_both"); else if (up) this.snd("ladder_up"); else if (down) this.snd("ladder_down");
  }
  reachTop() {
    this.score += this.bonus;
    this.snd("rescue");
    this.talk("dot", "Tuck! You made it! Thank you!", true);
    this.talk("tuck", ["Got you, Dot!", "Here I am, Dot!", "Hold on, Dot, I'm here!", "Phew! Made it!"][this.lvl % 4], false);
    this.say("You reached Dot! Bonus " + this.bonus + ". Score " + this.score + ".", true);
    this.lvl++;
    if (this.lvl >= PEAK_LEVELS.length) {
      this.lvl = 0; this.loop++;
      if (!this.opts.endless) { this.over = true; this.won = true; this.snd("win"); this.music("victory"); this.talk("tuck", "We did it, Dot! Let's go home!", true); this.say("You climbed all eight mountains! Rumbold gives up and goes home. You win with " + this.score + " points!", true); return; }
      this.say("Rumbold runs back to the first mountain. Round two, faster!", false);
    }
    this.loadLevel(false);
  }
  tick(dt) {
    if (this.over) return;
    if (this.dying > 0) { this.dying -= dt; if (this.dying <= 0) this.respawn(); return; }
    const sp = this.speed();
    this.ambient(dt, ["amb_wind", "amb_wind2", "amb_eagle"], 8);
    if (this.air > 0) { this.air -= dt; if (this.air <= 0) { this.air = 0; this.snd("land", 0, 0.6); } }
    if (this.safe > 0) this.safe -= dt;
    this.bonusT += dt;
    if (this.bonusT >= 1) { this.bonusT -= 1; this.bonus = Math.max(0, this.bonus - 50); if (this.bonus === 500) { this.snd("bonus_low"); this.say("Hurry, bonus is low!", false); } }
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = Math.max(1.4, 3.6 / sp) * (0.8 + this.rng() * 0.5);
      this.boulders.push({ ledge: PEAK_LEDGES - 1, x: 1, dir: 1, ladder: 0, fast: this.rng() < (this.L.fast || 0) });
      this.snd("throw", -0.9, 0.7);
      if (this.L.double && this.rng() < 0.5) this.second = 0.9;
      if (++this.throws % 5 === 0) this.snd("voice_rumbold", -0.9, 0.5);
    }
    if (this.second > 0) { this.second -= dt; if (this.second <= 0) { this.boulders.push({ ledge: PEAK_LEDGES - 1, x: 1, dir: 1, ladder: 0 }); this.snd("throw", -0.9, 0.6); } }
    this.moveT -= dt;
    if (this.moveT <= 0) { this.moveT = 0.42 / sp; this.moveBoulders(); }
    // Fast boulders take an extra step half-way between.
    this.fastT = (this.fastT || 0) - dt;
    if (this.fastT <= 0) { this.fastT = 0.42 / sp; if (this.boulders.some(b => b.fast)) this.moveBoulders(true); }
    if (this.beacon) {
      this.beaconT -= dt;
      if (this.beaconT <= 0) { this.beaconT = 2.2; this.ping(); }
    }
  }
  ping() {
    let target;
    if (this.ledge === PEAK_LEDGES - 1) target = PEAK_W - 1;
    else {
      const ups = this.L.ladders.filter(l => l[0] === this.ledge).map(l => l[1]);
      if (!ups.length || this.rung) return;
      target = ups.sort((a, b) => Math.abs(a - this.x) - Math.abs(b - this.x))[0];
    }
    const d = target - this.x;
    if (d === 0) { this.snd("beacon_here", 0, 0.5); return; }
    this.snd("beacon", Math.sign(d) * 0.85, Math.max(0.25, 0.7 - Math.abs(d) * 0.04));
  }
  moveBoulders(fastOnly) {
    const before = this.boulders.map(b => ({ ledge: b.ledge, x: b.x, ladder: b.ladder }));
    for (const b of this.boulders) {
      if (fastOnly && !b.fast) continue;
      if (b.ladder) {           // tumbling down a ladder: two steps
        b.ladder--;
        if (b.ladder === 0) { b.ledge--; b.dir = peakDir(b.ledge); if (b.ledge === this.ledge) this.snd("thud", this.pan(b.x), 0.9); }
        continue;
      }
      // Sometimes a boulder takes a ladder down.
      if (this.ladderDown(b.ledge, b.x) && this.rng() < 0.22 + this.lvl * 0.06) { b.ladder = 2; this.snd("tumble", this.pan(b.x), b.ledge - 1 === this.ledge ? 0.9 : 0.4); continue; }
      const nx = b.x + b.dir;
      if (nx < 0 || nx >= PEAK_W) {
        if (b.ledge === 0) { b.gone = true; continue; }
        b.ledge--; b.dir = peakDir(b.ledge);
        if (b.ledge === this.ledge) this.snd("thud", this.pan(b.x), 0.9);
      } else b.x = nx;
    }
    this.boulders = this.boulders.filter(b => !b.gone);
    // Hits and jumps.
    this.boulders.forEach((b, i) => {
      const was = before[i] || b;
      const onMe = !b.ladder && b.ledge === this.ledge && !this.rung;
      const crossed = onMe && was.ledge === b.ledge && !was.ladder && ((was.x < this.x && b.x >= this.x) || (was.x > this.x && b.x <= this.x));
      const landedOn = onMe && b.x === this.x && (was.ledge !== b.ledge || was.ladder);
      if (onMe && (b.x === this.x || crossed || landedOn)) {
        if (this.air > 0 && !landedOn) { if (!b.jumped) { b.jumped = true; this.score += 100; this.snd("over", 0, 0.8); } }
        else if (this.safe <= 0) this.hit();
      }
      // A boulder rolling down the ladder you are on.
      if (b.ladder && this.rung && b.x === this.x && b.ledge === this.ledge + 1 && this.safe <= 0) this.hit();
    });
    // Warnings for boulders rolling toward you on your ledge.
    if (!this.rung && this.dying <= 0 || this.dying === undefined) {
      let nearest = null;
      for (const b of this.boulders) {
        if (b.ladder || b.ledge !== this.ledge) continue;
        const d = (this.x - b.x) * b.dir;    // > 0: coming toward you
        if (d > 0 && d <= 6 && (!nearest || d < nearest.d)) nearest = { b, d };
      }
      if (nearest) {
        const side = nearest.b.x < this.x ? -0.85 : 0.85;
        if (nearest.d === 1 || (nearest.b.fast && nearest.d === 2)) this.snd("jump_now", side * 0.5, 1);
        else if (nearest.b.fast) this.snd("rumble_fast", side, 0.35 + (7 - nearest.d) * 0.1);
        else this.snd("rumble_" + nearest.d, side, 0.35 + (7 - nearest.d) * 0.1);
      }
    }
  }
  hit() {
    if (this.dying > 0 || this.over) return;
    this.lives--;
    this.snd("crash");
    this.dying = 1.6;
    this.say(this.lives > 0 ? "Bonk! A boulder got you. " + plural(this.lives, "life", "lives") + " left." : "Bonk! No lives left.", true);
  }
  respawn() {
    this.dying = 0;
    if (this.lives <= 0) { this.over = true; this.snd("gameover"); this.say("Game over. Score " + this.score + ".", true); return; }
    this.boulders = []; this.ledge = 0; this.x = 0; this.rung = 0; this.air = 0; this.safe = 1.5; this.spawnT = 1.5;
    this.snd("respawn");
  }
};

// ---- 4. Comet Run: a speed game ------------------------------------------------
// Skye the swift races down a three-lane track. The track comes in rows;
// Skye flies forward by itself, faster and faster.
// spark: pick it up.  spike: jump (Up or Space).  bar: duck (Down).
// wall: move to another lane.  spring: a big bounce for points.
var COMET_ZONES = [
  { name: "Clover Meadow", speed: 5, length: 360 },
  { name: "Crystal Caverns", speed: 6.3, length: 420 },
  { name: "Starlight Skyway", speed: 7.6, length: 480 },
  { name: "Coral Current", speed: 7.2, length: 460, bubbles: true },
  { name: "Thunder Clouds", speed: 7.8, length: 500, bolts: true, gusts: true },
  { name: "Comet Core", speed: 8.4, length: 540, bolts: true, gusts: true, bubbles: true }
];
var COMET_GOAL = [20, 25, 30, 30, 30, 35];   // sparks to gather in each zone: the zone quest
var COMET_WHAT = { spark: "spark", spike: "spikes", bar: "low bar", wall: "wall", spring: "spring", bubble: "bubble", bolt: "lightning", gust: "gust of wind" };
var LANE_PAN = [-0.85, 0, 0.85];
var LANE_WORD = ["left", "middle", "right"];

var CometGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Comet Run";
    this.lives = 3; this.sparks = 0; this.zoneN = 0;
    this.startZone(true);
  }
  intro() {
    return "Comet Run. You are Skye the swift, the fastest flyer in the sky. Race through six zones. " +
      "Left and Right arrows change lanes. Up or Space jumps over spikes. Down ducks under low bars. Move to another lane to miss a wall. " +
      "Every thing on the track makes its own sound from its lane, left, middle or right, before you reach it. Pick up sparks: they guard you from one hit.";
  }
  get zone() { return COMET_ZONES[Math.min(this.zoneN, COMET_ZONES.length - 1)]; }
  startZone(first) {
    this.lane = 1; this.pos = 0; this.air = 0; this.duck = 0; this.safe = 0; this.hitT = 0;
    this.rows = this.build(this.zone);
    this.zoneSparks = 0; this.goalDone = false;
    this.next = 0;
    this.started = 1.5;
    this.snd(first ? "go" : "zone");
    const extra = this.zoneN === 3 ? " New: bubbles give 3 sparks each." : this.zoneN === 4 ? " New: lightning strikes a lane after a crackle; get out of that lane. Gusts of wind push you one lane, from the side you hear them." : "";
    this.say(this.zone.name + ", zone " + (this.zoneN + 1) + " of " + COMET_ZONES.length + ". Quest: gather " + COMET_GOAL[this.zoneN] + " sparks in this zone." + extra + " Ready... go!", true);
    this.music(["comet", "comet_caves", "comet_sky", "comet_caves", "comet_sky", "comet"][this.zoneN]);
    this.talk("skye", ["Wings out! Let's fly!", "Into the caverns! Keep low!", "Up to the stars! Fastest ever!", "Splash! Bubbles, bubbles everywhere!", "Thunder! Stay sharp, wings ready!", "The comet core! This is it!"][this.zoneN], false);
  }
  build(z) {
    const out = [], r = this.rng;
    let row = 24;
    while (row < z.length - 10) {
      const k = r();
      const lane = r.int(0, 2);
      if (k < 0.28) {                  // a line of sparks
        const n = r.int(3, 5);
        for (let i = 0; i < n; i++) out.push({ row: row + i, lane, type: "spark" });
        row += n;
      } else if (k < 0.45) out.push({ row, lane, type: "spike" });
      else if (k < 0.58) { for (let l = 0; l < 3; l++) out.push({ row, lane: l, type: "bar" }); }
      else if (k < 0.66 && this.zoneN > 0) { for (let l = 0; l < 3; l++) out.push({ row, lane: l, type: "spike" }); }
      else if (k < 0.85) {
        out.push({ row, lane, type: "wall" });
        if (this.zoneN > 0 && r() < 0.5) out.push({ row, lane: (lane + r.int(1, 2)) % 3, type: "wall" });
      } else if (k < 0.92) out.push({ row, lane, type: z.bubbles && r() < 0.6 ? "bubble" : "spring" });
      else if (z.bolts && r() < 0.6) out.push({ row, lane, type: "bolt" });
      else if (z.gusts && r() < 0.6) out.push({ row, lane: 1, type: "gust", push: r() < 0.5 ? -1 : 1 });
      else out.push({ row, lane, type: "spike" });
      // Leave enough time to hear the next thing and act.
      row += Math.ceil(z.speed * this.level * (1.15 + r() * 0.8)) + 2;
    }
    out.sort((a, b) => a.row - b.row);
    for (const o of out) { o.warned = 0; o.done = false; }
    return out;
  }
  speedNow() { return this.zone.speed * this.level * (1 + Math.min(0.25, this.pos / this.zone.length * 0.25)); }
  status() { return plural(this.lives, "life", "lives") + ", " + plural(this.sparks, "spark") + ". Score " + this.score + ". " + this.zone.name + ", " + Math.round(100 * this.pos / this.zone.length) + " percent of the way."; }
  look() {
    const ahead = this.rows.filter(o => !o.done && o.row > this.pos && o.row < this.pos + this.speedNow() * 2.5);
    return "You are in the " + LANE_WORD[this.lane] + " lane. " + (ahead.length ? "Coming up: " + ahead.slice(0, 5).map(o => COMET_WHAT[o.type] + " in the " + LANE_WORD[o.lane] + " lane").join(", ") + "." : "The track ahead is clear.");
  }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (this.hitT > 0) return;
    if (a === "left" || a === "right") {
      const nl = this.lane + (a === "left" ? -1 : 1);
      if (nl < 0 || nl > 2) { this.snd("bump", a === "left" ? -0.85 : 0.85); return; }
      this.lane = nl; this.snd("swish", LANE_PAN[nl], 0.7);
    } else if ((a === "up" || a === "act") && this.air <= 0) {
      this.air = 0.6; this.duck = 0; this.snd("jump", LANE_PAN[this.lane], 0.8);
    } else if (a === "down" && this.air <= 0) {
      this.duck = 0.6; this.snd("duck", LANE_PAN[this.lane], 0.8);
    }
  }
  tick(dt) {
    if (this.over) return;
    if (this.started > 0) { this.started -= dt; return; }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0 && this.lives <= 0) this.finish(false); return; }
    const sp = this.speedNow();
    this.ambient(dt, this.zoneN === 1 ? ["amb_drip", "amb_echo", "amb_whoosh"] : ["amb_whoosh", "amb_breeze", "amb_whoosh2"], 6);
    const old = this.pos;
    this.pos += sp * dt;
    if (this.air > 0) { this.air -= dt; if (this.air <= 0) this.snd("land", LANE_PAN[this.lane], 0.5); }
    if (this.duck > 0) this.duck -= dt;
    if (this.safe > 0) this.safe -= dt;
    // Footsteps, faster as Skye speeds up.
    if (Math.floor(old) !== Math.floor(this.pos) && Math.floor(this.pos) % 2 === 0 && this.air <= 0) this.snd("run", LANE_PAN[this.lane], 0.25);
    for (let i = this.next; i < this.rows.length; i++) {
      const o = this.rows[i];
      if (o.row > this.pos + sp * 1.6) break;
      if (o.done) continue;
      const secs = (o.row - this.pos) / sp;
      // First warning about 1.5 seconds before, then "now" about half a second before.
      if (o.warned === 0 && secs <= 1.5) { o.warned = 1; if (!this.sameRowSeen(o)) this.warn(o, false); }
      if (o.warned === 1 && secs <= 0.5 && o.type !== "spark" && o.type !== "bubble" && o.type !== "gust") { o.warned = 2; if (o.lane === this.lane && !this.sameRowSeen(o, 2)) this.warn(o, true); }
      if (o.row <= this.pos) { o.done = true; this.meet(o); }
    }
    while (this.next < this.rows.length && this.rows[this.next].done) this.next++;
    if (this.pos >= this.zone.length) this.endZone();
  }
  sameRowSeen(o, level) {
    // Things in the same row are told once: "bar" across all lanes is one sound.
    return this.rows.some(p => p !== o && p.row === o.row && p.type === o.type && p.warned >= (level || 1) && p.lane < o.lane && (o.type === "bar" || o.type === "spike" && level !== 2));
  }
  warn(o, now) {
    if (o.type === "gust") { if (!now) this.snd("warn_gust", o.push * 0.85, 1); return; }
    const across = this.rows.filter(p => p.row === o.row && p.type === o.type).length === 3;
    const pan = across ? 0 : LANE_PAN[o.lane];
    if (!now) this.snd("warn_" + o.type, pan, o.lane === this.lane || across ? 1 : 0.6);
    else this.snd("now_" + o.type, pan, 1);
  }
  meet(o) {
    if (o.type === "gust") {
      const nl = Math.max(0, Math.min(2, this.lane + o.push));
      if (nl !== this.lane && this.air <= 0) { this.lane = nl; this.snd("gust_push", LANE_PAN[nl]); this.say("Whoosh! Pushed to the " + LANE_WORD[nl] + " lane.", false); }
      return;
    }
    if (o.lane !== this.lane) return;
    if (o.type === "bubble") { this.sparks += 3; this.zoneSparks += 3; this.score += 30; this.snd("bubble", LANE_PAN[o.lane], 0.8); this.goalCheck(); return; }
    if (o.type === "spark") { this.sparks++; this.zoneSparks++; this.goalCheck(); this.score += 10; this.snd("spark", LANE_PAN[o.lane], 0.8); if (this.sparks % 50 === 0) { this.lives++; this.snd("extra_life"); this.talk("skye", "Woo-hoo! Fifty sparks! An extra life!", false); } return; }
    if (o.type === "spring") { this.air = 1.0; this.score += 100; this.snd("spring", LANE_PAN[o.lane]); return; }
    if (this.safe > 0) return;
    const ok = (o.type === "spike" && this.air > 0) || (o.type === "bar" && this.duck > 0);
    if (ok) { this.score += 50; this.snd(o.type === "spike" ? "cleared" : "cleared_low", LANE_PAN[o.lane], 0.7); return; }
    this.hurt(o);
  }
  goalCheck() {
    if (!this.goalDone && this.zoneSparks >= COMET_GOAL[this.zoneN]) { this.goalDone = true; this.score += 1000; this.snd("extra_life"); this.talk("skye", "Zone quest done! " + COMET_GOAL[this.zoneN] + " sparks! A thousand points!", false); }
  }
  quests() { return this.zone.name + ", zone " + (this.zoneN + 1) + " of " + COMET_ZONES.length + ". Zone quest: gather " + COMET_GOAL[this.zoneN] + " sparks. " + (this.goalDone ? "Done!" : "You have " + this.zoneSparks + ".") + " Main quest: reach the end of every zone."; }
  hurt(o) {
    const what = { spike: "Spikes", bar: "A low bar", wall: "A wall", bolt: "Lightning" }[o.type];
    if (this.sparks > 0) {
      this.sparks = 0; this.safe = 1.2;
      this.snd("lose_sparks");
      this.say(what + "! You lost your sparks.", true);
      return;
    }
    this.lives--;
    this.snd("crash");
    this.hitT = 1.5; this.safe = 2.5;
    this.say(what + "! " + (this.lives > 0 ? plural(this.lives, "life", "lives") + " left." : "No lives left."), true);
  }
  endZone() {
    const bonus = this.sparks * 20 + 500;
    this.score += bonus;
    this.snd("zone_clear");
    this.say(this.zone.name + " cleared! Bonus " + bonus + ". Score " + this.score + ".", true);
    this.zoneN++;
    if (this.zoneN >= COMET_ZONES.length) { this.finish(true); return; }
    this.startZone(false);
    this.started = 3;
  }
  finish(won) {
    this.over = true; this.won = won;
    this.snd(won ? "win" : "gameover");
    if (won) { this.music("victory"); this.talk("skye", "Faster than a comet! Thanks for flying with me!", true); }
    this.say(won ? "You raced through all six zones! You win with " + this.score + " points!" : "Game over. Score " + this.score + ".", true);
  }
};

// ---- 5. Moonberry Maze: a maze chase --------------------------------------------
// Kip the hamster eats every glowberry in a garden maze, while four night
// beetles hunt for him. A sunseed makes the beetles sleepy for a while: then
// Kip can shoo them back to their nest for points.
// # hedge  . glowberry  o sunseed  (space) empty path  - nest gate  N nest  K Kip
var MAZES = [
  { name: "Moonberry Garden", map: [
    "###################",
    "#o.......#.......o#",
    "#.##.###.#.###.##.#",
    "#.................#",
    "#.##.#.#####.#.##.#",
    "#....#.......#....#",
    "####.#.##-##.#.####",
    "#....#.#NNN#.#....#",
    "#.##.#.#####.#.##.#",
    "#........K........#",
    "#.##.###.#.###.##.#",
    "#o.......#.......o#",
    "###################"] },
  { name: "Thornwood Tangle", map: [
    "###################",
    "#o....#.....#....o#",
    "#.##.##.###.##.##.#",
    "#.#.............#.#",
    "#.#.###.###.###.#.#",
    "#.......#-#.......#",
    "###.###.#N#.###.###",
    "#.......###.......#",
    "#.##.#.......#.##.#",
    "#....#.##K##.#....#",
    "#.##.....#.....##.#",
    "#o...#.......#...o#",
    "###################"] },
  { name: "Starlight Hedge", map: [
    "###################",
    "#........#........#",
    "#o##.###.#.###.##o#",
    "#.................#",
    "#.#.##.##-##.##.#.#",
    "#.#....#NNN#....#.#",
    "#.#.##.#####.##.#.#",
    "#.................#",
    "#.##.#.##K##.#.##.#",
    "#o...#...#...#...o#",
    "#.##...#...#...##.#",
    "#........#........#",
    "###################"] },
  // T: a magic gate in the hedge. Step in on one side, come out on the other.
  { name: "Mushroom Ring", map: [
    "###################",
    "#o....#.....#....o#",
    "#.##.##.###.##.##.#",
    "#.................#",
    "##.#.###.-.###.#.##",
    "#..#...#NNN#...#..#",
    "T.....#.###.#.....T",
    "#.##.....#.....##.#",
    "#....###.#.###....#",
    "#.##....K.....##..#",
    "#..#.##.#.#.##.#..#",
    "#o.......#.......o#",
    "###################"] },
  { name: "Lantern Lane", map: [
    "###################",
    "#.....o.....o.....#",
    "#.###.###.###.###.#",
    "#.#.............#.#",
    "#.#.##.##-##.##.#.#",
    "#......#NNN#......#",
    "T.####.#####.####.T",
    "#.................#",
    "#.##.#.##K##.#.##.#",
    "#....#...#...#....#",
    "#.##.###.#.###.##.#",
    "#o.......#.......o#",
    "###################"] },
  { name: "Moonrise Labyrinth", map: [
    "###################",
    "#o...............o#",
    "#.#.###.#.#.###.#.#",
    "#.#.....#.#.....#.#",
    "#.###.#.#-#.#.###.#",
    "#.....#.#N#.#.....#",
    "T.###...###...###.T",
    "#.....#.....#.....#",
    "#.###.#.#K#.#.###.#",
    "#.....#.#.#.#.....#",
    "#.###...#.#...###.#",
    "#o.......#.......o#",
    "###################"] }
];
var BEETLES = [
  { name: "Snip", way: "chases you straight on" },
  { name: "Clatter", way: "tries to get in front of you" },
  { name: "Bumble", way: "comes close, then wanders off to its corner" },
  { name: "Whirr", way: "turns this way and that at random" }
];
var MAZE_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
var MAZE_BACK = { up: "down", down: "up", left: "right", right: "left" };

var MazeGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Moonberry Maze";
    this.lives = 3; this.mazeN = 0; this.loop = 0;
    this.beacon = this.opts.beacon !== false;
    this.loadMaze(true);
  }
  intro() {
    return "Moonberry Maze. You are Kip the hamster. Eat every glowberry in six garden mazes, but keep away from the four night beetles: " +
      BEETLES.map(b => b.name + ", who " + b.way).join("; ") + ". Eat a sunseed and the beetles get sleepy: then you can shoo them home for points. " +
      "Arrow keys choose your way; Kip keeps going until a hedge stops him. Space stops. W tells the open ways. L tells where the berries and beetles are. " +
      "Each beetle chirps from its side. A buzz means a beetle is close!";
  }
  get M() { return MAZES[this.mazeN]; }
  speed() { return this.level * (1 + this.loop * 0.2) * (1 + this.mazeN * 0.08); }
  loadMaze(first) {
    this.grid = this.M.map.map(r => r.split(""));
    this.H = this.grid.length; this.W = this.grid[0].length;
    this.berries = 0; this.nest = []; this.gates = [];
    this.acorn = null; this.acornT = 0; this.acornQuest = false; this.acornShown = false;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const t = this.grid[y][x];
      if (t === "." || t === "o") this.berries++;
      if (t === "N") this.nest.push([x, y]);
      if (t === "-") this.gate = [x, y];
      if (t === "K") { this.home = [x, y]; this.grid[y][x] = " "; }
      if (t === "T") this.gates.push([x, y]);
    }
    this.berriesStart = this.berries;
    this.resetPositions();
    this.snd(first ? "go" : "level");
    this.say(this.M.name + ", maze " + (this.mazeN + 1) + " of " + MAZES.length + ". " + plural(this.berries, "glowberry", "glowberries") + " to eat. Quest: when you have eaten half, a golden acorn appears where you started. Eat it before it fades!" +
      (this.gates.length ? " This garden has magic gates at the left and right edges: walk in one side and come out the other." : ""), true);
    this.music("maze");
    this.talk("kip", ["Yum, glowberries! Here I come!", "Thorns everywhere... but the berries look so tasty!", "Starlight berries! They sparkle!", "Mushrooms! And magic gates! Whee!",
      "So many lanterns. It's like walking through a party!", "The last garden! My cheeks are ready!"][this.mazeN], false);
  }
  resetPositions() {
    this.kip = { x: this.home[0], y: this.home[1], dir: null, want: null, t: 0 };
    this.beetles = BEETLES.map((b, i) => {
      const n = this.nest[i % this.nest.length];
      return { name: b.name, i, x: n[0], y: n[1], dir: "up", mode: "nest", wait: 1 + i * 3.5 / this.speed(), t: 0 };
    });
    this.sleepy = 0; this.shooed = 0; this.chirpT = 0.5; this.nearT = 0; this.beaconT = 2; this.ate = 0; this.started = 1.2; this.caughtT = 0;
  }
  open(x, y, beetle) {
    if (y < 0 || y >= this.H || x < 0 || x >= this.W) return false;
    const t = this.grid[y][x];
    if (t === "#") return false;
    if ((t === "-" || t === "N") && !beetle) return false;
    return true;
  }
  warp(x, y) {
    if (this.gates.length === 2 && this.grid[y] && this.grid[y][x] === "T") {
      const o = this.gates[0][0] === x && this.gates[0][1] === y ? this.gates[1] : this.gates[0];
      return [o[0], o[1]];
    }
    return [x, y];
  }
  ways(x, y, beetle) { return Object.keys(MAZE_DIRS).filter(d => this.open(x + MAZE_DIRS[d][0], y + MAZE_DIRS[d][1], beetle)); }
  pan(x) { return (x - this.kip.x) / 6 * 0.9; }
  absPan(x) { return (x - 9) / 9 * 0.9; }
  // Steps along the paths from (x, y) to every cell.
  dist(x, y, beetle) {
    const d = new Map(), q = [[x, y]];
    d.set(x + "," + y, 0);
    while (q.length) {
      const [cx, cy] = q.shift(), n = d.get(cx + "," + cy);
      for (const k in MAZE_DIRS) {
        let nx = cx + MAZE_DIRS[k][0], ny = cy + MAZE_DIRS[k][1];
        if (!this.open(nx, ny, beetle)) continue;
        [nx, ny] = this.warp(nx, ny);
        if (d.has(nx + "," + ny)) continue;
        d.set(nx + "," + ny, n + 1); q.push([nx, ny]);
      }
    }
    return d;
  }
  nearestBerry() {
    // Breadth-first: the first step toward the nearest berry, and how far it is.
    const seen = new Set([this.kip.x + "," + this.kip.y]), q = [[this.kip.x, this.kip.y, null, 0]];
    while (q.length) {
      const [x, y, first, n] = q.shift();
      const t = this.grid[y][x];
      if (n > 0 && (t === "." || t === "o")) return { x, y, first, n };
      for (const k in MAZE_DIRS) {
        let nx = x + MAZE_DIRS[k][0], ny = y + MAZE_DIRS[k][1];
        if (!this.open(nx, ny)) continue;
        [nx, ny] = this.warp(nx, ny);
        if (seen.has(nx + "," + ny)) continue;
        seen.add(nx + "," + ny); q.push([nx, ny, first || k, n + 1]);
      }
    }
    return null;
  }
  waysText() {
    const w = this.ways(this.kip.x, this.kip.y);
    return "Open: " + w.join(", ") + ".";
  }
  look() {
    const b = this.nearestBerry();
    let t = plural(this.berries, "glowberry", "glowberries") + " left. ";
    if (b) t += "The nearest is " + offsetText(b.x - this.kip.x, b.y - this.kip.y) + ", go " + b.first + " first. ";
    t += this.waysText() + " ";
    t += this.beetles.map(e => e.name + (e.mode === "nest" || e.mode === "home" ? " is in the nest" : (e.mode === "sleepy" ? ", sleepy, " : " ") + offsetText(e.x - this.kip.x, e.y - this.kip.y))).join(". ") + ".";
    return t;
  }
  quests() {
    return this.M.name + ", garden " + (this.mazeN + 1) + " of " + MAZES.length + ". Main quest: eat every glowberry, " + this.berries + " left. Acorn quest: " +
      (this.acornQuest ? "done!" : this.acorn ? "the golden acorn is " + offsetText(this.acorn[0] - this.kip.x, this.acorn[1] - this.kip.y) + ", hurry!" : this.acornShown ? "the acorn faded this time." : "eat half the berries to make the golden acorn appear.");
  }
  status() { return plural(this.lives, "life", "lives") + ". Score " + this.score + ". " + this.M.name + ", " + plural(this.berries, "glowberry", "glowberries") + " left." + (this.sleepy > 0 ? " The beetles are sleepy." : ""); }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "around") { this.say(this.waysText(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (a === "act" || a === "wait") { this.kip.dir = null; this.kip.want = null; this.snd("maze_stop", 0, 0.5); return; }
    if (!MAZE_DIRS[a]) return;
    this.kip.want = a;
    if (!this.kip.dir) {
      if (this.open(this.kip.x + MAZE_DIRS[a][0], this.kip.y + MAZE_DIRS[a][1])) { this.kip.dir = a; this.kip.t = 1; }
      else this.snd("bump", a === "left" ? -0.7 : a === "right" ? 0.7 : 0, 0.6);
    }
  }
  tick(dt) {
    if (this.over) return;
    this.ambient(dt, ["amb_cricket", "amb_cricket2", "amb_breeze"], 7);
    if (this.acorn) {
      this.acornT -= dt;
      if (this.acornT <= 0) { this.acorn = null; this.snd("maze_acorn_gone"); this.say("The golden acorn faded away.", false); }
      else if (Math.floor(this.acornT + dt) !== Math.floor(this.acornT) && Math.floor(this.acornT) % 3 === 0) this.snd("maze_acorn_here", this.pan(this.acorn[0]), 0.4);
    }
    if (this.started > 0) { this.started -= dt; return; }
    if (this.caughtT > 0) { this.caughtT -= dt; if (this.caughtT <= 0) this.afterCaught(); return; }
    const sp = this.speed();
    if (this.sleepy > 0) {
      const was = this.sleepy;
      this.sleepy -= dt;
      if (was > 2 && this.sleepy <= 2) this.snd("maze_waking");
      if (this.sleepy <= 0) { for (const e of this.beetles) if (e.mode === "sleepy") e.mode = "chase"; this.music("maze"); }
    }
    // Kip
    const k = this.kip;
    if (k.dir) {
      k.t += dt * 5.5 * Math.min(1.25, Math.max(0.85, sp));
      if (k.t >= 1) { k.t = 0; this.moveKip(); if (this.over) return; }
    }
    // Beetles
    for (const e of this.beetles) {
      if (e.mode === "nest") { e.wait -= dt; if (e.wait <= 0) { e.mode = "chase"; this.snd("maze_release", this.pan(e.x), 0.5); } else continue; }
      const rate = e.mode === "home" ? 9 : e.mode === "sleepy" ? 2.6 : 4.4;
      e.t += dt * rate * sp;
      if (e.t >= 1) { e.t = 0; this.moveBeetle(e); }
    }
    this.checkMeet();
    this.cues(dt);
  }
  moveKip() {
    const k = this.kip;
    if (k.want && k.want !== k.dir && this.open(k.x + MAZE_DIRS[k.want][0], k.y + MAZE_DIRS[k.want][1])) { k.dir = k.want; this.snd("maze_turn", 0, 0.35); }
    const [dx, dy] = MAZE_DIRS[k.dir];
    if (!this.open(k.x + dx, k.y + dy)) {
      this.snd("bump", 0, 0.5); k.dir = null; this.openCue(); return;
    }
    k.x += dx; k.y += dy;
    if (this.grid[k.y][k.x] === "T") { [k.x, k.y] = this.warp(k.x, k.y); this.snd("maze_gate", this.absPan(k.x)); }
    if (this.acorn && k.x === this.acorn[0] && k.y === this.acorn[1]) {
      this.acorn = null; this.acornQuest = true; this.score += 1000; this.snd("maze_acorn");
      this.talk("kip", "A golden acorn! Crunchy! Quest done!", true);
    }
    const t = this.grid[k.y][k.x];
    if (t === ".") { this.grid[k.y][k.x] = " "; this.berries--; this.score += 10; this.ate = 1.5; this.snd(this.berries % 2 ? "maze_berry" : "maze_berry2", this.absPan(k.x), 0.55); }
    else if (t === "o") {
      this.grid[k.y][k.x] = " "; this.berries--; this.score += 50; this.ate = 1.5;
      this.sleepy = Math.max(3, 7.5 / Math.max(0.8, this.speed())); this.shooed = 0;
      for (const e of this.beetles) if (e.mode === "chase") { e.mode = "sleepy"; e.dir = MAZE_BACK[e.dir] || e.dir; }
      this.snd("maze_sunseed");
      this.music("maze_sleepy");
      this.talk("kip", "Sunseed power! Shoo, beetles, shoo!", true);
    } else this.snd("maze_step", this.absPan(k.x), 0.2);
    if (this.berries <= 0) { this.clearMaze(); return; }
    if (!this.acornShown && this.berries <= this.berriesStart / 2) {
      this.acornShown = true; this.acorn = this.home.slice(); this.acornT = 12;
      this.snd("maze_acorn_here", this.absPan(this.acorn[0]));
      this.say("A golden acorn appeared where you started, " + offsetText(this.acorn[0] - k.x, this.acorn[1] - k.y) + ". Hurry!", true);
    }
    // At a crossing, tell which ways are open.
    if (this.ways(k.x, k.y).length > 2) this.openCue();
  }
  openCue() {
    const back = this.kip.dir ? MAZE_BACK[this.kip.dir] : null;
    for (const d of this.ways(this.kip.x, this.kip.y)) if (d !== back) this.snd("maze_open_" + d, d === "left" ? -0.8 : d === "right" ? 0.8 : 0, 0.35);
  }
  target(e) {
    const k = this.kip;
    if (e.mode === "home") return this.gate;
    if (e.i === 1 && k.dir) return [k.x + MAZE_DIRS[k.dir][0] * 3, k.y + MAZE_DIRS[k.dir][1] * 3];
    if (e.i === 2 && Math.abs(e.x - k.x) + Math.abs(e.y - k.y) < 5) return [1, this.H - 2];
    return [k.x, k.y];
  }
  moveBeetle(e) {
    if (e.mode === "home" && e.x === this.gate[0] && e.y === this.gate[1]) {
      const n = this.nest[e.i % this.nest.length]; e.x = n[0]; e.y = n[1]; e.mode = "nest"; e.wait = 2.5; return;
    }
    let ways = this.ways(e.x, e.y, true).filter(d => d !== MAZE_BACK[e.dir]);
    // Only beetles going home walk back into the nest.
    if (e.mode !== "home") ways = ways.filter(d => { const t = this.grid[e.y + MAZE_DIRS[d][1]][e.x + MAZE_DIRS[d][0]]; return t !== "N" && t !== "-"; }) ;
    if (!ways.length) ways = this.ways(e.x, e.y, true);
    if (!ways.length) return;
    let pick;
    if (e.mode === "sleepy") {
      pick = ways.sort((a, b) => this.far(e, b) - this.far(e, a))[0];
      if (this.rng() < 0.3) pick = this.rng.pick(ways);
    } else if (e.i === 3 && e.mode === "chase" && this.rng() < 0.5) pick = this.rng.pick(ways);
    else {
      const [tx, ty] = this.target(e);
      pick = ways.sort((a, b) => this.toward(e, a, tx, ty) - this.toward(e, b, tx, ty))[0];
    }
    e.dir = pick; e.x += MAZE_DIRS[pick][0]; e.y += MAZE_DIRS[pick][1];
    [e.x, e.y] = this.warp(e.x, e.y);
  }
  toward(e, d, tx, ty) { const x = e.x + MAZE_DIRS[d][0], y = e.y + MAZE_DIRS[d][1]; return (x - tx) * (x - tx) + (y - ty) * (y - ty); }
  far(e, d) { const x = e.x + MAZE_DIRS[d][0], y = e.y + MAZE_DIRS[d][1]; return (x - this.kip.x) * (x - this.kip.x) + (y - this.kip.y) * (y - this.kip.y); }
  checkMeet() {
    for (const e of this.beetles) {
      if (e.mode === "nest" || e.mode === "home") continue;
      if (e.x !== this.kip.x || e.y !== this.kip.y) continue;
      if (e.mode === "sleepy") {
        const pts = 200 * Math.pow(2, this.shooed++);
        this.score += pts; e.mode = "home";
        this.snd("maze_shoo", this.pan(e.x));
        this.say(e.name + " shooed home! " + pts + " points.", false);
      } else { this.caught(e); return; }
    }
  }
  caught(e) {
    this.lives--;
    this.snd("maze_caught");
    this.music("maze");
    this.talk("kip", "Eek! Let me go!", false);
    this.say(e.name + " caught you! " + (this.lives > 0 ? plural(this.lives, "life", "lives") + " left." : "No lives left."), true);
    this.caughtT = 2;
  }
  afterCaught() {
    if (this.lives <= 0) { this.over = true; this.snd("gameover"); this.say("Game over. Score " + this.score + ".", true); return; }
    this.resetPositions();
    this.snd("respawn");
  }
  cues(dt) {
    this.ate -= dt;
    this.chirpT -= dt; this.nearT -= dt;
    if (this.chirpT <= 0) {
      this.chirpT = 0.9;
      const d = this.dist(this.kip.x, this.kip.y, true);
      for (const e of this.beetles) {
        if (e.mode === "nest" || e.mode === "home") continue;
        const n = d.get(e.x + "," + e.y);
        if (n === undefined || n > 9) continue;
        if (e.mode !== "sleepy" && n <= 3 && this.nearT <= 0) { this.nearT = 0.8; this.snd("maze_near", this.pan(e.x), 1); }
        this.snd(e.mode === "sleepy" ? "maze_snore" : "maze_chirp_" + e.i, this.pan(e.x), Math.max(0.2, 1 - n * 0.09));
      }
    }
    if (this.beacon) {
      this.beaconT -= dt;
      if (this.beaconT <= 0) {
        this.beaconT = 2.5;
        if (this.ate <= 0) {
          const b = this.nearestBerry();
          if (b) this.snd("maze_beacon_" + b.first, b.first === "left" ? -0.8 : b.first === "right" ? 0.8 : 0, 0.5);
        }
      }
    }
  }
  clearMaze() {
    this.score += 500;
    this.snd("zone_clear");
    this.say(this.M.name + " cleared! 500 bonus points. Score " + this.score + ".", true);
    this.mazeN++;
    if (this.mazeN >= MAZES.length) {
      this.mazeN = 0; this.loop++;
      if (!this.opts.endless) { this.over = true; this.won = true; this.snd("win"); this.music("victory"); this.talk("kip", "My cheeks are full! Best feast ever!", true); this.say("Kip ate every glowberry in all six gardens! You win with " + this.score + " points!", true); return; }
    }
    this.loadMaze(false);
    this.started = 3;
  }
};

// ---- 6. Stack Fall: a falling-blocks game -----------------------------------------
// Shapes of four squares fall into a well 10 wide and 20 deep. Fill a whole
// row to clear it. Bea the beaver builder cheers you on.
var STACK_W = 10, STACK_H = 20;
var STACK_SHAPES = {
  bar: { name: "long bar", cells: [[0, 1], [1, 1], [2, 1], [3, 1]], size: 4 },
  square: { name: "square", cells: [[0, 0], [1, 0], [0, 1], [1, 1]], size: 2 },
  tee: { name: "tee", cells: [[1, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  hookL: { name: "left hook", cells: [[0, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  hookR: { name: "right hook", cells: [[2, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  stepL: { name: "left step", cells: [[0, 0], [1, 0], [1, 1], [2, 1]], size: 3 },
  stepR: { name: "right step", cells: [[1, 0], [2, 0], [0, 1], [1, 1]], size: 3 }
};
var STACK_TURN = ["pointing up", "pointing right", "pointing down", "pointing left"];

var StackGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Stack Fall";
    this.grid = []; for (let y = 0; y < STACK_H; y++) this.grid.push(new Array(STACK_W).fill(""));
    this.lines = 0; this.lvl = 1; this.bag = []; this.fitHelp = this.opts.fitHelp !== false;
    this.fours = 0; this.doubles = 0; this.questFour = false; this.questDoubles = false;
    this.next = this.draw();
    this.fallT = 0; this.lockT = 0; this.moves = 0; this.started = 1;
    this.spawn(true);
    this.music("stack");
  }
  intro() {
    return "Stack Fall. Shapes of four squares fall into the well. Fill a whole row from left to right to clear it. Clear 100 rows to win. " +
      "Left and Right move the shape. Up turns it. Down moves it down one step. Space drops it all the way. " +
      "The click when you move is lower on the left and higher on the right. A soft chime means the shape fits snugly here; a bright chime means dropping here clears a row. " +
      "L describes the shape and where it will land. W tells the height of every column.";
  }
  draw() {
    if (!this.bag.length) { this.bag = Object.keys(STACK_SHAPES); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    return this.bag.pop();
  }
  cells(p) {
    p = p || this.piece;
    const sh = STACK_SHAPES[p.kind], n = sh.size;
    return sh.cells.map(([x, y]) => {
      let cx = x, cy = y;
      for (let r = 0; r < p.turn; r++) { const t = cx; cx = n - 1 - cy; cy = t; }
      return [p.x + cx, p.y + cy];
    });
  }
  fits(p) { return this.cells(p).every(([x, y]) => x >= 0 && x < STACK_W && y < STACK_H && (y < 0 || !this.grid[y][x])); }
  spawn(first) {
    const kind = this.next; this.next = this.draw();
    this.piece = { kind, turn: 0, x: kind === "square" ? 4 : 3, y: kind === "bar" ? -1 : 0 };
    this.lockT = 0; this.moves = 0;
    if (!this.fits(this.piece)) { this.finish(false); return; }
    this.snd("stack_new", this.pan(), 0.6);
    this.say(STACK_SHAPES[kind].name + (first ? "" : ". Next: " + STACK_SHAPES[this.next].name), false);
    this.hint();
  }
  pan() { const xs = this.cells().map(c => c[0]); return ((Math.min(...xs) + Math.max(...xs)) / 2 - 4.5) / 4.5 * 0.9; }
  speed() { return Math.max(0.07, 0.85 * Math.pow(0.85, this.lvl - 1)) / this.level; }
  dropDistance() { let d = 0; const p = Object.assign({}, this.piece); while (true) { p.y++; if (!this.fits(p)) return d; d++; } }
  colText() { const xs = this.cells().map(c => c[0]); const a = Math.min(...xs) + 1, b = Math.max(...xs) + 1; return a === b ? "column " + a : "columns " + a + " to " + b; }
  heights() {
    const h = [];
    for (let x = 0; x < STACK_W; x++) { let y = 0; while (y < STACK_H && !this.grid[y][x]) y++; h.push(STACK_H - y); }
    return h;
  }
  holes(grid) { let n = 0; for (let x = 0; x < STACK_W; x++) { let roof = false; for (let y = 0; y < STACK_H; y++) { if (grid[y][x]) roof = true; else if (roof) n++; } } return n; }
  // The fit helper: would a drop here leave no new gaps, or clear a row?
  hint() {
    if (!this.fitHelp || !this.piece) return;
    const d = this.dropDistance(), p = Object.assign({}, this.piece, { y: this.piece.y + d });
    const g = this.grid.map(r => r.slice());
    for (const [x, y] of this.cells(p)) if (y >= 0) g[y][x] = "x";
    if (g.some(r => r.every(c => c))) this.snd("stack_clear_hint", this.pan(), 0.55);
    else if (this.holes(g) <= this.holes(this.grid)) this.snd("stack_fit", this.pan(), 0.4);
  }
  look() {
    const p = this.piece;
    return "A " + STACK_SHAPES[p.kind].name + ", " + STACK_TURN[p.turn] + ", over " + this.colText() + ". It can drop " + plural(this.dropDistance(), "row") + ". Next: " + STACK_SHAPES[this.next].name + ". " + this.surface();
  }
  surface() {
    const h = this.heights();
    return "Column heights from left to right: " + h.join(", ") + ". " + plural(this.holes(this.grid), "gap") + " under the stack.";
  }
  status() { return "Score " + this.score + ". Level " + this.lvl + ". " + plural(this.lines, "row") + " cleared of 100."; }
  quests() {
    return "Main quest: clear 100 rows. " + (100 - this.lines) + " to go; level " + (this.lvl + 1) + " in " + (10 - this.lines % 10) + " rows. " +
      "Quest: clear 4 rows with one shape. " + (this.questFour ? "Done!" : "Not yet.") + " Quest: clear 2 or more rows at once, 5 times. " + (this.questDoubles ? "Done!" : this.doubles + " of 5.");
  }
  press(a) {
    if (this.over || !this.piece) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "around") { this.say(this.surface(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    if (a === "left" || a === "right") {
      const p = Object.assign({}, this.piece, { x: this.piece.x + (a === "left" ? -1 : 1) });
      if (this.fits(p)) { this.piece = p; this.afterMove(); this.snd("stack_col_" + Math.max(0, Math.min(9, Math.round((this.pan() / 0.9) * 4.5 + 4.5))), this.pan(), 0.6); this.hint(); }
      else this.snd("bump", a === "left" ? -0.9 : 0.9, 0.6);
    } else if (a === "up" || a === "alt") {
      const turn = (this.piece.turn + (a === "alt" ? 3 : 1)) % 4;
      for (const dx of [0, -1, 1, -2, 2]) {
        const p = Object.assign({}, this.piece, { turn, x: this.piece.x + dx });
        if (this.fits(p)) { this.piece = p; this.afterMove(); this.snd("stack_turn", this.pan(), 0.6); this.hint(); return; }
      }
      this.snd("bump", 0, 0.5);
    } else if (a === "down") {
      const p = Object.assign({}, this.piece, { y: this.piece.y + 1 });
      if (this.fits(p)) { this.piece = p; this.score += 1; this.fallT = 0; this.snd("stack_down", this.pan(), 0.35); }
      else this.lock();
    } else if (a === "act" || a === "enter") {
      const d = this.dropDistance();
      this.piece.y += d; this.score += d * 2;
      this.snd("stack_drop", this.pan(), 0.8);
      this.lock();
    }
  }
  afterMove() { if (this.lockT > 0 && this.moves < 12) { this.lockT = 0; this.moves++; } }
  tick(dt) {
    if (this.over || !this.piece) return;
    if (this.started > 0) { this.started -= dt; return; }
    const p = Object.assign({}, this.piece, { y: this.piece.y + 1 });
    if (this.fits(p)) {
      this.lockT = 0;
      this.fallT += dt;
      if (this.fallT >= this.speed()) { this.fallT = 0; this.piece = p; }
    } else {
      this.lockT += dt;
      if (this.lockT >= 0.6) this.lock();
    }
  }
  lock() {
    for (const [x, y] of this.cells()) {
      if (y < 0) { this.finish(false); return; }
      this.grid[y][x] = this.piece.kind;
    }
    this.snd("stack_lock", this.pan(), 0.7);
    const full = [];
    for (let y = 0; y < STACK_H; y++) if (this.grid[y].every(c => c)) full.push(y);
    if (full.length) {
      for (const y of full) { this.grid.splice(y, 1); this.grid.unshift(new Array(STACK_W).fill("")); }
      const n = full.length;
      this.lines += n;
      this.score += [0, 100, 300, 500, 800][n] * this.lvl;
      this.snd("stack_clear_" + n);
      this.say(["", "One row!", "Two rows!", "Three rows!", "Four rows! A big stack!"][n], false);
      if (n >= 2) { this.doubles++; if (this.doubles >= 5 && !this.questDoubles) { this.questDoubles = true; this.score += 1000; this.talk("bea", "Five double clears! That's quest work! A thousand points!", false); } }
      if (n === 4 && !this.questFour) { this.questFour = true; this.score += 2000; this.talk("bea", "Four rows at once! Now that's a dam-fine stack! Two thousand points!", false); }
      const lvl = Math.min(10, 1 + Math.floor(this.lines / 10));
      if (lvl > this.lvl) {
        this.lvl = lvl; this.snd("level");
        this.talk("bea", ["", "", "Level two! Keep building!", "Level three! Nice and tidy!", "Level four! They're getting quicker!", "Level five! Halfway there!",
          "Level six! Steady paws!", "Level seven! Fast, fast!", "Level eight! You're a real builder!", "Level nine! Almost done!", "Level ten! Last stretch!"][lvl], false);
      }
      if (this.lines >= 100) { this.finish(true); return; }
    }
    this.piece = null;
    this.spawn(false);
  }
  finish(won) {
    this.over = true; this.won = won; this.piece = this.piece || null;
    this.snd(won ? "win" : "gameover");
    if (won) { this.music("victory"); this.talk("bea", "One hundred rows! You built the finest stack in the forest!", true); }
    this.say((won ? "You win! " : "The stack reached the top. Game over. ") + "Score " + this.score + ". " + plural(this.lines, "row") + " cleared.", true);
  }
};

// ---- 7. Moon Tiles: mahjong tile matching ------------------------------------------
// Traditional mahjong tiles are piled in layers. Take away two matching tiles
// that are free: nothing on top, and open on the left or the right.
// Any flower matches any flower, and any season matches any season.
var TILE_KINDS = (function () {
  const out = [];
  for (const suit of ["dots", "bamboo", "characters"]) for (let n = 1; n <= 9; n++) out.push({ id: suit + n, name: n + " of " + suit, suit, n, short: n + " " + suit[0].toUpperCase() + suit.slice(1, 3) });
  for (const w of ["east", "south", "west", "north"]) out.push({ id: "wind_" + w, name: w + " wind", suit: "winds", short: w[0].toUpperCase() + " wind" });
  for (const d of ["red", "green", "white"]) out.push({ id: "dragon_" + d, name: d + " dragon", suit: "dragons", short: d[0].toUpperCase() + d.slice(1) + " drg" });
  for (const f of ["plum", "orchid", "chrysanthemum", "bamboo flower"]) out.push({ id: "flower_" + f, name: f + " flower", suit: "flowers", group: "flower", short: f.slice(0, 5) });
  for (const f of ["spring", "summer", "autumn", "winter"]) out.push({ id: "season_" + f, name: f + " season", suit: "seasons", group: "season", short: f.slice(0, 6) });
  return out;
})();
// Layouts: rectangles of tiles on each layer (columns, rows), centred on each other.
var TILE_LAYOUTS = [
  { name: "Lotus Pond", layers: [[6, 5], [3, 2]] },
  { name: "Lantern Tower", layers: [[8, 6], [6, 3], [3, 2]] },
  { name: "Moon Palace", layers: [[10, 6], [8, 4], [6, 2], [2, 2]] }
];

var TilesGame = class extends GameBase {
  constructor(opts) {
    super(opts);
    this.title = "Moon Tiles";
    this.layoutN = 0; this.hints = 0; this.shuffles = 0;
    this.deal(true);
  }
  intro() {
    return "Moon Tiles. Mahjong tiles are piled in layers in three gardens. Take away matching pairs of free tiles: a tile is free when nothing is on top of it and its left or right side is open. " +
      "Any flower matches any flower, and any season matches any season. Left and Right go through the free tiles. Up and Down go to the free tiles above and below. " +
      "Space chooses a tile; choose a matching tile to take both away. M finds a match for you. U takes back your last pair. L tells you more about the tile you are on.";
  }
  get layout() { return TILE_LAYOUTS[this.layoutN]; }
  deal(first) {
    // Places for tiles: x and y count half tiles, so upper layers can sit between tiles below.
    const pos = [];
    const [w0, h0] = this.layout.layers[0];
    this.layout.layers.forEach(([w, h], z) => {
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) pos.push({ z, x: (w0 - w) + c * 2, y: (h0 - h) + r * 2 });
    });
    // Fill pairs by taking tiles away from the full pile: then every deal can be cleared.
    const kinds = this.pairKinds(pos.length / 2);
    for (let tries = 0; tries < 200; tries++) {
      let left = pos.slice(), ok = true, k = 0;
      while (left.length) {
        const free = left.filter(t => this.isFree(t, left));
        if (free.length < 2) { ok = false; break; }
        const a = free.splice(Math.floor(this.rng() * free.length), 1)[0], b = free[Math.floor(this.rng() * free.length)];
        a.kind = kinds[k][0]; b.kind = kinds[k][1]; k++;
        left = left.filter(t => t !== a && t !== b);
      }
      if (ok) break;
    }
    this.tiles = pos;
    this.history = []; this.sel = null; this.cur = 0; this.layoutHints = 0;
    this.timeT = 0;
    this.snd(first ? "go" : "level");
    this.music("tiles");
    this.say(this.layout.name + ", garden " + (this.layoutN + 1) + " of " + TILE_LAYOUTS.length + ". " + plural(this.tiles.length, "tile") + " in " + plural(this.layout.layers.length, "layer") +
      ". Quest: clear this garden without using a match hint, for 1000 bonus points.", true);
    this.talk("lotus", ["Welcome to the Lotus Pond. Slowly, gently, find the pairs.", "The Lantern Tower is taller. Look high and low.", "The Moon Palace! The grandest pile of all. Take your time."][this.layoutN], false);
    this.sayTile();
  }
  pairKinds(n) {
    const pairs = [];
    for (const k of TILE_KINDS) {
      if (k.group) continue;
      pairs.push([k.id, k.id], [k.id, k.id]);
    }
    const fl = TILE_KINDS.filter(k => k.group === "flower").map(k => k.id), se = TILE_KINDS.filter(k => k.group === "season").map(k => k.id);
    pairs.push([fl[0], fl[1]], [fl[2], fl[3]], [se[0], se[1]], [se[2], se[3]]);
    for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
    return pairs.slice(0, n);
  }
  kind(t) { return TILE_KINDS.find(k => k.id === t.kind); }
  match(a, b) { const ka = this.kind(a), kb = this.kind(b); return a !== b && (a.kind === b.kind || (ka.group && ka.group === kb.group)); }
  isFree(t, list) {
    list = list || this.tiles;
    const on = (o, dz, dx) => o !== t && o.z === t.z + dz && Math.abs(o.y - t.y) < 2 && (dx === null ? Math.abs(o.x - t.x) < 2 : o.x - t.x === dx);
    if (list.some(o => on(o, 1, null))) return false;
    const leftBlocked = list.some(o => on(o, 0, -2)), rightBlocked = list.some(o => on(o, 0, 2));
    return !leftBlocked || !rightBlocked;
  }
  free() {
    return this.tiles.filter(t => this.isFree(t)).sort((a, b) => a.y - b.y || a.x - b.x || b.z - a.z);
  }
  pairs() {
    const f = this.free(), out = [];
    for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (this.match(f[i], f[j])) out.push([f[i], f[j]]);
    return out;
  }
  current() { const f = this.free(); if (!f.length) return null; this.cur = Math.max(0, Math.min(this.cur, f.length - 1)); return f[this.cur]; }
  where(t) { return "row " + (Math.floor(t.y / 2) + 1) + ", column " + (Math.floor(t.x / 2) + 1) + ", layer " + (t.z + 1); }
  pan(t) { const [w0] = this.layout.layers[0]; return ((t.x + 1) / (w0 * 2) - 0.5) * 1.6; }
  sayTile(more) {
    const t = this.current();
    if (!t) return;
    const k = this.kind(t);
    this.snd("tile_" + (k.suit === "dots" || k.suit === "bamboo" || k.suit === "characters" ? k.suit : "honor"), this.pan(t), 0.5);
    this.say(k.name + (this.sel === t ? ", chosen" : "") + (more ? ". " + this.where(t) + ". " + this.matchesText(t) : ""), true);
  }
  matchesText(t) {
    const m = this.free().filter(o => this.match(t, o));
    return m.length ? plural(m.length, "free tile matches", "free tiles match") + " it." : "No free tile matches it yet.";
  }
  look() {
    const f = this.free(), t = this.current();
    return (t ? this.kind(t).name + ", " + this.where(t) + ". " + this.matchesText(t) + " " : "") + plural(this.tiles.length, "tile") + " left, " + plural(f.length, "free tile") + ", " + plural(this.pairs().length, "pair") + " you can take now.";
  }
  status() { return "Score " + this.score + ". " + this.layout.name + ". " + plural(this.tiles.length, "tile") + " left."; }
  quests() { return "Main quest: clear all three gardens. This is garden " + (this.layoutN + 1) + ". Quest: clear this garden without a match hint. " + (this.layoutHints ? "Missed: you used a hint here." : "So far so good!"); }
  press(a) {
    if (this.over) return;
    if (a === "look") { this.say(this.look(), true); return; }
    if (a === "status") { this.say(this.status(), true); return; }
    if (a === "quests") { this.say(this.quests(), true); return; }
    const f = this.free();
    if (a === "left" || a === "right") { this.cur = (this.cur + (a === "left" ? -1 : 1) + f.length) % f.length; this.sayTile(); return; }
    if (a === "up" || a === "down") {
      const t = this.current(); if (!t) return;
      const dir = a === "up" ? -1 : 1;
      const cand = f.filter(o => Math.sign(o.y - t.y) === dir).sort((p, q) => Math.abs(p.y - t.y) - Math.abs(q.y - t.y) || Math.abs(p.x - t.x) - Math.abs(q.x - t.x));
      if (!cand.length) { this.snd("bump", 0, 0.5); return; }
      this.cur = f.indexOf(cand[0]); this.sayTile(); return;
    }
    if (a === "around") { const t = this.current(); if (t) this.say(this.matchesText(t), true); return; }
    if (a === "alt" || a === "hint") { this.hint(); return; }
    if (a === "undo") { this.undo(); return; }
    if (a === "act" || a === "enter") this.choose();
  }
  choose() {
    const t = this.current(); if (!t) return;
    if (!this.sel) { this.sel = t; this.snd("tile_select", this.pan(t), 0.7); this.say(this.kind(t).name + " chosen. Now choose its match.", true); return; }
    if (this.sel === t) { this.sel = null; this.snd("tile_unselect", this.pan(t), 0.6); this.say("Not chosen.", true); return; }
    if (!this.match(this.sel, t)) { this.snd("buzz", this.pan(t), 0.5); this.say("Not a match. " + this.kind(t).name + " is chosen now.", true); this.sel = t; return; }
    const a = this.sel;
    this.tiles = this.tiles.filter(o => o !== a && o !== t);
    this.history.push([a, t]); this.sel = null;
    this.score += 20;
    this.snd("tile_match", this.pan(t));
    if (!this.tiles.length) { this.cleared(); return; }
    const p = this.pairs().length;
    this.say("A pair! " + plural(this.tiles.length, "tile") + " left. " + (p ? "" : "No more pairs are free."), true);
    if (!p) this.reshuffle();
    else this.sayTileLater = true;
  }
  hint() {
    const ps = this.pairs();
    if (!ps.length) { this.reshuffle(); return; }
    const [a, b] = ps[0];
    this.hints++; this.layoutHints++; this.score = Math.max(0, this.score - 10);
    const f = this.free(); this.cur = f.indexOf(a);
    this.snd("tile_hint", this.pan(a));
    this.say("Match: " + this.kind(a).name + " at " + this.where(a) + ", and " + this.kind(b).name + " at " + this.where(b) + ". You are on the first one now.", true);
  }
  undo() {
    const last = this.history.pop();
    if (!last) { this.snd("bump"); this.say("Nothing to take back.", true); return; }
    this.tiles.push(...last); this.score = Math.max(0, this.score - 20); this.sel = null;
    this.snd("tile_undo"); this.say("Took back " + this.kind(last[0]).name + " and " + this.kind(last[1]).name + ".", true);
  }
  reshuffle() {
    if (this.shuffles >= 3 + (this.level < 1 ? 2 : 0)) { this.over = true; this.snd("gameover"); this.say("No more pairs, and no shuffles left. Game over. Score " + this.score + ".", true); return; }
    this.shuffles++;
    // Shuffle the kinds left so that the pile can still be cleared.
    const kinds = this.tiles.map(t => t.kind);
    const byGroup = {};
    for (const k of kinds) { const g = this.kind({ kind: k }).group || k; (byGroup[g] = byGroup[g] || []).push(k); }
    const pairs = [];
    for (const g in byGroup) { const l = byGroup[g]; for (let i = 0; i + 1 < l.length; i += 2) pairs.push([l[i], l[i + 1]]); }
    for (let tries = 0; tries < 200; tries++) {
      for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
      let left = this.tiles.slice(), ok = true, k = 0;
      while (left.length) {
        const free = left.filter(t => this.isFree(t, left));
        if (free.length < 2) { ok = false; break; }
        const a = free.splice(Math.floor(this.rng() * free.length), 1)[0], b = free[Math.floor(this.rng() * free.length)];
        a.kind = pairs[k][0]; b.kind = pairs[k][1]; k++;
        left = left.filter(t => t !== a && t !== b);
      }
      if (ok) break;
    }
    this.history = [];
    this.snd("tile_shuffle");
    this.talk("lotus", "Let me stir the tiles for you. Shuffle " + this.shuffles + ".", true);
  }
  tick(dt) {
    if (this.over) return;
    this.timeT += dt;
    this.ambient(dt, ["amb_breeze", "amb_bird2", "amb_drip"], 10);
    if (this.sayTileLater) { this.sayTileLater = false; this.sayTile(); }
  }
  cleared() {
    let bonus = Math.max(0, 600 - Math.floor(this.timeT)) * 2;
    if (!this.layoutHints) bonus += 1000;
    this.score += bonus;
    this.snd("zone_clear");
    this.say(this.layout.name + " cleared! Bonus " + bonus + (this.layoutHints ? "." : ", with the no-hint quest!") + " Score " + this.score + ".", true);
    this.layoutN++;
    if (this.layoutN >= TILE_LAYOUTS.length) {
      this.over = true; this.won = true; this.music("victory");
      this.talk("lotus", "Every garden is clear. You have a calm and clever mind!", true);
      return;
    }
    this.deal(false);
  }
};

var GAMES = [
  { id: "keep", name: "Lantern Keep", kind: "Adventure", make: o => new KeepGame(o),
    desc: "Explore a valley and three dungeons, find keys and bombs, and beat the bosses to win back three crystals.",
    keys: "Arrow keys: walk one step. Space: swing your staff. B: throw a bomb. W: what is next to you. L: look around. S: hearts and items. Q: quests." },
  { id: "party", name: "Starfall Party", kind: "Party board game", make: o => new PartyGame(o),
    desc: "Up to four players roll dice, gather coins, buy stars, and play a sound game after every round.",
    keys: "Space: roll the dice. Y or N: answer yes or no. In sound games, use Space, the arrow keys and number keys. L: about the board. S: scores. Q: bonus star quests." },
  { id: "peak", name: "Boulder Peak", kind: "Climbing game", make: o => new PeakGame(o),
    desc: "Climb ladders up the mountain and jump over the boulders Rumbold the stone giant rolls down.",
    keys: "Left and Right: walk. Up and Down: climb a ladder. Space: jump. L: where am I. S: lives and score. Q: quests." },
  { id: "comet", name: "Comet Run", kind: "Speed game", make: o => new CometGame(o),
    desc: "Race down a three-lane sky track: jump spikes, duck bars, dodge walls, and gather sparks.",
    keys: "Left and Right: change lanes. Up or Space: jump. Down: duck. L: what is coming. S: lives and score. Q: zone quest." },
  { id: "maze", name: "Moonberry Maze", kind: "Maze chase", make: o => new MazeGame(o),
    desc: "Kip the hamster eats glowberries in garden mazes while four night beetles hunt him. Sunseeds make the beetles sleepy.",
    keys: "Arrow keys: choose your way. Space: stop. W: the open ways. L: berries and beetles. S: lives and score. Q: quests." },
  { id: "stack", name: "Stack Fall", kind: "Falling blocks", make: o => new StackGame(o),
    desc: "Shapes of four squares fall into a well. Fill whole rows to clear them. Bea the beaver builder cheers you on.",
    keys: "Left and Right: move. Up: turn. Down: one step down. Space: drop. W: column heights. L: the shape and where it lands. S: score. Q: quests." },
  { id: "tiles", name: "Moon Tiles", kind: "Mahjong tile matching", make: o => new TilesGame(o),
    desc: "Take away matching pairs of free mahjong tiles from piles in three gardens. Lotus the crane keeps you company.",
    keys: "Left and Right: the free tiles. Up and Down: free tiles above and below. Space: choose. M: find a match. U: take back. W: what matches. L: more about this tile. Q: quests." }
];

// ---- Saving and continuing a game -----------------------------------------------------
// A game is saved as plain data. Party games can only be saved between turns.
var canSave = function (g) {
  if (!g || g.over) return false;
  if (g instanceof PartyGame) return !g.prompt && !g.mini && (g.phase === "start" || g.phase === "roll");
  return true;
};
var saveGame = function (g) {
  return JSON.stringify(g, (k, v) => (k === "events" || k === "rng" || typeof v === "function") ? undefined : v);
};
var loadGame = function (info, opts, text) {
  const g = info.make(Object.assign({}, opts, { seed: 1 }));
  g.take();
  const data = JSON.parse(text);
  // Tiles and pieces refer to each other: rebuild those links.
  Object.assign(g, data, { opts: Object.assign({}, data.opts || {}, opts) });
  if (g instanceof TilesGame) { g.sel = null; g.history = []; }
  if (g instanceof PartyGame) { g.phase = "start"; g.wait = 1; }
  g.rng = makeRng(Date.now() % 100000 + 7);
  g.events = [];
  g.say("Welcome back! " + g.status(), true);
  return g;
};

// Node.js tests load this file with require().
if (typeof module !== "undefined" && module.exports)
  module.exports = { canSave, saveGame, loadGame, StackGame, TilesGame, STACK_SHAPES, TILE_KINDS, TILE_LAYOUTS, PARTY_BOARDS, CHARACTERS, makeRng, KeepGame, PartyGame, PeakGame, CometGame, MazeGame, MAZES, MAZE_DIRS_FOR_TEST: MAZE_DIRS, GAMES, KEEP_AREAS, PEAK_LEVELS, COMET_ZONES, PARTY_BOARD };
