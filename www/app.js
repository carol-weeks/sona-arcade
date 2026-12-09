// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade for phones (Android) and Windows. Copyright (C) 2026 carol.
// The games, sounds and pictures are the same files the Linux app uses.
"use strict";
const NAME = "Sona Arcade";
const $ = id => document.getElementById(id);
const native = window.AppNative || null;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full */ } }
};
const readerOn = () => !!(native && native.isScreenReaderOn && native.isScreenReaderOn());
const S = Object.assign({ speech: true, sounds: true, music: true, musicVolume: 35, rate: 1, contrast: false, big: false,
  board: 0, voices: true, ambient: true, difficulty: "Normal", easyAim: true, beacon: true, humans: 1, rounds: 10, best: {} }, store.get("settings", {}));
const save = () => store.set("settings", S);

// ---- Speech: the device's voice for game messages; the status line for screen readers.
let flip = false, lastText = "";
function say(text, urgent, who) {
  if (!text) return;
  lastText = text;
  flip = !flip;
  $("status").textContent = text + (flip ? "" : " ");
  if (!S.speech) return;
  // A character speaks in its own voice, after its own little call.
  const c = who && S.voices ? CHARACTERS[who] : null;
  if (c) play(c.call, 0, 0.6);
  const rate = S.rate * (c ? c.rate : 1), pitch = Math.max(0.3, Math.min(2, 1 + (c ? c.pitch : 0) / 100));
  if (native && native.speakAs) native.speakAs(text, rate, pitch, "", !!urgent);
  else if (native && native.speak) native.speak(text, rate, !!urgent);
  else if (window.speechSynthesis) {
    if (urgent) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.pitch = pitch; speechSynthesis.speak(u);
  }
}
function hush() { if (native && native.stop) native.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); }

// ---- Sound: made in the app with Web Audio.
let ac = null; const buffers = {}; let musicNode = null, musicGain = null, song = null, playingNow = 0;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
  if (ac && ac.state === "suspended") ac.resume();
  return ac;
}
function buffer(name, music) {
  const key = (music ? "m:" : "") + name;
  if (!buffers[key]) {
    const data = music ? makeMusic(name) : makeSound(name);
    if (!data) return null;
    const b = ac.createBuffer(1, data.length, SOUND_RATE); b.copyToChannel(data, 0); buffers[key] = b;
  }
  return buffers[key];
}
function play(name, pan, vol) {
  if (!S.sounds || !audio() || playingNow > 24) return;
  const b = buffer(name); if (!b) return;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = b; g.gain.value = vol === undefined ? 1 : vol;
  let node = src.connect(g);
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); node = node.connect(p); }
  node.connect(ac.destination);
  playingNow++; src.onended = () => playingNow--;
  src.start();
}
function music(name) {
  if (song === name && musicNode) { if (musicGain) musicGain.gain.value = S.musicVolume / 100; return; }
  stopMusic(); song = name;
  if (!name || !S.music || !audio()) return;
  musicNode = ac.createBufferSource(); musicNode.buffer = buffer(name, true); musicNode.loop = true;
  musicGain = ac.createGain(); musicGain.gain.value = S.musicVolume / 100;
  musicNode.connect(musicGain).connect(ac.destination); musicNode.start();
}
function stopMusic() { if (musicNode) { try { musicNode.stop(); } catch (e) { /* already stopped */ } } musicNode = null; }

// ---- Pages
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k.startsWith("aria-") || k === "role") e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...kids); return e;
}
function button(text, fn, desc) {
  const b = el("button", { type: "button", onclick: () => { audio(); play("click", 0, 0.5); fn(); } }, text);
  if (desc) { b.setAttribute("aria-description", desc); b.title = desc; }
  return b;
}
let backFn = null;
function page(title, kids, focus, back) {
  stopGame();
  backFn = back || null;
  const m = $("main"); m.textContent = "";
  const h = el("h1", { tabIndex: -1, textContent: title });
  m.append(h, ...kids);
  document.title = title + " - " + NAME;
  (focus || h).focus();
}
function applyLooks() { document.body.classList.toggle("contrast", S.contrast); document.documentElement.classList.toggle("big", S.big); }
function check(label, key, after) {
  return el("label", { className: "opt" }, el("input", { type: "checkbox", checked: !!S[key], onchange: e => { S[key] = e.target.checked; save(); if (after) after(); } }), label);
}
function select(label, items, current, onChange) {
  const s = el("select", { onchange: () => onChange(s.value) });
  for (const [v, t] of items) s.append(el("option", { value: String(v), textContent: t, selected: String(v) === String(current) }));
  return el("label", { className: "field" }, label, s);
}

function menu() {
  music("menu");
  const games = GAMES.map((g, i) => button((i + 1) + ". " + g.name + ": " + g.kind, () => gamePage(g), g.desc + (S.best[g.id] ? " Best score " + S.best[g.id] + "." : "")));
  page(NAME, [el("p", { textContent: "Five games you can play by sound alone or by sight. Headphones help you hear where things are." }), ...games,
    button("Settings", settings), button("How to play", help)], games[0]);
}
function gamePage(info) {
  music("menu");
  const extra = [];
  if (info.id === "party") {
    extra.push(select("People playing", [[1, "1 person"], [2, "2 people"], [3, "3 people"], [4, "4 people"]], S.humans, v => { S.humans = Number(v); save(); }));
    extra.push(select("Board", [[0, "Moonlit Garden"], [1, "Frosty Pier: icy spaces slide you on"], [2, "Ember Picnic: steam vents"]], S.board, v => { S.board = Number(v); save(); }));
    extra.push(select("Rounds", [[5, "5 rounds, short"], [10, "10 rounds"], [15, "15 rounds, long"]], S.rounds, v => { S.rounds = Number(v); save(); }));
  }
  if (info.id === "keep") extra.push(check("Easy aim: the staff turns to a monster next to you", "easyAim"));
  if (info.id === "peak") extra.push(check("Ladder beacon: a soft ping from the nearest ladder up", "beacon"));
  if (info.id === "maze") extra.push(check("Berry beacon: a soft ping toward the nearest berry", "beacon"));
  const playB = button("Play " + info.name, () => start(info));
  page(info.name, [el("p", { textContent: info.kind + ". " + info.desc }), el("p", { textContent: "Keys: " + info.keys }), playB,
    select("Difficulty", [["Easy", "Easy"], ["Normal", "Normal"], ["Hard", "Hard"]], S.difficulty, v => { S.difficulty = v; save(); }),
    ...extra, button("Learn the sounds", () => soundsPage(info)), button("Back", menu)], playB, menu);
}
function soundsPage(info) {
  const list = SOUND_GUIDE[info.id].map(([snd, meaning]) => button(meaning, () => play(snd)));
  page("Sounds of " + info.name, [el("p", { textContent: "Press a button to hear its sound." }), ...list, button("Back", () => gamePage(info))], list[0], () => gamePage(info));
}
function settings() {
  const vol = el("input", { type: "range", min: 0, max: 100, step: 5, value: S.musicVolume, oninput: () => { S.musicVolume = Number(vol.value); save(); if (musicGain) musicGain.gain.value = S.musicVolume / 100; } });
  page("Settings", [
    check("Speak game messages with the device's voice", "speech", () => { if (!S.speech) hush(); }),
    check("Sound effects", "sounds"),
    check("Character voices: each character speaks in its own voice", "voices"),
    check("Background sounds: birds, wind, drips and crickets", "ambient"),
    check("Music", "music", () => { const s = song; stopMusic(); song = null; music(s); }),
    el("label", { className: "field" }, "Music volume", vol),
    select("Speech speed", [[0.8, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.7, "Very fast"]], S.rate, v => { S.rate = Number(v); save(); say("Speech speed changed.", true); }),
    check("High contrast", "contrast", applyLooks), check("Large text", "big", applyLooks),
    button("Back", menu)], null, menu);
}
function help() {
  page("How to play", [el("pre", { textContent: HELP_TEXT }), button("Back", menu)], null, menu);
}

// ---- Playing
let game = null, info = null, canvas = null, raf = 0, lastT = 0, paused = false, overShown = false;
function stopGame() { if (raf) cancelAnimationFrame(raf); raf = 0; game = null; if (native && native.keepAwake) native.keepAwake(false); }
function start(which) {
  info = which;
  const g = info.make({ seed: Date.now() % 1000000, difficulty: S.difficulty, humans: S.humans, rounds: S.rounds, board: S.board, easyAim: S.easyAim, beacon: S.beacon, ambient: S.ambient });
  canvas = el("canvas", { role: "img", "aria-label": info.name + " game screen" });
  const pad = el("div", { className: "pad" });
  const btn = (t, a) => pad.append(button(t, () => act(a)));
  btn("Left", "left"); btn("Up", "up"); btn("Down", "down"); btn("Right", "right");
  btn(info.id === "keep" ? "Staff" : info.id === "party" ? "Roll / OK" : info.id === "maze" ? "Stop" : "Jump", "act");
  if (info.id === "keep") btn("Bomb", "alt");
  if (info.id === "keep") btn("Next to me", "around");
  if (info.id === "maze") btn("Open ways", "around");
  if (info.id === "party") { btn("Yes", "yes"); btn("No", "no"); }
  btn("Look", "look"); btn("Status", "status"); btn("Quests", "quests"); btn("Repeat", "repeat");
  pad.append(button("Pause", pause));
  page(info.name, [canvas, pad], canvas, pause);
  canvas.tabIndex = 0;
  game = g; paused = false; overShown = false;
  if (native && native.keepAwake) native.keepAwake(true);
  music(info.id);
  game.song = info.id;
  say(game.intro(), true);
  flush();
  lastT = performance.now();
  raf = requestAnimationFrame(frame);
}
function flush() {
  if (!game) return;
  for (const e of game.take()) { if (e.s) play(e.s, e.pan, e.vol); if (e.say) say(e.say, e.urgent, e.who); if (e.music) music(e.music); }
}
function canvasPen(c) {
  const col = a => "rgb(" + a.map(v => Math.round(v * 255)).join(",") + ")";
  return {
    rect(x, y, w, h, a) { c.fillStyle = col(a); c.fillRect(x, y, w, h); },
    circle(x, y, r, a) { c.fillStyle = col(a); c.beginPath(); c.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); c.fill(); },
    line(x1, y1, x2, y2, a, w) { c.strokeStyle = col(a); c.lineWidth = w || 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); },
    poly(pts, a) { c.fillStyle = col(a); c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); c.fill(); },
    text(s, x, y, size, a, align) { c.fillStyle = col(a); c.font = "bold " + Math.max(8, size) + "px sans-serif"; c.textAlign = align === "center" ? "center" : "left"; c.fillText(s, x, y); }
  };
}
function frame(t) {
  if (!game) return;
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  if (!paused) { game.tick(dt); flush(); }
  const r = canvas.getBoundingClientRect(), w = Math.max(200, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  drawGame(game, canvasPen(canvas.getContext("2d")), w, h, S.contrast);
  if (game.over && !overShown) { overShown = true; setTimeout(over, 2500); }
  raf = requestAnimationFrame(frame);
}
function act(a) {
  if (!game || paused) return;
  audio();
  if (a === "repeat") { say(lastText, true); return; }
  game.press(a); flush();
}
function over() {
  if (!game) return;
  const g = game;
  let text = (g.won ? "You won! " : "Game over. ") + "Score " + g.score + ".";
  if (g.score > (S.best[info.id] || 0)) { S.best[info.id] = g.score; save(); text += " A new best score!"; }
  else if (S.best[info.id]) text += " Your best is " + S.best[info.id] + ".";
  const again = button("Play again", () => start(info));
  page(info.name, [el("p", { textContent: text }), again, button("Back to the menu", menu)], again, menu);
  music("menu");
  say(text, false);
}
let savedGame = null;
function pause() {
  if (!game) return;
  paused = true; savedGame = { game, canvas, info };
  play("pause"); hush();
  const m = $("main"), kept = [...m.childNodes];
  m.textContent = "";
  const resume = button("Resume", () => { m.textContent = ""; m.append(...kept); paused = false; lastT = performance.now(); play("resume"); say("Playing.", true); canvas.focus(); backFn = pause; });
  m.append(el("h1", { textContent: "Paused", tabIndex: -1 }), resume, button("Keys for this game", () => say(info.keys, true)), button("Quit to the menu", menu));
  backFn = () => resume.click();
  resume.focus();
  say("Paused.", true);
}
const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "act", Enter: "enter", b: "alt", y: "yes", n: "no", l: "look", s: "status", w: "around", q: "quests", ".": "wait", r: "repeat" };
addEventListener("keydown", e => {
  if (!game || paused || !document.activeElement || document.activeElement.tagName === "SELECT") return;
  if (e.key === "Escape" || e.key === "p") { e.preventDefault(); pause(); return; }
  if (e.key === "F1") { e.preventDefault(); say(info.keys, true); return; }
  if (document.activeElement.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;  // let the button work
  let a = KEYS[e.key] || KEYS[e.key.toLowerCase()];
  if (/^[0-9]$/.test(e.key)) a = "d" + e.key;
  if (info.id === "party" && a === "enter" && !(game.mini && game.mini.kind === "count")) a = "act";
  if (!a) return;
  e.preventDefault();
  act(a);
});
// Android: the Back button and leaving the app.
window.appBack = () => { if (backFn) { backFn(); return true; } return false; };
window.appPause = () => { if (game && !paused) pause(); stopMusic(); song = null; };

const HELP_TEXT = `Five games in one app, for blind and sighted players. Every game talks, and its sounds come from the left or the right to show where things are. Use headphones if you can. On a phone, use the big buttons under the game. With a keyboard, use the arrow keys and Space.

Keys in every game: Escape or P pauses. L looks around. S tells the score. Q tells your quests. R repeats the last message. F1 tells the keys.

LANTERN KEEP, an adventure. You are Rowan the red panda, ranger of the valley lantern. Find the three crystals in Mossy Cave, Frost Hall and the Shadow Tower. Arrow keys walk one step. Space swings your staff the way you face. B throws a bomb, which opens cracked rock. W tells what is next to you. Monsters move each time you act. When you walk into a room you hear its name, its exits and what is in it, told in steps: "puddle blob 3 right, 2 up".

STARFALL PARTY, a party board game for one to four people. The computer plays the rest of the four friends: Maple the raccoon, Sprout the frog, Tango the parrot and Willow the deer. Space rolls the dice. Y and N answer the shop and the star. Blue spaces give 3 coins, red spaces take 3. Buy a star for 20 coins when you reach it. After every round there is a sound game: Quick Draw (press Space when the bell rings), Echo Notes (Up for a high note, Down for a low one), Coin Count (count the coins, type the number, press Enter) and Star Catch (press Left, Up or Right for the side of the star). Most stars wins.

BOULDER PEAK, a climbing game. You are Tuck the pika. Climb five ledges to Dot the baby yak at the top right, while Rumbold the stone giant rolls boulders. Left and Right walk. Up and Down climb a ladder. Space jumps. A rumble from one side means a boulder is coming; two quick high beeps mean jump now. The soft double ping comes from the side of the nearest ladder up.

COMET RUN, a speed game. You are Skye the swift. Race through three zones on a three-lane track. Left and Right change lanes. Up or Space jumps over spikes. Down ducks under low bars. Change lanes to miss a wall. Every thing makes its own sound from its lane before you reach it. Sparks guard you from one hit.

MOONBERRY MAZE, a maze chase. You are Kip the hamster. Eat every glowberry in three garden mazes while four night beetles hunt you: Snip, Clatter, Bumble and Whirr. Arrow keys choose your way, and Kip keeps going until a hedge stops him. Space stops. W tells the open ways. Each beetle chirps from its side, and a buzz means one is very close. Soft ticks at a crossing tell the open ways. A sunseed makes the beetles sleepy: walk into a snoring beetle to shoo it home.

VOICES AND MUSIC. Each character speaks in its own voice, with its own little sound first. The music changes for dungeons, boss fights, sound games and sleepy beetles, and quiet background sounds tell you where you are. Settings can turn the character voices, the music and the background sounds on or off.

Each game has "Learn the sounds" on its page. Sona Arcade is free software under the GNU General Public License, version 3 or later. All characters, places and music are original.`;

applyLooks();
menu();
