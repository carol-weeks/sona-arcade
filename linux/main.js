// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade for Linux: GTK 3, run with GJS. Copyright (C) 2026 carol.
// Four original games for blind and sighted players. The rules, sounds and
// pictures are shared with the phone and Windows app (in ../www).
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const Cairo = imports.cairo;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const VERSION = "1.5.0";
const APP_ID = "org.sona.Arcade";
const NAME = "Sona Arcade";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("SONA_ARCADE_WWW") || GLib.build_filenamev([HERE, "..", "www"]);

function readText(path) {
  const [, bytes] = GLib.file_get_contents(path);
  return new TextDecoder().decode(bytes);
}
// The shared game code: one scope for all three files.
const NS = (0, eval)(["games.js", "sounds.js", "draw.js"].map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") +
  "\n;({ canSave, saveGame, loadGame, CHARACTERS, GAMES, DIFFICULTY, SOUND_NAMES, MUSIC_NAMES, SOUND_GUIDE, makeSound, makeMusic, wavBytes, drawGame })");

// ---- Settings ------------------------------------------------------------------
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "sona-arcade"]);
const CONFIG = GLib.build_filenamev([CONFIG_DIR, "settings.json"]);
const PROFILES = GLib.build_filenamev([CONFIG_DIR, "profiles.json"]);
const DEFAULTS = { speech: true, speakMenus: null, sounds: true, effectsVolume: 90, music: true, musicVolume: 35, ambient: true, ambientVolume: 60,
  contrast: false, large: false, rate: 175, voices: true, difficulty: "Normal", easyAim: true, peakBeacon: true, mazeBeacon: true, fitHelp: true,
  humans: 1, rounds: 10, board: 0 };
// Profiles: each has its own settings, scores and saved games. A password is optional.
function loadStore() {
  try { const st = JSON.parse(readText(PROFILES)); st.users = st.users || {}; return st; } catch (e) { return { last: null, users: {} }; }
}
function saveStore(st) {
  try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(PROFILES, JSON.stringify(st, null, 1)); } catch (e) { /* not saved */ }
}
function hashPin(pin, salt) { return GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, salt + ":" + pin, -1); }
function freshSettings() {
  const s = Object.assign({}, DEFAULTS);
  try { Object.assign(s, JSON.parse(readText(CONFIG))); } catch (e) { /* no older settings */ }
  for (const k of Object.keys(s)) if (!(k in DEFAULTS)) delete s[k];
  if (s.speakMenus === null) s.speakMenus = !screenReaderRunning();
  return s;
}
function screenReaderRunning() {
  try {
    const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca");
    return parseInt(new TextDecoder().decode(out), 10) > 0;
  } catch (e) { return false; }
}
function fillSettings(s) {
  for (const k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k];
  if (s.speakMenus === null) s.speakMenus = !screenReaderRunning();
  if (!NS.DIFFICULTY[s.difficulty]) s.difficulty = "Normal";
  return s;
}

// ---- Speech: a helper speaks with the voice chosen for all your apps. -----------
class Speaker {
  constructor() {
    this.proc = null; this.pipe = null; this.last = "";
    try {
      const helper = GLib.build_filenamev([HERE, "speak_helper.py"]);
      this.proc = Gio.Subprocess.new(["python3", helper], Gio.SubprocessFlags.STDIN_PIPE);
      this.pipe = this.proc.get_stdin_pipe();
    } catch (e) { this.proc = null; }
  }
  send(line) {
    if (!this.pipe) return;
    try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; }
  }
  say(text, urgent, rate, pitch) {
    this.last = text;
    this.send("SAY " + Math.round(rate || 175) + " " + (urgent ? 1 : 0) + " " + Math.round(pitch || 0) + " " + String(text).replace(/\s+/g, " "));
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- Sound: WAV files made once, played with GStreamer. ------------------------
class Audio {
  constructor(settings) {
    this.settings = settings;
    this.playing = new Set();
    this.dir = GLib.build_filenamev([GLib.get_user_cache_dir(), "sona-arcade", "sounds-" + VERSION]);
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null;
    this.pan = this.ok && Gst.ElementFactory.find("audiopanorama") !== null;
    this.musicBin = null; this.song = null;
    if (this.ok) this.makeAll();
  }
  path(name) { return GLib.build_filenamev([this.dir, name + ".wav"]); }
  makeAll() {
    GLib.mkdir_with_parents(this.dir, 0o755);
    for (const n of NS.SOUND_NAMES) if (!GLib.file_test(this.path(n), GLib.FileTest.EXISTS)) GLib.file_set_contents(this.path(n), NS.wavBytes(NS.makeSound(n)));
    for (const n of NS.MUSIC_NAMES) if (!GLib.file_test(this.path("music_" + n), GLib.FileTest.EXISTS)) GLib.file_set_contents(this.path("music_" + n), NS.wavBytes(NS.makeMusic(n)));
  }
  bin(name, pan, vol) {
    const pb = Gst.ElementFactory.make("playbin", null);
    if (!pb) return null;
    pb.set_property("uri", GLib.filename_to_uri(this.path(name), null));
    pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (this.pan) { const p = Gst.ElementFactory.make("audiopanorama", null); p.set_property("panorama", Math.max(-1, Math.min(1, pan))); pb.set_property("audio-filter", p); }
    return pb;
  }
  play(name, pan, vol) {
    if (!this.ok || !this.settings.sounds || this.playing.size > 24) return;
    const level = (name.startsWith("amb_") ? this.settings.ambientVolume : this.settings.effectsVolume) / 100;
    const pb = this.bin(name, pan || 0, (vol === undefined ? 1 : vol) * level);
    if (!pb) return;
    const bus = pb.get_bus();
    bus.add_signal_watch();
    bus.connect("message", (_b, msg) => {
      if (msg.type === Gst.MessageType.EOS || msg.type === Gst.MessageType.ERROR) {
        pb.set_state(Gst.State.NULL); bus.remove_signal_watch(); this.playing.delete(pb);
      }
    });
    this.playing.add(pb);
    pb.set_state(Gst.State.PLAYING);
  }
  music(name) {
    if (!this.ok) return;
    if (this.song === name && this.musicBin) { this.musicVolume(); return; }
    this.stopMusic();
    this.song = name;
    if (!name || !this.settings.music) return;
    const pb = this.bin("music_" + name, 0, this.settings.musicVolume / 100);
    if (!pb) return;
    const bus = pb.get_bus();
    bus.add_signal_watch();
    bus.connect("message", (_b, msg) => {
      if (msg.type === Gst.MessageType.EOS) pb.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH, 0);  // loop
    });
    this.musicBin = pb; this.musicBus = bus;
    pb.set_state(Gst.State.PLAYING);
  }
  musicVolume() { if (this.musicBin) this.musicBin.set_property("volume", this.settings.musicVolume / 100); }
  stopMusic() {
    if (this.musicBin) { this.musicBin.set_state(Gst.State.NULL); this.musicBus.remove_signal_watch(); this.musicBin = null; }
  }
  refreshMusic() { const s = this.song; this.stopMusic(); this.song = null; if (this.settings.music) this.music(s); else this.song = s; }
  stopAll() { for (const pb of this.playing) pb.set_state(Gst.State.NULL); this.playing.clear(); this.stopMusic(); }
}

// ---- Pictures --------------------------------------------------------------------
function cairoPen(cr) {
  const set = c => cr.setSourceRGB(c[0], c[1], c[2]);
  return {
    rect(x, y, w, h, c) { set(c); cr.rectangle(x, y, w, h); cr.fill(); },
    circle(x, y, r, c) { set(c); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.fill(); },
    line(x1, y1, x2, y2, c, w) { set(c); cr.setLineWidth(w || 2); cr.moveTo(x1, y1); cr.lineTo(x2, y2); cr.stroke(); },
    poly(pts, c) { set(c); cr.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) cr.lineTo(p[0], p[1]); cr.closePath(); cr.fill(); },
    text(s, x, y, size, c, align) {
      set(c); cr.selectFontFace("Sans", Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD); cr.setFontSize(Math.max(8, size));
      const ext = cr.textExtents(s);
      cr.moveTo(align === "center" ? x - ext.width / 2 : x, y); cr.showText(s);
    }
  };
}

// ---- Help --------------------------------------------------------------------------
const HELP = `HOW TO PLAY SONA ARCADE

Seven games in one app, for blind and sighted players. Every game talks, and
its sounds come from the left or the right to show where things are. Use
headphones if you can.

KEYS IN EVERY GAME
Escape or P: pause, with the choice to go back to the menu.
L: look around.   S: score and status.   Q: quests.   R: repeat the last message.
F1: the keys for this game.   F2: speech on or off.   F3: sound effects on or off.
F4: music on or off.   Control Q: quit.

SIGN IN, SAVING AND SCORES
When the app opens, choose your profile, make a new one, or play as a guest.
A profile keeps your settings, your scores and your saved games; a password
is optional. In any game, pause with Escape and choose Save and quit. Next
time, choose the game and then Continue your saved game. Closing the app in
the middle of a game saves it too. The Scoreboard shows the ten best scores in
every game on this computer. Guests' scores are not kept.

SIMPLE KEYS, THE SAME IN EVERY GAME
Arrow keys: move.   Space or Enter: the main action.   Escape or P: pause.
H or F1: the keys for this game.   L: look.   S: score.   Q: quests.
R: repeat the last message.   W: what is around you.
F2 speech, F3 sound effects, F4 music: on or off.   Control Q: quit.

LANTERN KEEP (adventure)
You are Rowan the red panda, ranger of the valley lantern. Find the three crystals in
Mossy Cave, Frost Hall and the Shadow Tower. The valley has six rooms; walk
off the edge of a room to go to the next one.
Arrow keys: walk one step.  Space: swing your staff the way you face.
B: throw a bomb (it opens cracked rock).  W: what is next to you on all four sides.
Full stop: wait one turn.  Monsters move each time you act.
When you walk into a room you hear its name, its exits and what is in it.
Directions are told as steps: "puddle blob 3 right, 2 up".

STARFALL PARTY (party board game)
One to four people play, and the computer plays the rest of the four friends:
Maple the raccoon, Sprout the frog, Tango the parrot and Willow the deer.
Space: roll the dice.  Y or N: answer the shop and the star.
Blue spaces give 3 coins, red spaces take 3. Buy a star for 20 coins when you
reach it. After every round there is a sound game:
  Quick Draw: press Space when the bell rings, not before.
  Echo Notes: play the notes back. Up for high, Down for low.
  Coin Count: count the coins that drop, type the number, press Enter.
  Star Catch: press Left, Up or Right for the side the star twinkles on.
Most stars at the end wins; coins break a tie.

BOULDER PEAK (climbing game)
You are Tuck the pika. Climb five ledges to Dot the baby yak at the top right,
while Rumbold the stone giant rolls boulders down.
Left and Right: walk.  Up and Down: climb a ladder (stand at one first).
Space: jump. A rumble from one side means a boulder is rolling at you; it gets
louder and higher as it nears. Two quick high beeps: jump now!
The soft double ping is the ladder beacon: it comes from the side of the
nearest ladder up. A rising two-note chime means you are at a ladder up.

COMET RUN (speed game)
You are Skye the swift. Race through three zones on a three-lane track.
Left and Right: change lanes.  Up or Space: jump.  Down: duck.
Each thing makes its own sound from its lane before you reach it:
  spikes: two beeps, then a rising zap. Jump!
  low bar: a low buzz, then a falling tone. Duck!
  wall: a heavy thud, then a double thud. Change lanes!
  sparks: a sparkle. Go to their lane to pick them up.
Sparks guard you: if you are hit while you have sparks, you lose the sparks
instead of a life. 50 sparks give an extra life.

MOONBERRY MAZE (maze chase)
You are Kip the hamster. Eat every glowberry in three garden mazes while four
night beetles hunt you: Snip chases you straight on, Clatter tries to get in
front of you, Bumble comes close then wanders off, Whirr turns at random.
Arrow keys: choose your way. Kip keeps going until a hedge stops him.
Space: stop.  W: the open ways.  L: where the berries and beetles are.
Each beetle has its own chirp, from its side; a buzz means one is very close.
At a crossing, soft ticks tell the open ways: left and right from their side,
a high tick for up and a low tick for down. When you stop eating for a while,
a double ping points to the nearest berry. A sunseed makes the beetles sleepy:
walk into a snoring beetle to shoo it home for points.

STACK FALL (falling blocks)
Shapes of four squares fall into a well ten wide. Fill a whole row to clear
it, and clear 100 rows to win. Left and Right move the shape; the click is
lower on the left and higher on the right. Up turns it, B turns it the other
way, Down moves it one step, Space or Enter drops it. The fit helper plays a
soft chime when the shape would fit with no gaps under it, and a bright chime
when dropping it would clear a row. W tells the height of each column. Bea the
beaver builder cheers you on.

MOON TILES (mahjong tile matching)
Mahjong tiles are piled in layers in three gardens. Take away matching pairs
of free tiles: a tile is free when nothing is on top of it and its left or
right side is open. Any flower matches any flower, any season any season.
Left and Right go through the free tiles, Up and Down to the free tiles above
and below. Space or Enter chooses; choose its match to take both away.
W tells which free tiles match. M finds a match for you. U takes back a pair.
When no pair is left, Lotus the crane shuffles the tiles, up to three times.

VOICES AND MUSIC
Each character speaks in its own voice, with its own little sound first:
Rowan, Old Thistle and the three bosses in Lantern Keep; Maple, Sprout, Tango
and Willow in Starfall Party; Tuck, Dot and Rumbold in Boulder Peak; Skye in
Comet Run; and Kip in Moonberry Maze. The music changes for dungeons, boss
fights, sound games and sleepy beetles, and quiet background sounds tell you
where you are. Settings can turn the character voices, the music and the
background sounds on or off.

Each game has "Learn the sounds" on its page, to hear every sound with its
meaning, and three difficulties: Easy, Normal and Hard.

Sona Arcade is free software under the GNU General Public License,
version 3 or later. All characters, places and music are original.`;

// ---- The window ----------------------------------------------------------------------
const KEYMAP = { Left: "left", KP_Left: "left", Right: "right", KP_Right: "right", Up: "up", KP_Up: "up", Down: "down", KP_Down: "down",
  space: "act", Return: "enter", KP_Enter: "enter", b: "alt", y: "yes", n: "no", l: "look", s: "status", w: "around", q: "quests", period: "wait",
  m: "hint", u: "undo" };

class Win {
  constructor(app) {
    this.store = loadStore();
    this.user = null;
    this.settings = fillSettings(freshSettings());
    this.speaker = new Speaker();
    this.audio = new Audio(this.settings);
    this.game = null; this.info = null; this.paused = false;
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 960, default_height: 720 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    this.stack = new Gtk.Stack();
    this.win.add(this.stack);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev));
    this.win.connect("set-focus", (_w, widget) => this.onFocus(widget));
    this.win.connect("delete-event", () => { this.quit(); return false; });
    this.win.connect("focus-out-event", () => { if (this.game && !this.game.over && !this.paused && this.stack.get_visible_child_name() === "play") this.pause(); return false; });
    this.applyStyle();
    this.signInPage();
    this.win.show_all();
    this.last = GLib.get_monotonic_time();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => this.tick());
    this.say("Welcome to " + NAME + ": seven games. Choose who is playing. Use Tab or the arrow keys to move.", true);
  }
  // -- helpers
  say(text, urgent, who) {
    if (!text) return;
    this.lastText = text;
    if (this.status) this.status.set_text(text);
    if (!this.settings.speech) return;
    const c = who && this.settings.voices ? NS.CHARACTERS[who] : null;
    // A character speaks in its own voice, after its own little call.
    if (c) { this.audio.play(c.call, 0, 0.6); this.speaker.say(text, urgent, this.settings.rate * c.rate, c.pitch); }
    else this.speaker.say(text, urgent, this.settings.rate);
  }
  name(widget, name, desc) {
    const acc = widget.get_accessible();
    // Atk.Object's own methods: buttons also have Atk.Action methods with the same names.
    if (acc) { if (name) Atk.Object.prototype.set_name.call(acc, name); if (desc) Atk.Object.prototype.set_description.call(acc, desc); }
    if (desc) widget.set_tooltip_text(desc);
    return widget;
  }
  button(label, fn, desc) {
    const b = Gtk.Button.new_with_mnemonic(label);
    b.connect("clicked", () => { this.audio.play("click", 0, 0.5); fn(); });
    this.name(b, label.replace(/_/g, ""), desc);
    return b;
  }
  label(text, big) {
    const l = new Gtk.Label({ label: text, wrap: true, xalign: 0, selectable: false });
    if (big) l.get_style_context().add_class("title");
    return l;
  }
  page(id, title, widgets, focus) {
    const old = this.stack.get_child_by_name(id);
    if (old) this.stack.remove(old);
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin: 24 });
    box.pack_start(this.label(title, true), false, false, 0);
    for (const w of widgets) box.pack_start(w, false, false, 0);
    const scroll = new Gtk.ScrolledWindow();
    scroll.add(box);
    this.stack.add_named(scroll, id);
    scroll.show_all();
    this.stack.set_visible_child_name(id);
    this.win.set_title(title + " - " + NAME);
    if (focus) focus.grab_focus();
  }
  onFocus(widget) {
    if (!widget || !this.settings.speakMenus || this.stack.get_visible_child_name() === "play") return;
    const acc = widget.get_accessible();
    let text = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (widget instanceof Gtk.CheckButton) text += widget.get_active() ? ", on" : ", off";
    const desc = acc ? Atk.Object.prototype.get_description.call(acc) : "";
    if (desc) text += ". " + desc;
    if (text) this.speaker.say(text, true, this.settings.rate);
  }
  applyStyle() {
    const size = this.settings.large ? 22 : 16;
    const colors = this.settings.contrast ? "window, scrolledwindow, viewport, box { background: #000; color: #fff; } button { background: #000; color: #ff0; border: 3px solid #ff0; } button:focus { background: #ff0; color: #000; }"
      : "button:focus { outline: 3px solid #1c71d8; }";
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } button { padding: 10px; } ${colors}`);
  }
  set(key, value) { this.settings[key] = value; this.persist(); }
  persist() { if (this.user) saveStore(this.store); }
  profile() { return this.user ? this.store.users[this.user] : null; }
  entry(labelText, secret) {
    const box = new Gtk.Box({ spacing: 8 });
    const e = new Gtk.Entry({ visibility: !secret, activates_default: false });
    const l = Gtk.Label.new_with_mnemonic(labelText); l.set_mnemonic_widget(e);
    this.name(e, labelText.replace(/_/g, "").replace(/:$/, ""));
    box.pack_start(l, false, false, 0); box.pack_start(e, true, true, 0);
    return [box, e];
  }
  // -- sign in and profiles
  signInPage() {
    this.game = null;
    this.audio.music("menu");
    const names = Object.keys(this.store.users).sort((a, b) => (b === this.store.last) - (a === this.store.last) || a.localeCompare(b));
    const people = names.map(n => this.button("Play as " + n.replace(/_/g, "__"), () => this.signIn(n), this.store.users[n].salt ? "Has a password" : "No password"));
    const fresh = this.button("_New profile", () => this.newProfilePage(), "Make a profile to save your settings, scores and games");
    this.page("signin", "Who is playing?", [
      this.label(names.length ? "Choose your profile. Your settings, scores and saved games are kept in it." : "Make a profile to save your settings, scores and saved games, or play as a guest."),
      ...people, fresh,
      this.button("Play as a _guest", () => this.useProfile(null), "Nothing is saved"),
      this.button("_Quit", () => this.quit())
    ], people[0] || fresh);
  }
  signIn(name) {
    const u = this.store.users[name];
    if (!u.salt) { this.useProfile(name); return; }
    const [box, e] = this.entry("_Password:", true);
    const ok = this.button("_Sign in", () => {
      if (hashPin(e.get_text(), u.salt) === u.hash) this.useProfile(name);
      else { this.audio.play("no"); this.say("That password is not right. Try again.", true); e.set_text(""); e.grab_focus(); }
    });
    e.connect("activate", () => ok.clicked());
    this.page("password", "Password for " + name, [box, ok, this.button("_Back", () => this.signInPage())], e);
  }
  newProfilePage() {
    const [nb, name] = this.entry("_Name:", false);
    const [pb, pin] = this.entry("_Password (you may leave it empty):", true);
    const [pb2, pin2] = this.entry("_Type the password again:", true);
    const make = this.button("_Make profile", () => {
      const n = name.get_text().trim();
      let err = "";
      if (!n) err = "Type a name.";
      else if (n.length > 30) err = "Use a shorter name, 30 letters or fewer.";
      else if (Object.keys(this.store.users).some(k => k.toLowerCase() === n.toLowerCase())) err = "There is already a profile called " + n + ".";
      else if (pin.get_text() !== pin2.get_text()) err = "The two passwords are not the same.";
      if (err) { this.audio.play("no"); this.say(err, true); return; }
      const salt = pin.get_text() ? GLib.uuid_string_random() : "";
      this.store.users[n] = { salt, hash: salt ? hashPin(pin.get_text(), salt) : "", settings: fillSettings(freshSettings()), scores: {}, saves: {} };
      this.useProfile(n);
      this.say("Profile " + n + " made. Welcome!", true);
    });
    this.page("newprofile", "New profile", [nb, pb, pb2, make, this.button("_Back", () => this.signInPage())], name);
  }
  useProfile(name) {
    this.user = name;
    if (name) {
      const u = this.store.users[name];
      u.settings = fillSettings(u.settings || {}); u.scores = u.scores || {}; u.saves = u.saves || {};
      this.settings = u.settings; this.store.last = name; saveStore(this.store);
    } else this.settings = fillSettings(freshSettings());
    this.audio.settings = this.settings;
    this.audio.refreshMusic();
    this.applyStyle();
    this.menu();
    this.say(name ? "Signed in as " + name + "." : "Playing as a guest. Nothing will be saved.", false);
  }
  best(id) { const p = this.profile(); return p && p.scores[id] && p.scores[id].length ? p.scores[id][0].score : 0; }
  // -- pages
  menu() {
    this.game = null;
    this.audio.music("menu");
    const games = NS.GAMES.map((g, i) => this.button("_" + (i + 1) + " " + g.name, () => this.gamePage(g), g.kind + ". " + g.desc + (this.best(g.id) ? " Your best score " + this.best(g.id) + "." : "") +
      (this.profile() && this.profile().saves[g.id] ? " You have a saved game." : "")));
    this.page("menu", NAME, [
      this.label((this.user ? "Signed in as " + this.user + ". " : "Playing as a guest. ") + "Choose a game. Every game can be played by sound alone or by sight."),
      ...games,
      this.button("Score_board", () => this.scoresPage(), "The best scores in every game on this computer"),
      this.button("_Settings", () => this.settingsPage(), "Every setting: speech, voices, sounds, music, volumes, helpers, difficulty, colors and text size"),
      this.button("_How to play", () => this.helpPage(), "Keys and sounds for all seven games"),
      this.button(this.user ? "Sign _out" : "Sign _in", () => this.signInPage(), this.user ? "Choose another profile" : "Choose or make a profile"),
      this.button("_Quit", () => this.quit(), "Close " + NAME)
    ], games[0]);
  }
  combo(labelText, items, current, onChange) {
    const box = new Gtk.Box({ spacing: 8 });
    const c = new Gtk.ComboBoxText();
    for (const [id, text] of items) c.append(String(id), text);
    c.set_active_id(String(current));
    c.connect("changed", () => { onChange(c.get_active_id()); this.speaker.say(c.get_active_text(), true, this.settings.rate); });
    const l = Gtk.Label.new_with_mnemonic(labelText);
    l.set_mnemonic_widget(c);
    this.name(c, labelText.replace(/_/g, "").replace(/:$/, ""));
    box.pack_start(l, false, false, 0); box.pack_start(c, false, false, 0);
    return box;
  }
  check(label, key, after) {
    const c = Gtk.CheckButton.new_with_mnemonic(label);
    c.set_active(!!this.settings[key]);
    this.name(c, label.replace(/_/g, ""));
    c.connect("toggled", () => { this.set(key, c.get_active()); if (after) after(); this.speaker.say(label.replace(/_/g, "") + (c.get_active() ? ", on" : ", off"), true, this.settings.rate); });
    return c;
  }
  gamePage(info) {
    this.info = info;
    this.audio.music("menu");
    const play = this.button("_Play a new game", () => this.start(), "Start " + info.name);
    const saved = this.profile() && this.profile().saves[info.id];
    const cont = saved ? this.button("_Continue your saved game", () => this.start(saved), "Carry on where you saved") : null;
    const extra = [];
    if (info.id === "party") {
      extra.push(this.combo("_People playing:", [[1, "1 person"], [2, "2 people"], [3, "3 people"], [4, "4 people"]], this.settings.humans, v => this.set("humans", Number(v))));
      extra.push(this.combo("_Board:", [[0, "Moonlit Garden"], [1, "Frosty Pier: icy spaces slide you on"], [2, "Ember Picnic: steam vents"]], this.settings.board, v => this.set("board", Number(v))));
      extra.push(this.combo("_Rounds:", [[5, "5 rounds, short"], [10, "10 rounds"], [15, "15 rounds, long"]], this.settings.rounds, v => this.set("rounds", Number(v))));
    }
    if (info.id === "keep") extra.push(this.check("_Easy aim: the staff turns to a monster next to you", "easyAim"));
    if (info.id === "peak") extra.push(this.check("Ladder _beacon: a soft ping from the nearest ladder up", "peakBeacon"));
    if (info.id === "maze") extra.push(this.check("Berry _beacon: a soft ping toward the nearest berry", "mazeBeacon"));
    if (info.id === "stack") extra.push(this.check("_Fit helper: a chime when the shape fits snugly or clears a row", "fitHelp"));
    this.page("game", info.name, [
      this.label(info.kind + ". " + info.desc),
      this.label("Keys: " + info.keys),
      ...(cont ? [cont] : []),
      play,
      this.combo("_Difficulty:", [["Easy", "Easy"], ["Normal", "Normal"], ["Hard", "Hard"]], this.settings.difficulty, v => this.set("difficulty", v)),
      ...extra,
      this.button("_Learn the sounds", () => this.soundsPage(info), "Hear each sound in this game and what it means"),
      this.button("Score_board", () => this.scoresPage(info), "Best scores in " + info.name),
      this.button("_Back", () => this.menu(), "Back to the list of games")
    ], cont || play);
  }
  soundsPage(info) {
    const list = NS.SOUND_GUIDE[info.id].map(([snd, meaning]) => this.button(meaning, () => { this.audio.play(snd); }, "Plays the sound"));
    this.page("sounds", "Sounds of " + info.name, [this.label("Press a button to hear its sound."), ...list, this.button("_Back", () => this.gamePage(info))], list[0]);
  }
  scale(labelText, key, after) {
    const sc = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 100, 5);
    sc.set_value(this.settings[key]);
    this.name(sc, labelText.replace(/_/g, "").replace(/:$/, ""));
    sc.connect("value-changed", () => { this.set(key, Math.round(sc.get_value())); if (after) after(); });
    const box = new Gtk.Box({ spacing: 8 });
    const l = Gtk.Label.new_with_mnemonic(labelText); l.set_mnemonic_widget(sc);
    box.pack_start(l, false, false, 0); box.pack_start(sc, true, true, 0);
    return box;
  }
  settingsPage() {
    const s = this.settings;
    const back = this.button("_Back", () => this.menu());
    const reset = this.button("_Reset every setting to normal", () => {
      for (const k in DEFAULTS) s[k] = DEFAULTS[k];
      fillSettings(s); this.persist(); this.applyStyle(); this.audio.refreshMusic(); this.settingsPage(); this.say("Every setting is back to normal.", true);
    });
    this.page("settings", "Settings" + (this.user ? " for " + this.user : ""), [
      this.label(this.user ? "Changes are saved in your profile right away." : "You are a guest: these settings last until you close the app."),
      this.label("Speech", true),
      this.check("_Speak game messages", "speech", () => { if (!s.speech) this.speaker.stop(); }),
      this.check("_Character voices: each character speaks in its own voice", "voices"),
      this.combo("Speech s_peed:", [[140, "Slow"], [175, "Normal"], [215, "Fast"], [260, "Very fast"]], s.rate, v => this.set("rate", Number(v))),
      this.check("Speak _menu buttons as you move (turn off if your screen reader reads them)", "speakMenus"),
      this.label("Sound", true),
      this.check("Sound _effects", "sounds"),
      this.scale("_Effects volume:", "effectsVolume", () => this.audio.play("click")),
      this.check("M_usic", "music", () => this.audio.refreshMusic()),
      this.scale("Music _volume:", "musicVolume", () => this.audio.musicVolume()),
      this.check("_Background sounds: birds, wind, drips and crickets", "ambient"),
      this.scale("Back_ground volume:", "ambientVolume", () => this.audio.play("amb_bird")),
      this.label("Playing", true),
      this.combo("_Difficulty:", [["Easy", "Easy"], ["Normal", "Normal"], ["Hard", "Hard"]], s.difficulty, v => this.set("difficulty", v)),
      this.check("Lantern Keep: easy _aim", "easyAim"),
      this.check("Boulder Peak: ladder _beacon", "peakBeacon"),
      this.check("Moonberry Maze: be_rry beacon", "mazeBeacon"),
      this.check("Stack Fall: _fit helper", "fitHelp"),
      this.combo("Starfall Party: _people playing:", [[1, "1 person"], [2, "2 people"], [3, "3 people"], [4, "4 people"]], s.humans, v => this.set("humans", Number(v))),
      this.combo("Starfall Party: _board:", [[0, "Moonlit Garden"], [1, "Frosty Pier"], [2, "Ember Picnic"]], s.board, v => this.set("board", Number(v))),
      this.combo("Starfall Party: _rounds:", [[5, "5 rounds"], [10, "10 rounds"], [15, "15 rounds"]], s.rounds, v => this.set("rounds", Number(v))),
      this.label("Look", true),
      this.check("_High contrast", "contrast", () => this.applyStyle()),
      this.check("_Large text", "large", () => this.applyStyle()),
      reset, back
    ], back);
  }
  scoresPage(only) {
    const lines = [];
    for (const g of NS.GAMES) {
      if (only && g.id !== only.id) continue;
      const all = [];
      for (const [n, u] of Object.entries(this.store.users)) for (const sc of (u.scores && u.scores[g.id]) || []) all.push(Object.assign({ who: n }, sc));
      all.sort((a, b) => b.score - a.score);
      lines.push(g.name.toUpperCase());
      if (!all.length) lines.push("No scores yet.");
      all.slice(0, 10).forEach((sc, k) => lines.push((k + 1) + ". " + sc.who + ": " + sc.score + (sc.won ? ", won" : "") + ", " + sc.date));
      lines.push("");
    }
    if (!this.user) lines.push("You are a guest, so your scores are not kept. Sign in to put them on the scoreboard.");
    const view = new Gtk.TextView({ editable: false, cursor_visible: true, wrap_mode: Gtk.WrapMode.WORD });
    view.get_buffer().set_text(lines.join("\n"), -1);
    this.name(view, "Scoreboard");
    const back = this.button("_Back", () => only ? this.gamePage(only) : this.menu());
    this.page("scores", only ? "Scoreboard: " + only.name : "Scoreboard", [view, back], view);
  }
  helpPage() {
    const view = new Gtk.TextView({ editable: false, cursor_visible: true, wrap_mode: Gtk.WrapMode.WORD });
    view.get_buffer().set_text(HELP, -1);
    this.name(view, "How to play");
    const back = this.button("_Back", () => this.menu());
    this.page("help", "How to play", [view, back], view);
  }
  // -- playing
  start(saved) {
    const info = this.info, s = this.settings;
    const opts = { seed: Date.now() % 1000000, difficulty: s.difficulty, humans: s.humans, rounds: s.rounds, board: s.board, easyAim: s.easyAim,
      beacon: info.id === "peak" ? s.peakBeacon : s.mazeBeacon, fitHelp: s.fitHelp, ambient: s.ambient };
    this.game = null;
    if (saved) { try { this.game = NS.loadGame(info, opts, saved); } catch (e) { log(e); this.game = null; } }
    if (!this.game) this.game = info.make(opts);
    if (this.profile()) { delete this.profile().saves[info.id]; this.persist(); }
    this.paused = false;
    this.area = new Gtk.DrawingArea({ can_focus: true, hexpand: true, vexpand: true });
    this.name(this.area, info.name, "Game screen. Press H for the keys.");
    this.area.connect("draw", (_a, cr) => {
      try { NS.drawGame(this.game, cairoPen(cr), this.area.get_allocated_width(), this.area.get_allocated_height(), this.settings.contrast); }
      catch (e) { log(e); }
      cr.$dispose();
      return true;
    });
    this.status = new Gtk.Label({ label: "", wrap: true, xalign: 0 });
    this.name(this.status, "Last message");
    const old = this.stack.get_child_by_name("play");
    if (old) this.stack.remove(old);
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    box.pack_start(this.area, true, true, 0);
    box.pack_start(this.status, false, false, 6);
    this.stack.add_named(box, "play");
    box.show_all();
    this.stack.set_visible_child_name("play");
    this.win.set_title(info.name + " - " + NAME);
    this.area.grab_focus();
    this.audio.music(this.game.song || info.id);
    if (!saved) { this.say(this.game.intro(), true); this.game.song = this.game.song || info.id; }
    this.flush();
    this.last = GLib.get_monotonic_time();
  }
  flush() {
    if (!this.game) return;
    for (const e of this.game.take()) {
      if (e.s) this.audio.play(e.s, e.pan, e.vol);
      if (e.say) this.say(e.say, e.urgent, e.who);
      if (e.music) this.audio.music(e.music);
    }
  }
  tick() {
    const now = GLib.get_monotonic_time(), dt = Math.min(0.1, (now - this.last) / 1e6);
    this.last = now;
    if (this.game && !this.paused && this.stack.get_visible_child_name() === "play") {
      this.game.tick(dt);
      this.flush();
      this.area.queue_draw();
      if (this.game.over && !this.overShown) { this.overShown = true; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2500, () => { this.overPage(); return false; }); }
    }
    return true;
  }
  overPage() {
    const g = this.game, id = this.info.id;
    let text = (g.won ? "You won! " : "Game over. ") + "Score " + g.score + ".";
    const p = this.profile();
    if (p) {
      const old = this.best(id);
      const list = p.scores[id] = p.scores[id] || [];
      const d = GLib.DateTime.new_now_local();
      list.push({ score: g.score, won: !!g.won, date: d.format("%e %B %Y").trim() });
      list.sort((a, b) => b.score - a.score); list.splice(10);
      delete p.saves[id];
      this.persist();
      text += g.score > old ? " A new best score for you!" : old ? " Your best is " + old + "." : "";
    } else text += " Sign in to keep your scores on the scoreboard.";
    this.overShown = false;
    this.game = null;
    const again = this.button("Play _again", () => this.start());
    this.audio.music("menu");
    this.page("over", this.info.name, [this.label(text), again, this.button("Score_board", () => this.scoresPage(this.info)), this.button("_Back to the menu", () => this.menu())], again);
    this.say(text, false);
  }
  pause() {
    this.paused = true;
    this.audio.play("pause");
    this.speaker.stop();
    const resume = this.button("_Resume", () => this.resume());
    this.page("pause", "Paused", [resume,
      this.button("_Save and quit to the menu", () => this.saveAndQuit(), "Continue this game later from its page"),
      this.button("_Keys for this game", () => this.say(this.info.keys, true)),
      this.button("_Settings", () => this.settingsPage()),
      this.button("_Quit to the menu without saving", () => { this.game = null; this.menu(); })], resume);
    this.say("Paused. Resume, save and quit, keys, settings, or quit without saving.", true);
  }
  saveAndQuit() {
    const p = this.profile();
    if (!p) { this.audio.play("no"); this.say("Guests cannot save. Sign in to save your games.", true); return; }
    if (!NS.canSave(this.game)) { this.audio.play("no"); this.say("You can save this game between turns. Resume and try again after this turn.", true); return; }
    p.saves[this.info.id] = NS.saveGame(this.game);
    this.persist();
    this.game = null;
    this.audio.play("yes");
    this.menu();
    this.say("Saved. Choose " + this.info.name + " and Continue to carry on.", true);
  }
  resume() {
    if (!this.game) { this.menu(); return; }
    this.paused = false;
    this.stack.set_visible_child_name("play");
    this.win.set_title(this.info.name + " - " + NAME);
    this.area.grab_focus();
    this.audio.play("resume");
    this.last = GLib.get_monotonic_time();
    this.say("Playing.", true);
  }
  onKey(ev) {
    const [, keyval] = ev.get_keyval();
    const [, state] = ev.get_state();
    const name = Gdk.keyval_name(keyval);
    if ((state & Gdk.ModifierType.CONTROL_MASK) && (name === "q" || name === "Q")) { this.quit(); return true; }
    if (name === "F2") { this.set("speech", !this.settings.speech); this.speaker.stop(); this.speaker.say("Speech " + (this.settings.speech ? "on" : "off"), true, this.settings.rate); return true; }
    if (name === "F3") { this.set("sounds", !this.settings.sounds); this.say("Sound effects " + (this.settings.sounds ? "on" : "off"), true); return true; }
    if (name === "F4") { this.set("music", !this.settings.music); this.audio.refreshMusic(); this.say("Music " + (this.settings.music ? "on" : "off"), true); return true; }
    const playing = this.game && !this.paused && this.stack.get_visible_child_name() === "play";
    if (!playing) {
      if (name === "Escape") {
        const page = this.stack.get_visible_child_name();
        if (page === "pause") this.resume();
        else if (page === "sounds") this.gamePage(this.info);
        else if (page === "password" || page === "newprofile") this.signInPage();
        else if (page !== "menu" && page !== "play" && page !== "signin") this.menu();
        return true;
      }
      return false;
    }
    if (this.game.over) return true;
    if (name === "Escape" || name === "p" || name === "P") { this.pause(); return true; }
    if (name === "F1" || name === "h" || name === "H") { this.say(this.info.keys + " In every game: Escape pauses, R repeats, H tells these keys.", true); return true; }
    if (name === "r" || name === "R") { this.say(this.lastText || "", true); return true; }
    let action = KEYMAP[name] || KEYMAP[name.toLowerCase()];
    if (/^(KP_)?[0-9]$/.test(name)) action = "d" + name.slice(-1);
    // Enter does the main action, like Space (but types the answer in Coin Count).
    if (action === "enter" && !(this.info.id === "party" && this.game.mini && this.game.mini.kind === "count")) action = "act";
    if (!action) return false;
    this.game.press(action);
    this.flush();
    this.area.queue_draw();
    return true;
  }
  quit() {
    // Closing in the middle of a game saves it, for a signed-in player.
    if (this.game && this.profile() && NS.canSave(this.game)) { this.profile().saves[this.info.id] = NS.saveGame(this.game); }
    this.persist();
    this.audio.stopAll();
    this.speaker.close();
    this.win.get_application().quit();
  }
}

// A self-test for hidden screens: SONA_ARCADE_SELFTEST=<folder> plays each game
// a little, saves a picture of it in the folder, and quits.
function selfTest(w, dir) {
  const plans = { keep: ["up", "up", "left", "act", "look", "around", "quests", "alt"], party: ["act"], peak: ["right", "right", "act", "look"], comet: ["left", "act", "down", "look"], maze: ["left", "up", "around", "look", "quests", "right"],
    stack: ["left", "up", "look", "around", "act", "right", "act"], tiles: ["right", "right", "act", "down", "hint", "act", "act", "undo", "look"] };
  // Make a profile, change a setting, and save and continue a game.
  w.newProfilePage();
  w.store.users.Tester = { salt: "", hash: "", settings: fillSettings(freshSettings()), scores: {}, saves: {} };
  w.useProfile("Tester");
  w.set("effectsVolume", 70); w.settingsPage();
  if (loadStore().users.Tester.settings.effectsVolume !== 70) print("SELFTEST FAIL settings not saved");
  let i = 0;
  const next = () => {
    if (i >= NS.GAMES.length) { w.scoresPage(); w.settingsPage(); w.helpPage(); w.signInPage(); w.menu(); print("SELFTEST OK " + NS.GAMES.length + " games"); w.quit(); return false; }
    const info = NS.GAMES[i++];
    w.gamePage(info); w.soundsPage(info); w.gamePage(info); w.start();
    for (const a of plans[info.id]) { w.game.press(a); for (let k = 0; k < 20; k++) w.game.tick(0.05); w.flush(); }
    for (let k = 0; k < 60; k++) { w.game.tick(0.05); w.flush(); }
    const surf = new Cairo.ImageSurface(Cairo.Format.RGB24, 960, 640), cr = new Cairo.Context(surf);
    NS.drawGame(w.game, cairoPen(cr), 960, 640, i % 2 === 0);
    surf.writeToPNG(GLib.build_filenamev([dir, info.id + ".png"]));
    cr.$dispose();
    w.pause(); w.resume();
    if (info.id !== "party") {
      w.pause(); w.saveAndQuit();
      if (!loadStore().users.Tester.saves[info.id]) print("SELFTEST FAIL no save for " + info.id);
      w.gamePage(info); w.start(loadStore().users.Tester.saves[info.id]);
      if (!w.game) print("SELFTEST FAIL continue " + info.id);
    }
    w.game.over = true; w.game.won = false; w.overPage();
    if (!loadStore().users.Tester.scores[info.id]) print("SELFTEST FAIL no score for " + info.id);
    print("played " + info.name + ": " + w.lastText.slice(0, 80));
    return true;
  };
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, next);
}

const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let mainWin = null;
app.connect("activate", () => {
  if (mainWin) { mainWin.win.present(); return; }
  mainWin = new Win(app);
  if (GLib.getenv("SONA_ARCADE_SELFTEST")) selfTest(mainWin, GLib.getenv("SONA_ARCADE_SELFTEST"));
});
app.run([System.programInvocationName].concat(ARGV));
