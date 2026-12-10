// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade for phones (Android) and Windows. Copyright (C) 2026 carol.
// The games, sounds and pictures are the same files the Linux app uses.
"use strict";
const NAME = "Sona Arcade";
const $ = id => document.getElementById(id);
const native = window.AppNative || null;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { say("Could not save: the storage for this app may be full.", true); } }
};
const readerOn = () => !!(native && native.isScreenReaderOn && native.isScreenReaderOn());
const DEFAULTS = { speech: true, voices: true, rate: 1, sounds: true, effectsVolume: 90, music: true, musicVolume: 35, ambient: true, ambientVolume: 60,
  difficulty: "Normal", easyAim: true, peakBeacon: true, mazeBeacon: true, fitHelp: true, humans: 1, rounds: 10, board: 0, contrast: false, big: false };
// Profiles: each has its own settings, scores and saved games. A password is optional.
const P = Object.assign({ last: null, users: {} }, store.get("profiles", {}));
let user = null;
let S = Object.assign({}, DEFAULTS);
const profile = () => user ? P.users[user] : null;
const save = () => { if (user) store.set("profiles", P); };
async function hashPin(pin, salt) {
  const text = salt + ":" + pin;
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return "f" + h.toString(16);
}
const best = id => { const p = profile(); return p && p.scores[id] && p.scores[id].length ? p.scores[id][0].score : 0; };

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
  const level = (name.startsWith("amb_") ? S.ambientVolume : S.effectsVolume) / 100;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = b; g.gain.value = (vol === undefined ? 1 : vol) * level;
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
function refreshMusic() { const s = song; stopMusic(); song = null; music(s); }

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
function slider(label, key, after) {
  const r = el("input", { type: "range", min: 0, max: 100, step: 5, value: S[key], oninput: () => { S[key] = Number(r.value); save(); if (after) after(); } });
  return el("label", { className: "field" }, label, r);
}
function field(label, type) { const i = el("input", { type: type || "text", autocomplete: "off" }); return [el("label", { className: "field" }, label, i), i]; }

// ---- Sign in
function signIn() {
  music("menu");
  const names = Object.keys(P.users).sort((a, b) => (b === P.last) - (a === P.last) || a.localeCompare(b));
  const people = names.map(n => button("Play as " + n, () => openProfile(n), P.users[n].salt ? "Has a password" : "No password"));
  const fresh = button("New profile", newProfile, "Make a profile to save your settings, scores and games");
  page("Who is playing?", [el("p", { textContent: names.length ? "Choose your profile. Your settings, scores and saved games are kept in it." : "Make a profile to save your settings, scores and saved games, or play as a guest." }),
    ...people, fresh, button("Play as a guest", () => useProfile(null), "Nothing is saved")], people[0] || fresh);
}
function openProfile(n) {
  const u = P.users[n];
  if (!u.salt) { useProfile(n); return; }
  const [lab, pin] = field("Password", "password");
  const ok = button("Sign in", async () => {
    if (await hashPin(pin.value, u.salt) === u.hash) useProfile(n);
    else { play("no"); say("That password is not right. Try again.", true); pin.value = ""; pin.focus(); }
  });
  pin.addEventListener("keydown", e => { if (e.key === "Enter") ok.click(); });
  page("Password for " + n, [lab, ok, button("Back", signIn)], pin, signIn);
}
function newProfile() {
  const [l1, name] = field("Name"), [l2, pin] = field("Password (you may leave it empty)", "password"), [l3, pin2] = field("Type the password again", "password");
  const make = button("Make profile", async () => {
    const n = name.value.trim();
    let err = "";
    if (!n) err = "Type a name.";
    else if (n.length > 30) err = "Use a shorter name, 30 letters or fewer.";
    else if (Object.keys(P.users).some(k => k.toLowerCase() === n.toLowerCase())) err = "There is already a profile called " + n + ".";
    else if (pin.value !== pin2.value) err = "The two passwords are not the same.";
    if (err) { play("no"); say(err, true); return; }
    const salt = pin.value ? Math.random().toString(36).slice(2) + Date.now().toString(36) : "";
    P.users[n] = { salt, hash: salt ? await hashPin(pin.value, salt) : "", settings: Object.assign({}, DEFAULTS), scores: {}, saves: {} };
    user = n; save();
    useProfile(n);
    say("Profile " + n + " made. Welcome!", true);
  });
  page("New profile", [l1, l2, l3, make, button("Back", signIn)], name, signIn);
}
function useProfile(n) {
  user = n;
  if (n) {
    const u = P.users[n];
    u.settings = Object.assign({}, DEFAULTS, u.settings || {}); u.scores = u.scores || {}; u.saves = u.saves || {};
    S = u.settings; P.last = n; save();
  } else S = Object.assign({}, DEFAULTS);
  applyLooks(); refreshMusic();
  menu();
  say(n ? "Signed in as " + n + "." : "Playing as a guest. Nothing will be saved.", false);
}

function menu() {
  music("menu");
  const games = GAMES.map((g, i) => button((i + 1) + ". " + g.name + ": " + g.kind, () => gamePage(g), g.desc + (best(g.id) ? " Your best score " + best(g.id) + "." : "") +
    (profile() && profile().saves[g.id] ? " You have a saved game." : "")));
  page(NAME, [el("p", { textContent: (user ? "Signed in as " + user + ". " : "Playing as a guest. ") + "Seven games you can play by sound alone or by sight. Headphones help you hear where things are." }), ...games,
    button("Scoreboard", () => scores()), button("Settings", settings), button("How to play", help), button(user ? "Sign out" : "Sign in", signIn)], games[0], signIn);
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
  if (info.id === "peak") extra.push(check("Ladder beacon: a soft ping from the nearest ladder up", "peakBeacon"));
  if (info.id === "maze") extra.push(check("Berry beacon: a soft ping toward the nearest berry", "mazeBeacon"));
  if (info.id === "stack") extra.push(check("Fit helper: a chime when the shape fits snugly or clears a row", "fitHelp"));
  const saved = profile() && profile().saves[info.id];
  const cont = saved ? button("Continue your saved game", () => start(info, saved)) : null;
  const playB = button("Play a new game of " + info.name, () => start(info));
  page(info.name, [el("p", { textContent: info.kind + ". " + info.desc }), el("p", { textContent: "Keys: " + info.keys }), ...(cont ? [cont] : []), playB,
    select("Difficulty", [["Easy", "Easy"], ["Normal", "Normal"], ["Hard", "Hard"]], S.difficulty, v => { S.difficulty = v; save(); }),
    ...extra, button("Learn the sounds", () => soundsPage(info)), button("Scoreboard for " + info.name, () => scores(info)), button("Back", menu)], cont || playB, menu);
}
function soundsPage(info) {
  const list = SOUND_GUIDE[info.id].map(([snd, meaning]) => button(meaning, () => play(snd)));
  page("Sounds of " + info.name, [el("p", { textContent: "Press a button to hear its sound." }), ...list, button("Back", () => gamePage(info))], list[0], () => gamePage(info));
}
function settings(back) {
  back = back || menu;
  const h = t => el("h2", { textContent: t });
  page("Settings" + (user ? " for " + user : ""), [
    el("p", { textContent: user ? "Changes are saved in your profile right away." : "You are a guest: these settings last until you close the app." }),
    h("Speech"),
    check("Speak game messages with the device's voice", "speech", () => { if (!S.speech) hush(); }),
    check("Character voices: each character speaks in its own voice", "voices"),
    select("Speech speed", [[0.8, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.7, "Very fast"]], S.rate, v => { S.rate = Number(v); save(); say("Speech speed changed.", true); }),
    h("Sound"),
    check("Sound effects", "sounds"), slider("Effects volume", "effectsVolume", () => play("click")),
    check("Music", "music", refreshMusic), slider("Music volume", "musicVolume", () => { if (musicGain) musicGain.gain.value = S.musicVolume / 100; }),
    check("Background sounds: birds, wind, drips and crickets", "ambient"), slider("Background volume", "ambientVolume", () => play("amb_bird")),
    h("Playing"),
    select("Difficulty", [["Easy", "Easy"], ["Normal", "Normal"], ["Hard", "Hard"]], S.difficulty, v => { S.difficulty = v; save(); }),
    check("Lantern Keep: easy aim", "easyAim"), check("Boulder Peak: ladder beacon", "peakBeacon"), check("Moonberry Maze: berry beacon", "mazeBeacon"), check("Stack Fall: fit helper", "fitHelp"),
    select("Starfall Party: people playing", [[1, "1 person"], [2, "2 people"], [3, "3 people"], [4, "4 people"]], S.humans, v => { S.humans = Number(v); save(); }),
    select("Starfall Party: board", [[0, "Moonlit Garden"], [1, "Frosty Pier"], [2, "Ember Picnic"]], S.board, v => { S.board = Number(v); save(); }),
    select("Starfall Party: rounds", [[5, "5 rounds"], [10, "10 rounds"], [15, "15 rounds"]], S.rounds, v => { S.rounds = Number(v); save(); }),
    h("Look"),
    check("High contrast", "contrast", applyLooks), check("Large text", "big", applyLooks),
    button("Reset every setting to normal", () => { Object.assign(S, DEFAULTS); save(); applyLooks(); refreshMusic(); settings(back); say("Every setting is back to normal.", true); }),
    button("Back", back)], null, back);
}
function scores(only) {
  const kids = [];
  for (const g of GAMES) {
    if (only && g.id !== only.id) continue;
    const all = [];
    for (const [n, u] of Object.entries(P.users)) for (const sc of (u.scores && u.scores[g.id]) || []) all.push(Object.assign({ who: n }, sc));
    all.sort((a, b) => b.score - a.score);
    kids.push(el("h2", { textContent: g.name }));
    const list = el("ol");
    for (const sc of all.slice(0, 10)) list.append(el("li", { textContent: sc.who + ": " + sc.score + (sc.won ? ", won" : "") + ", " + sc.date }));
    kids.push(all.length ? list : el("p", { textContent: "No scores yet." }));
  }
  if (!user) kids.push(el("p", { textContent: "You are a guest, so your scores are not kept. Sign in to put them on the scoreboard." }));
  const back = only ? () => gamePage(only) : menu;
  page(only ? "Scoreboard: " + only.name : "Scoreboard", [...kids, button("Back", back)], null, back);
}
function help() {
  page("How to play", [el("pre", { textContent: HELP_TEXT }), button("Back", menu)], null, menu);
}

// ---- Playing
let game = null, info = null, canvas = null, raf = 0, lastT = 0, paused = false, overShown = false;
function stopGame() { if (raf) cancelAnimationFrame(raf); raf = 0; game = null; if (native && native.keepAwake) native.keepAwake(false); }
function start(which, saved) {
  info = which;
  const opts = { seed: Date.now() % 1000000, difficulty: S.difficulty, humans: S.humans, rounds: S.rounds, board: S.board, easyAim: S.easyAim,
    beacon: info.id === "peak" ? S.peakBeacon : S.mazeBeacon, fitHelp: S.fitHelp, ambient: S.ambient };
  let g = null;
  if (saved) { try { g = loadGame(info, opts, saved); } catch (e) { g = null; } }
  if (!g) g = info.make(opts);
  if (profile()) { delete profile().saves[info.id]; save(); }
  canvas = el("canvas", { role: "img", "aria-label": info.name + " game screen. Swipe to move, tap for the main action, hold to look." });
  const pad = el("div", { className: "pad" });
  const btn = (t, a) => pad.append(button(t, () => act(a)));
  btn("Left", "left"); btn("Up", "up"); btn("Down", "down"); btn("Right", "right");
  btn({ keep: "Staff", party: "Roll / OK", maze: "Stop", stack: "Drop", tiles: "Choose" }[info.id] || "Jump", "act");
  if (info.id === "keep") { btn("Bomb", "alt"); btn("Next to me", "around"); }
  if (info.id === "maze") btn("Open ways", "around");
  if (info.id === "stack") { btn("Turn back", "alt"); btn("Heights", "around"); }
  if (info.id === "tiles") { btn("Find a match", "hint"); btn("Take back", "undo"); btn("What matches", "around"); }
  if (info.id === "party") { btn("Yes", "yes"); btn("No", "no"); }
  btn("Look", "look"); btn("Score", "status"); btn("Quests", "quests"); btn("Repeat", "repeat"); btn("Keys", "keys");
  pad.append(button("Pause", pause));
  page(info.name, [canvas, pad], canvas, pause);
  canvas.tabIndex = 0;
  gestures(canvas);
  game = g; paused = false; overShown = false;
  if (native && native.keepAwake) native.keepAwake(true);
  music(game.song || info.id);
  if (!saved) { game.song = game.song || info.id; say(game.intro(), true); }
  flush();
  lastT = performance.now();
  raf = requestAnimationFrame(frame);
}
// Simple touch commands, when TalkBack is off: swipe to move, tap for the main action, hold to look.
function gestures(c) {
  let sx = 0, sy = 0, st = 0, held = null;
  c.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; st = performance.now(); held = setTimeout(() => { held = null; act("look"); }, 650); });
  c.addEventListener("pointerup", e => {
    if (held === null) return;
    clearTimeout(held); held = null;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) { act("act"); return; }
    act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  });
  c.addEventListener("pointercancel", () => { if (held) clearTimeout(held); held = null; });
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
  if (a === "keys") { say(info.keys + " In every game: Escape pauses, R repeats, H tells these keys.", true); return; }
  game.press(a); flush();
}
function over() {
  if (!game) return;
  const g = game, p = profile();
  let text = (g.won ? "You won! " : "Game over. ") + "Score " + g.score + ".";
  if (p) {
    const old = best(info.id), list = p.scores[info.id] = p.scores[info.id] || [];
    list.push({ score: g.score, won: !!g.won, date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) });
    list.sort((a, b) => b.score - a.score); list.splice(10);
    delete p.saves[info.id]; save();
    text += g.score > old ? " A new best score for you!" : old ? " Your best is " + old + "." : "";
  } else text += " Sign in to keep your scores on the scoreboard.";
  const again = button("Play again", () => start(info));
  page(info.name, [el("p", { textContent: text }), again, button("Scoreboard", () => scores(info)), button("Back to the menu", menu)], again, menu);
  music("menu");
  say(text, false);
}
function saveAndQuit() {
  const p = profile();
  if (!p) { play("no"); say("Guests cannot save. Sign in to save your games.", true); return; }
  if (!canSave(game)) { play("no"); say("You can save this game between turns. Resume and try again after this turn.", true); return; }
  p.saves[info.id] = saveGame(game); save();
  play("yes");
  menu();
  say("Saved. Choose " + info.name + " and Continue to carry on.", true);
}
function pause() {
  if (!game) return;
  paused = true;
  play("pause"); hush();
  const m = $("main"), kept = [...m.childNodes];
  m.textContent = "";
  const resume = button("Resume", () => { m.textContent = ""; m.append(...kept); paused = false; lastT = performance.now(); play("resume"); say("Playing.", true); canvas.focus(); backFn = pause; });
  m.append(el("h1", { textContent: "Paused", tabIndex: -1 }), resume, button("Save and quit to the menu", saveAndQuit), button("Keys for this game", () => say(info.keys, true)),
    button("Quit to the menu without saving", menu));
  backFn = () => resume.click();
  resume.focus();
  say("Paused. Resume, save and quit, keys, or quit without saving.", true);
}
const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "act", Enter: "enter", b: "alt", y: "yes", n: "no", l: "look", s: "status", w: "around", q: "quests", ".": "wait", r: "repeat",
  m: "hint", u: "undo", h: "keys" };
addEventListener("keydown", e => {
  if (!game || paused || !document.activeElement || document.activeElement.tagName === "SELECT") return;
  if (e.key === "Escape" || e.key === "p") { e.preventDefault(); pause(); return; }
  if (e.key === "F1") { e.preventDefault(); act("keys"); return; }
  if (document.activeElement.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;  // let the button work
  let a = KEYS[e.key] || KEYS[e.key.toLowerCase()];
  if (/^[0-9]$/.test(e.key)) a = "d" + e.key;
  // Enter does the main action, like Space (but types the answer in Coin Count).
  if (a === "enter" && !(info.id === "party" && game.mini && game.mini.kind === "count")) a = "act";
  if (!a) return;
  e.preventDefault();
  act(a);
});
// Android: the Back button and leaving the app (a signed-in player's game is saved).
window.appBack = () => { if (backFn) { backFn(); return true; } return false; };
window.appPause = () => {
  if (game && profile() && canSave(game)) { profile().saves[info.id] = saveGame(game); save(); }
  if (game && !paused) pause(); stopMusic(); song = null;
};

const HELP_TEXT = `Seven games in one app, for blind and sighted players. Every game talks, and its sounds come from the left or the right to show where things are. Use headphones if you can. On a phone, use the big buttons under the game. With a keyboard, use the arrow keys and Space.

SIGN IN, SAVING AND SCORES. Choose your profile when the app opens, make a new one, or play as a guest. A profile keeps your settings, scores and saved games; a password is optional. Pause a game and choose "Save and quit" to carry on later with "Continue your saved game". The Scoreboard shows the ten best scores in every game on this device.

SIMPLE KEYS, THE SAME IN EVERY GAME. Arrow keys move. Space or Enter does the main action. Escape or P pauses. H or F1 tells the keys for this game. L looks. S tells the score. Q tells your quests. R repeats the last message. W tells what is around you.

ON A PHONE. Use the big buttons under the game. When TalkBack is off you can also swipe on the game screen to move, tap it for the main action, and hold it to look.

LANTERN KEEP, an adventure. You are Rowan the red panda, ranger of the valley lantern. Find the three crystals in Mossy Cave, Frost Hall and the Shadow Tower. Arrow keys walk one step. Space swings your staff the way you face. B throws a bomb, which opens cracked rock. W tells what is next to you. Monsters move each time you act. When you walk into a room you hear its name, its exits and what is in it, told in steps: "puddle blob 3 right, 2 up".

STARFALL PARTY, a party board game for one to four people. The computer plays the rest of the four friends: Maple the raccoon, Sprout the frog, Tango the parrot and Willow the deer. Space rolls the dice. Y and N answer the shop and the star. Blue spaces give 3 coins, red spaces take 3. Buy a star for 20 coins when you reach it. After every round there is a sound game: Quick Draw (press Space when the bell rings), Echo Notes (Up for a high note, Down for a low one), Coin Count (count the coins, type the number, press Enter) and Star Catch (press Left, Up or Right for the side of the star). Most stars wins.

BOULDER PEAK, a climbing game. You are Tuck the pika. Climb five ledges to Dot the baby yak at the top right, while Rumbold the stone giant rolls boulders. Left and Right walk. Up and Down climb a ladder. Space jumps. A rumble from one side means a boulder is coming; two quick high beeps mean jump now. The soft double ping comes from the side of the nearest ladder up.

COMET RUN, a speed game. You are Skye the swift. Race through three zones on a three-lane track. Left and Right change lanes. Up or Space jumps over spikes. Down ducks under low bars. Change lanes to miss a wall. Every thing makes its own sound from its lane before you reach it. Sparks guard you from one hit.

MOONBERRY MAZE, a maze chase. You are Kip the hamster. Eat every glowberry in three garden mazes while four night beetles hunt you: Snip, Clatter, Bumble and Whirr. Arrow keys choose your way, and Kip keeps going until a hedge stops him. Space stops. W tells the open ways. Each beetle chirps from its side, and a buzz means one is very close. Soft ticks at a crossing tell the open ways. A sunseed makes the beetles sleepy: walk into a snoring beetle to shoo it home.

VOICES AND MUSIC. Each character speaks in its own voice, with its own little sound first. The music changes for dungeons, boss fights, sound games and sleepy beetles, and quiet background sounds tell you where you are. Settings can turn the character voices, the music and the background sounds on or off.

STACK FALL, falling blocks. Shapes of four squares fall into a well ten wide. Fill whole rows to clear them; clear 100 rows to win. Left and Right move, with a click that is lower on the left and higher on the right. Up turns the shape, B turns it back, Down moves it one step, Space drops it. The fit helper chimes softly when the shape fits with no gaps under it, and brightly when dropping it clears a row. W tells the height of each column.

MOON TILES, mahjong tile matching. Take away matching pairs of free tiles from piles in three gardens. A tile is free when nothing is on top of it and its left or right side is open. Any flower matches any flower, and any season any season. Left and Right go through the free tiles; Up and Down go to the free tiles above and below. Space chooses; choose its match to take both away. W tells which free tiles match, M finds a match, U takes back a pair.

Each game has "Learn the sounds" on its page. Sona Arcade is free software under the GNU General Public License, version 3 or later. All characters, places and music are original.`;

applyLooks();
signIn();
