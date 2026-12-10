// SPDX-License-Identifier: GPL-3.0-or-later
// Sona Arcade: every sound effect and every tune, made from simple waves.
// No recordings: the music was written for this app. Copyright (C) 2026 carol.
// makeSound(name) and makeMusic(name) give a Float32Array of samples, mono,
// at SOUND_RATE. The Linux app saves them as WAV files; the web app plays them
// with Web Audio. Panning (left and right) is done when a sound is played.
"use strict";

var SOUND_RATE = 22050;

var synth = (function () {
  const R = SOUND_RATE;
  function tone(freq, dur, vol, kind, decay, fEnd, attack) {
    vol = vol === undefined ? 0.4 : vol; kind = kind || "sine"; decay = decay === undefined ? 6 : decay; attack = attack || 0.006;
    const n = Math.floor(R * dur), out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R, f = fEnd === undefined || fEnd === null ? freq : freq + (fEnd - freq) * i / n;
      ph += 2 * Math.PI * f / R;
      let s;
      if (kind === "square") s = Math.sin(ph) >= 0 ? 0.5 : -0.5;
      else if (kind === "tri") s = 2 / Math.PI * Math.asin(Math.sin(ph));
      else if (kind === "saw") s = ((ph / (2 * Math.PI)) % 1) * 2 - 1;
      else s = Math.sin(ph) + 0.2 * Math.sin(2 * ph);
      const env = Math.min(1, t / attack) * Math.exp(-t * decay) * Math.min(1, (dur - t) * 60);
      out[i] = s * env * vol;
    }
    return out;
  }
  function noise(dur, vol, decay, smooth, swell, seed) {
    vol = vol === undefined ? 0.4 : vol; decay = decay === undefined ? 20 : decay; smooth = smooth || 1;
    let a = seed || 7;
    const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x3fffffff - 1; };
    const n = Math.floor(R * dur), out = new Float32Array(n), raw = new Float32Array(n);
    for (let i = 0; i < n; i++) raw[i] = rnd();
    let acc = 0;
    for (let i = 0; i < n; i++) {
      let v = raw[i];
      if (smooth > 1) { acc += raw[i]; if (i >= smooth) acc -= raw[i - smooth]; v = acc / smooth * 1.8; }
      const t = i / R, env = swell ? Math.sin(Math.PI * t / dur) : Math.exp(-t * decay);
      out[i] = v * env * vol;
    }
    return out;
  }
  function mix(parts) {
    let end = 0;
    for (const [off, s] of parts) end = Math.max(end, Math.floor(off * R) + s.length);
    const buf = new Float32Array(end);
    for (const [off, s] of parts) { const o = Math.floor(off * R); for (let i = 0; i < s.length; i++) buf[o + i] += s[i]; }
    return buf;
  }
  function arp(freqs, gap, dur, vol, kind, decay) { return mix(freqs.map((f, i) => [i * gap, tone(f, dur, vol, kind, decay)])); }
  return { tone, noise, mix, arp };
})();

var NOTE = function (name) {
  // "C4", "F#5", "Bb3" -> frequency
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) return 0;
  const base = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * Math.pow(2, (base + (Number(m[3]) - 4) * 12) / 12);
};

var SOUND_DEFS = (function () {
  const { tone: t, noise: nz, mix: m, arp } = synth;
  const d = {};
  // Menus and general
  d.click = () => m([[0, nz(0.02, 0.4, 120)], [0, t(1200, 0.03, 0.2, "sine", 80)]]);
  d.menu = () => arp([523, 659, 784], 0.07, 0.18, 0.25, "tri", 9);
  d.pause = () => m([[0, t(880, 0.1, 0.25, "sine", 15)], [0.1, t(660, 0.15, 0.25, "sine", 12)]]);
  d.resume = () => m([[0, t(660, 0.1, 0.25, "sine", 15)], [0.1, t(880, 0.15, 0.25, "sine", 12)]]);
  d.go = () => m([[0, t(784, 0.12, 0.3, "square", 10)], [0.15, t(1568, 0.3, 0.3, "square", 6)]]);
  d.level = () => arp([392, 523, 659, 784, 659, 784], 0.1, 0.25, 0.25, "square", 8);
  d.win = () => m([...[523, 659, 784, 1047, 784, 1047, 1319].map((f, i) => [i * 0.12, t(f, 0.4, 0.28, "tri", 4)]), [0.9, t(1568, 1.0, 0.25, "tri", 2)], [0.9, t(1047, 1.0, 0.2, "tri", 2)]]);
  d.gameover = () => arp([392, 330, 262, 196], 0.35, 0.5, 0.3, "tri", 3);
  d.bump = () => m([[0, t(90, 0.15, 0.5, "square", 20, 60)], [0, nz(0.08, 0.3, 40, 4)]]);
  d.jump = () => t(300, 0.22, 0.3, "square", 6, 950);
  d.land = () => m([[0, nz(0.07, 0.4, 60, 6)], [0, t(130, 0.09, 0.3, "sine", 30)]]);
  d.gem = () => m([[0, t(1319, 0.06, 0.3, "sine", 20)], [0.05, t(1760, 0.14, 0.3, "sine", 12)], [0.1, t(2637, 0.2, 0.15, "sine", 10)]]);
  d.crash = () => m([[0, t(220, 0.4, 0.35, "square", 5, 70)], [0, nz(0.3, 0.5, 12, 2)]]);
  d.respawn = () => m([[0, t(523, 0.5, 0.2, "sine", 4)], [0, t(659, 0.5, 0.2, "sine", 4)], [0, t(784, 0.5, 0.2, "sine", 4)]]);
  d.yes = () => arp([784, 1047], 0.08, 0.15, 0.3, "tri", 12);
  d.no = () => arp([330, 262], 0.1, 0.18, 0.3, "tri", 10);
  d.buzz = () => t(110, 0.4, 0.35, "saw", 4);
  d.tick = () => t(1200, 0.04, 0.2, "square", 40);
  // Lantern Keep
  d.room = () => m([[0, nz(0.25, 0.25, 0, 30, true)], [0.05, t(660, 0.25, 0.15, "sine", 8, 880)]]);
  d.door = () => m([[0, nz(0.18, 0.4, 14, 8)], [0, t(160, 0.2, 0.25, "tri", 12, 120)]]);
  d.step = () => m([[0, nz(0.05, 0.35, 70, 5)], [0, t(180, 0.05, 0.2, "tri", 40)]]);
  d.step_grass = () => nz(0.07, 0.35, 45, 2, false, 3);
  d.step_stone = () => m([[0, nz(0.04, 0.35, 90, 3)], [0, t(420, 0.05, 0.18, "tri", 50)]]);
  d.edge = () => t(520, 0.08, 0.2, "sine", 20, 700);
  d.bump_monster = () => m([[0, t(150, 0.12, 0.4, "square", 18)], [0.05, t(300, 0.08, 0.2, "square", 25)]]);
  d.splash = () => m([[0, nz(0.3, 0.45, 10, 3)], [0, t(500, 0.2, 0.15, "sine", 10, 200)]]);
  d.locked = () => m([[0, t(220, 0.09, 0.3, "square", 25)], [0.1, t(196, 0.14, 0.3, "square", 20)]]);
  d.unlock = () => m([[0, nz(0.05, 0.4, 60, 2)], [0.06, t(988, 0.08, 0.3, "tri", 20)], [0.14, t(1319, 0.2, 0.3, "tri", 10)]]);
  d.gate = () => m([[0, nz(1.0, 0.3, 0, 40, true)], ...[523, 659, 784, 1047, 1319].map((f, i) => [i * 0.12, t(f, 0.5, 0.2, "sine", 4)])]);
  d.talk = () => arp([392, 440, 392, 494], 0.06, 0.07, 0.25, "square", 30);
  d.key = () => arp([1175, 1568, 2349], 0.06, 0.2, 0.25, "sine", 10);
  d.item = () => arp([659, 784, 988, 1319], 0.07, 0.22, 0.25, "tri", 8);
  d.heart = () => arp([523, 784, 1047], 0.08, 0.3, 0.25, "sine", 6);
  d.heart_container = () => arp([523, 659, 784, 1047, 1319, 1568], 0.09, 0.4, 0.22, "sine", 4);
  d.crystal = () => m([...[784, 988, 1175, 1568, 1976, 2349].map((f, i) => [i * 0.1, t(f, 0.8, 0.18, "sine", 3)]), [0.6, t(392, 1.2, 0.2, "tri", 2)]]);
  d.swing = () => nz(0.14, 0.35, 0, 4, true, 9);
  d.hit = () => m([[0, nz(0.08, 0.45, 30, 2)], [0, t(600, 0.1, 0.3, "square", 25, 300)]]);
  d.boss_hit = () => m([[0, nz(0.12, 0.5, 20, 2)], [0, t(200, 0.25, 0.4, "square", 10, 90)]]);
  d.defeat = () => m([[0, nz(0.25, 0.35, 12, 3)], [0, t(900, 0.25, 0.2, "tri", 8, 200)]]);
  d.boss_down = () => m([[0, nz(1.2, 0.5, 2.5, 30)], ...[196, 262, 330, 392, 523].map((f, i) => [0.3 + i * 0.12, t(f, 0.6, 0.22, "tri", 4)])]);
  d.bomb = () => m([[0, t(900, 0.3, 0.15, "square", 2, 1200)], [0.3, nz(0.9, 0.8, 4, 25)], [0.3, t(70, 0.5, 0.5, "sine", 5, 40)]]);
  d.secret = () => arp([784, 740, 622, 440, 415, 659, 831, 1047], 0.09, 0.2, 0.2, "square", 10);
  d.ouch = () => m([[0, t(440, 0.25, 0.35, "square", 8, 180)], [0, nz(0.1, 0.3, 30, 2)]]);
  d.growl_s = () => m([[0, t(180, 0.18, 0.3, "sine", 6, 260)], [0.08, t(260, 0.12, 0.2, "sine", 10, 180)]]);
  d.growl_v = () => m([[0, t(2400, 0.05, 0.2, "square", 30, 1800)], [0.07, t(2600, 0.05, 0.2, "square", 30, 2000)]]);
  d.growl_g = () => m([[0, t(110, 0.25, 0.35, "saw", 6, 90)], [0, nz(0.25, 0.15, 8, 6)]]);
  d.growl_boss = () => m([[0, t(70, 0.5, 0.45, "saw", 3, 55)], [0, nz(0.5, 0.25, 4, 10)]]);
  d.summon = () => m([[0, t(300, 0.4, 0.25, "tri", 4, 900)], [0.2, nz(0.3, 0.2, 10, 3)]]);
  d.fall = () => arp([523, 494, 466, 440, 392], 0.15, 0.3, 0.28, "tri", 5);
  // Starfall Party
  d.turn = () => arp([659, 880], 0.08, 0.18, 0.25, "tri", 10);
  d.dice = () => m([0, 0.06, 0.13, 0.21, 0.3].map((o, i) => [o, nz(0.04, 0.45, 80, 2, false, 11 + i)]).concat([[0.36, t(880, 0.12, 0.25, "tri", 15)]]));
  for (let i = 0; i <= 12; i++) d["hop_" + i] = () => t(392 * Math.pow(2, (12 - i) / 12), 0.08, 0.28, "tri", 20);
  d.coins = () => arp([1319, 1760, 1319, 1760], 0.06, 0.1, 0.22, "square", 20);
  d.lose_coins = () => arp([880, 740, 587], 0.08, 0.15, 0.25, "square", 14);
  d.star_here = () => arp([1047, 1319, 1568, 2093], 0.05, 0.35, 0.2, "sine", 5);
  d.star_get = () => m([...[784, 988, 1175, 1568].map((f, i) => [i * 0.1, t(f, 0.5, 0.22, "square", 5)]), [0.45, t(2093, 0.9, 0.2, "sine", 2)]]);
  d.buy = () => arp([988, 1319], 0.07, 0.15, 0.25, "square", 14);
  d.shop = () => arp([659, 784, 659], 0.08, 0.12, 0.22, "tri", 14);
  d.lucky = () => arp([784, 988, 1175, 1568], 0.06, 0.25, 0.22, "sine", 8);
  d.unlucky = () => m([[0, t(330, 0.5, 0.25, "saw", 3, 200)], [0.1, t(311, 0.4, 0.2, "saw", 3, 190)]]);
  d.minigame = () => arp([523, 659, 784, 1047, 784, 1047], 0.08, 0.2, 0.25, "square", 9);
  d.ready_go = () => t(440, 0.15, 0.2, "sine", 10);
  d.bell = () => m([[0, t(1568, 0.8, 0.35, "sine", 4)], [0, t(2349, 0.6, 0.15, "sine", 6)]]);
  d.note_high = () => t(988, 0.3, 0.3, "tri", 6);
  d.note_low = () => t(330, 0.3, 0.35, "tri", 6);
  d.your_turn = () => arp([523, 784], 0.07, 0.12, 0.22, "square", 15);
  d.coin_drop = () => m([[0, t(2637, 0.05, 0.25, "square", 40)], [0.03, t(3136, 0.08, 0.2, "square", 30)]]);
  d.twinkle = () => arp([2093, 2637, 3136, 2637, 3136], 0.05, 0.12, 0.18, "sine", 12);
  d.catch = () => arp([1319, 1976], 0.05, 0.12, 0.25, "square", 14);
  d.miss = () => t(220, 0.15, 0.25, "tri", 12, 160);
  d.win_small = () => arp([784, 988, 1175, 1568], 0.08, 0.25, 0.22, "square", 8);
  d.lose_small = () => arp([494, 440, 392], 0.1, 0.2, 0.22, "tri", 8);
  d.last_round = () => m([0, 0.2, 0.4].map(o => [o, t(988, 0.15, 0.3, "square", 10)]));
  // Boulder Peak
  for (let f = 0; f < 5; f++) d["step_" + f] = () => m([[0, t(330 * Math.pow(2, f * 3 / 12), 0.07, 0.3, "tri", 35, 330 * Math.pow(2, f * 3 / 12) * 0.8)], [0, nz(0.025, 0.18, 120, 3)]]);
  for (let r = 0; r <= 14; r++) d["climb_" + r] = () => m([[0, t(420 * Math.pow(2, r * 2 / 12), 0.09, 0.3, "tri", 25)], [0, nz(0.03, 0.15, 100, 2)]]);
  d.ledge = () => arp([523, 784], 0.1, 0.2, 0.3, "tri", 9);
  d.no_ladder = () => m([[0, t(220, 0.09, 0.25, "square", 25)], [0.1, t(196, 0.12, 0.25, "square", 20)]]);
  d.ladder_up = () => m([[0, t(523, 0.12, 0.3, "sine", 12)], [0.1, t(784, 0.2, 0.3, "sine", 9)]]);
  d.ladder_down = () => m([[0, t(784, 0.12, 0.3, "sine", 12)], [0.1, t(523, 0.2, 0.3, "sine", 9)]]);
  d.ladder_both = () => arp([523, 784, 523], 0.09, 0.15, 0.3, "sine", 12);
  d.rescue = () => arp([659, 784, 1047, 1319, 1568, 2093], 0.1, 0.45, 0.25, "tri", 4);
  d.bonus_low = () => m([[0, t(988, 0.12, 0.3, "square", 10)], [0.18, t(988, 0.12, 0.3, "square", 10)]]);
  d.throw = () => m([[0, t(120, 0.3, 0.4, "saw", 5, 80)], [0.05, nz(0.3, 0.3, 8, 10)]]);
  d.beacon = () => m([[0, t(660, 0.09, 0.3, "sine", 18)], [0.1, t(880, 0.09, 0.3, "sine", 18)]]);
  d.beacon_here = () => t(990, 0.15, 0.25, "sine", 10);
  d.thud = () => m([[0, nz(0.1, 0.5, 30, 6)], [0, t(220, 0.18, 0.35, "sine", 14, 90)]]);
  d.tumble = () => m([0, 1, 2, 3, 4].map(i => [i * 0.07, t(900 - i * 120, 0.05, 0.25, "tri", 30)]));
  d.over = () => arp([1047, 1568], 0.07, 0.15, 0.3, "square", 12);
  d.jump_now = () => m([[0, t(1760, 0.05, 0.35, "square", 30)], [0.06, t(2349, 0.08, 0.35, "square", 25)]]);
  for (let k = 1; k <= 6; k++) d["rumble_" + k] = () => m([[0, nz(0.12, 0.5, 18, 12, false, 20 + k)], [0, t(1500 - (k - 1) * 170, 0.07, 0.15, "tri", 25)]]);
  // Comet Run
  d.zone = () => arp([523, 784, 1047, 1568], 0.08, 0.25, 0.25, "square", 8);
  d.swish = () => nz(0.12, 0.35, 0, 3, true, 5);
  d.duck = () => t(500, 0.15, 0.25, "square", 10, 200);
  d.run = () => nz(0.03, 0.3, 100, 3, false, 4);
  d.warn_spark = () => arp([1760, 2637], 0.04, 0.08, 0.18, "sine", 20);
  d.warn_spike = () => m([[0, t(1400, 0.05, 0.3, "square", 30)], [0.07, t(1400, 0.05, 0.3, "square", 30)]]);
  d.warn_bar = () => t(260, 0.25, 0.35, "saw", 6);
  d.warn_wall = () => m([[0, t(120, 0.22, 0.45, "square", 8)], [0, nz(0.12, 0.3, 20, 6)]]);
  d.warn_spring = () => t(400, 0.2, 0.3, "sine", 6, 1200);
  d.now_spike = () => t(1800, 0.12, 0.35, "square", 10, 2400);
  d.now_bar = () => t(300, 0.14, 0.4, "square", 10, 150);
  d.now_spring = () => t(600, 0.12, 0.3, "sine", 8, 1400);
  d.now_wall = () => m([[0, t(150, 0.1, 0.45, "square", 15)], [0.11, t(150, 0.1, 0.45, "square", 15)]]);
  d.spark = () => m([[0, t(1976, 0.05, 0.25, "sine", 20)], [0.04, t(2637, 0.12, 0.22, "sine", 14)]]);
  d.extra_life = () => arp([659, 784, 1319, 1047, 1175, 1568], 0.08, 0.2, 0.25, "square", 10);
  d.spring = () => t(300, 0.4, 0.35, "sine", 4, 1600);
  d.cleared = () => t(880, 0.08, 0.2, "tri", 20);
  d.cleared_low = () => t(440, 0.08, 0.2, "tri", 20);
  d.lose_sparks = () => m([...[2637, 2349, 1976, 1760, 1568, 1319].map((f, i) => [i * 0.04, t(f, 0.12, 0.2, "sine", 15)]), [0, nz(0.2, 0.3, 15, 2)]]);
  d.zone_clear = () => m([...[523, 659, 784, 1047, 1319].map((f, i) => [i * 0.1, t(f, 0.4, 0.22, "square", 6)]), [0.5, t(1568, 0.8, 0.2, "tri", 2)]]);
  // Moonberry Maze
  d.maze_berry = () => m([[0, t(1568, 0.04, 0.22, "sine", 40)], [0.02, nz(0.02, 0.15, 150, 2, false, 31)]]);
  d.maze_berry2 = () => m([[0, t(1397, 0.04, 0.22, "sine", 40)], [0.02, nz(0.02, 0.15, 150, 2, false, 32)]]);
  d.maze_step = () => nz(0.02, 0.2, 150, 3, false, 33);
  d.maze_stop = () => t(500, 0.08, 0.2, "tri", 25, 350);
  d.maze_turn = () => t(900, 0.03, 0.15, "sine", 60);
  d.maze_sunseed = () => m([...[523, 698, 880, 1047].map((f, i) => [i * 0.06, t(f, 0.3, 0.2, "tri", 6)]), [0.2, nz(0.4, 0.15, 0, 20, true, 34)]]);
  d.maze_waking = () => m([0, 0.25, 0.5].map(o => [o, t(660, 0.12, 0.25, "square", 12, 760)]));
  d.maze_shoo = () => m([[0, t(400, 0.35, 0.3, "tri", 4, 1400)], [0.1, nz(0.2, 0.2, 15, 3, false, 35)]]);
  d.maze_caught = () => m([[0, nz(0.25, 0.4, 10, 2, false, 36)], ...[784, 659, 523, 392, 262].map((f, i) => [0.1 + i * 0.12, t(f, 0.2, 0.25, "tri", 8)])]);
  d.maze_release = () => t(220, 0.25, 0.25, "saw", 6, 330);
  d.maze_near = () => m([[0, t(180, 0.18, 0.4, "saw", 8)], [0.2, t(180, 0.18, 0.4, "saw", 8)]]);
  d.maze_snore = () => m([[0, nz(0.4, 0.2, 0, 30, true, 37)], [0, t(110, 0.4, 0.12, "sine", 2, 90)]]);
  d.maze_chirp_0 = () => m([[0, t(2200, 0.04, 0.22, "square", 40)], [0.06, t(2200, 0.04, 0.22, "square", 40)]]);
  d.maze_chirp_1 = () => m([0, 0.04, 0.08, 0.12].map(o => [o, nz(0.025, 0.3, 120, 1, false, 40 + o * 100)]));
  d.maze_chirp_2 = () => t(260, 0.25, 0.25, "saw", 5, 300);
  d.maze_chirp_3 = () => t(1200, 0.2, 0.2, "sine", 6, 1800);
  for (const [dir, f] of [["up", 1175], ["down", 392], ["left", 784], ["right", 784]]) {
    d["maze_open_" + dir] = () => t(f, 0.05, 0.25, "tri", 40);
    d["maze_beacon_" + dir] = () => m([[0, t(f, 0.08, 0.25, "sine", 18)], [0.1, t(f * 1.26, 0.08, 0.25, "sine", 18)]]);
  }
  // Character calls: the little sound each one makes before speaking.
  d.voice_rowan = () => arp([880, 1175, 988], 0.06, 0.1, 0.25, "tri", 14);
  d.voice_thistle = () => m([[0, t(150, 0.5, 0.3, "sine", 3, 130)], [0.05, t(225, 0.45, 0.12, "sine", 3, 200)]]);
  d.voice_bogwhistle = () => m([[0, t(90, 0.35, 0.4, "saw", 5, 70)], [0.18, t(120, 0.3, 0.35, "saw", 6, 80)], [0, nz(0.4, 0.12, 6, 20, false, 50)]]);
  d.voice_mothqueen = () => m([[0, t(1800, 0.5, 0.15, "sine", 3, 2400)], [0, t(2700, 0.5, 0.08, "sine", 3, 3200)], [0, nz(0.5, 0.15, 0, 4, true, 51)]]);
  d.voice_morrow = () => m([[0, t(65, 0.8, 0.5, "saw", 2, 50)], [0, nz(0.8, 0.3, 2, 40, false, 52)], [0.3, t(98, 0.5, 0.2, "square", 3, 80)]]);
  d.voice_maple = () => m([0, 0.05, 0.1, 0.15].map((o, i) => [o, t(1100 + (i % 2) * 300, 0.04, 0.22, "square", 40)]));
  d.voice_sprout = () => m([[0, t(220, 0.12, 0.35, "square", 12, 160)], [0.15, t(260, 0.15, 0.35, "square", 10, 180)]]);
  d.voice_tango = () => m([[0, t(1400, 0.12, 0.3, "saw", 8, 2200)], [0.13, t(2000, 0.1, 0.25, "saw", 10, 1500)]]);
  d.voice_willow = () => m([[0, t(520, 0.35, 0.25, "sine", 4, 480)], [0.05, t(780, 0.3, 0.1, "sine", 4, 720)]]);
  d.voice_tuck = () => m([[0, t(2600, 0.06, 0.25, "sine", 25, 3000)], [0.09, t(2900, 0.06, 0.22, "sine", 25, 3300)]]);
  d.voice_rumbold = () => m([[0, nz(0.7, 0.5, 2, 60, false, 53)], [0, t(55, 0.7, 0.45, "sine", 2, 45)]]);
  d.voice_dot = () => m([[0, t(330, 0.3, 0.3, "saw", 5, 300)], [0, nz(0.3, 0.1, 6, 6, false, 54)]]);
  d.voice_skye = () => t(3000, 0.25, 0.25, "square", 6, 2200);
  d.voice_kip = () => arp([2093, 2637, 2349], 0.05, 0.06, 0.22, "sine", 30);
  // Background sounds of each place: quiet, now and then.
  d.amb_bird = () => arp([2637, 3136, 2637, 3520], 0.08, 0.07, 0.18, "sine", 25);
  d.amb_bird2 = () => m([[0, t(1760, 0.18, 0.18, "sine", 8, 2400)], [0.25, t(2400, 0.15, 0.15, "sine", 8, 1900)]]);
  d.amb_breeze = () => nz(1.6, 0.25, 0, 50, true, 55);
  d.amb_drip = () => m([[0, t(1400, 0.08, 0.25, "sine", 30, 2200)], [0.08, t(900, 0.2, 0.08, "sine", 10)]]);
  d.amb_drip2 = () => m([[0, t(1100, 0.08, 0.25, "sine", 30, 1900)], [0.1, t(700, 0.25, 0.08, "sine", 8)]]);
  d.amb_echo = () => m([0, 0.3, 0.6].map((o, i) => [o, t(330, 0.3, 0.15 / (i + 1), "tri", 5)]));
  d.amb_garden = () => m([[0, nz(1.2, 0.12, 0, 30, true, 56)], [0.3, arp([3136, 3520], 0.06, 0.05, 0.1, "sine", 30)]]);
  d.amb_cheer = () => m([0, 0.05, 0.1, 0.15, 0.2].map((o, i) => [o, nz(0.9, 0.18, 3, 6, false, 60 + i)]));
  d.amb_wind = () => m([[0, nz(2.2, 0.4, 0, 70, true, 57)], [0, t(300, 2.2, 0.05, "sine", 0.5, 420)]]);
  d.amb_wind2 = () => nz(1.8, 0.35, 0, 40, true, 58);
  d.amb_eagle = () => t(2200, 0.6, 0.15, "saw", 3, 1500);
  d.amb_whoosh = () => nz(0.7, 0.35, 0, 8, true, 59);
  d.amb_whoosh2 = () => m([[0, nz(0.9, 0.3, 0, 15, true, 61)], [0, t(400, 0.9, 0.05, "sine", 1, 900)]]);
  d.amb_cricket = () => m([0, 0.07, 0.14, 0.4, 0.47, 0.54].map(o => [o, t(4200, 0.04, 0.12, "sine", 30)]));
  d.amb_cricket2 = () => m([0, 0.09, 0.18].map(o => [o, t(3700, 0.05, 0.12, "sine", 30)]));
  // Quests and new levels
  d.voice_pipkin = () => arp([2794, 3322, 2794, 3729], 0.04, 0.05, 0.2, "sine", 35);
  d.party_slide = () => m([[0, nz(0.5, 0.3, 0, 6, true, 70)], [0, t(1400, 0.5, 0.12, "sine", 3, 700)]]);
  d.party_vent = () => m([[0, nz(0.8, 0.45, 0, 20, true, 71)], [0, t(120, 0.8, 0.15, "saw", 2, 300)]]);
  d.rhythm_count = () => m([[0, nz(0.03, 0.4, 120, 1, false, 72)], [0, t(1600, 0.04, 0.25, "square", 50)]]);
  d.rhythm_beat = () => m([[0, t(140, 0.18, 0.55, "sine", 14, 60)], [0, nz(0.05, 0.25, 60, 3, false, 73)]]);
  d.rumble_fast = () => m([[0, nz(0.08, 0.5, 30, 8, false, 74)], [0, t(1900, 0.06, 0.18, "square", 30)]]);
  d.extralife_peak = () => arp([784, 988, 1175, 1568, 1976], 0.07, 0.25, 0.22, "square", 9);
  d.warn_gust = () => m([[0, nz(0.8, 0.45, 0, 25, true, 75)], [0, t(500, 0.8, 0.08, "sine", 1, 1100)]]);
  d.gust_push = () => nz(0.35, 0.45, 0, 10, true, 76);
  d.warn_bolt = () => m([0, 0.05, 0.11, 0.18, 0.22].map((o, i) => [o, nz(0.04, 0.45, 80, 1, false, 77 + i)]));
  d.now_bolt = () => m([[0, nz(0.4, 0.7, 8, 1, false, 82)], [0, t(90, 0.4, 0.4, "saw", 6, 50)]]);
  d.bubble = () => m([[0, t(500, 0.12, 0.3, "sine", 15, 1300)], [0.08, t(900, 0.1, 0.2, "sine", 18, 1800)]]);
  d.warn_bubble = () => arp([700, 1000, 1400], 0.05, 0.06, 0.2, "sine", 25);
  d.maze_gate = () => m([[0, t(400, 0.3, 0.25, "sine", 5, 1600)], [0.05, t(800, 0.3, 0.15, "sine", 5, 2400)]]);
  d.maze_acorn = () => arp([1047, 1319, 1568, 2093, 2637], 0.06, 0.3, 0.22, "square", 8);
  d.maze_acorn_here = () => arp([1568, 2093, 1568, 2093], 0.09, 0.12, 0.2, "tri", 12);
  d.maze_acorn_gone = () => t(1568, 0.6, 0.2, "tri", 4, 400);
  // Stack Fall
  for (let c = 0; c < 10; c++) d["stack_col_" + c] = () => t(262 * Math.pow(2, c * 2 / 12), 0.06, 0.28, "tri", 30);
  d.stack_new = () => m([[0, t(660, 0.06, 0.2, "sine", 25)], [0.05, t(990, 0.08, 0.15, "sine", 25)]]);
  d.stack_turn = () => m([[0, nz(0.03, 0.3, 120, 2, false, 90)], [0, t(1500, 0.05, 0.18, "square", 40, 1800)]]);
  d.stack_down = () => t(300, 0.04, 0.2, "tri", 50, 250);
  d.stack_drop = () => t(900, 0.15, 0.3, "square", 10, 200);
  d.stack_lock = () => m([[0, t(110, 0.12, 0.45, "sine", 20, 80)], [0, nz(0.06, 0.3, 60, 4, false, 91)]]);
  d.stack_fit = () => m([[0, t(1319, 0.12, 0.18, "sine", 12)], [0.06, t(1760, 0.14, 0.14, "sine", 12)]]);
  d.stack_clear_hint = () => arp([1568, 2093, 2637], 0.04, 0.12, 0.18, "sine", 14);
  d.stack_clear_1 = () => arp([523, 784], 0.06, 0.2, 0.28, "square", 10);
  d.stack_clear_2 = () => arp([523, 659, 784, 1047], 0.06, 0.22, 0.28, "square", 9);
  d.stack_clear_3 = () => arp([523, 659, 784, 1047, 1319, 1568], 0.06, 0.25, 0.26, "square", 8);
  d.stack_clear_4 = () => m([...[523, 659, 784, 1047, 1319, 1568, 2093].map((f, i) => [i * 0.06, t(f, 0.3, 0.24, "square", 6)]), [0.45, nz(0.8, 0.2, 3, 6, false, 92)]]);
  d.voice_bea = () => m([[0, t(700, 0.08, 0.25, "square", 18, 600)], [0.1, nz(0.06, 0.3, 60, 3, false, 93)], [0.17, nz(0.06, 0.3, 60, 3, false, 94)]]);
  // Moon Tiles
  d.tile_dots = () => m([[0, nz(0.02, 0.3, 150, 1, false, 95)], [0, t(1200, 0.07, 0.22, "sine", 30)]]);
  d.tile_bamboo = () => m([[0, nz(0.02, 0.3, 150, 1, false, 96)], [0, t(800, 0.08, 0.22, "tri", 30)]]);
  d.tile_characters = () => m([[0, nz(0.02, 0.3, 150, 1, false, 97)], [0, t(560, 0.08, 0.22, "tri", 30)]]);
  d.tile_honor = () => m([[0, nz(0.02, 0.3, 150, 1, false, 98)], [0, t(392, 0.1, 0.25, "sine", 25)], [0, t(588, 0.1, 0.12, "sine", 25)]]);
  d.tile_select = () => m([[0, nz(0.03, 0.4, 100, 1, false, 99)], [0.02, t(988, 0.1, 0.25, "sine", 15)]]);
  d.tile_unselect = () => t(700, 0.08, 0.2, "sine", 20, 500);
  d.tile_match = () => m([[0, nz(0.04, 0.4, 80, 1, false, 100)], [0.04, nz(0.04, 0.4, 80, 1, false, 101)], ...[784, 1175, 1568].map((f, i) => [0.08 + i * 0.07, t(f, 0.3, 0.2, "sine", 7)])]);
  d.tile_hint = () => arp([1568, 1319, 1568], 0.08, 0.12, 0.2, "sine", 14);
  d.tile_undo = () => arp([988, 784, 659], 0.06, 0.12, 0.2, "tri", 14);
  d.tile_shuffle = () => m([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3].map((o, i) => [o, nz(0.03, 0.35, 100, 1, false, 102 + i)]));
  d.voice_lotus = () => m([[0, t(880, 0.4, 0.2, "sine", 3, 1100)], [0.2, t(1100, 0.35, 0.15, "sine", 3, 880)]]);
  return d;
})();
var SOUND_NAMES = Object.keys(SOUND_DEFS);
var makeSound = function (name) { return SOUND_DEFS[name] ? SOUND_DEFS[name]() : null; };

// ---- Music. Each tune was written for this app.
// A line is a list of eighth notes: a note name, "-" to hold, "." for a rest.
// Drums: k kick, s snare, h hat, "." nothing.
var MUSIC = {
  menu: { bpm: 104, lead: "C5 - E5 G5 A5 - G5 - | F5 - A5 - G5 - E5 - | D5 - F5 A5 G5 - E5 C5 | D5 - - - . . . . | C5 - E5 G5 A5 - C6 - | B5 - G5 - A5 - F5 - | E5 - D5 - G5 - B4 - | C5 - - - . . . .",
    bass: "C3 . G3 . A2 . E3 . | F2 . C3 . C3 . G3 . | D3 . A3 . C3 . A2 . | G2 . D3 . G2 . B2 . | C3 . G3 . A2 . E3 . | G2 . D3 . F2 . C3 . | C3 . G3 . G2 . D3 . | C3 . G2 . C3 . . .", drums: "k.h.s.h.", vol: 0.5 },
  keep: { bpm: 92, lead: "A4 - C5 - E5 - D5 C5 | B4 - - - G4 - - - | A4 - C5 - E5 - G5 - | F5 - E5 - D5 - - - | C5 - D5 - E5 - A5 - | G5 - F5 - E5 - C5 - | D5 - B4 - C5 - A4 - | E4 - - - . . . .",
    bass: "A2 - E3 - A2 - E3 - | G2 - D3 - G2 - D3 - | F2 - C3 - F2 - C3 - | D3 - A3 - D3 - A3 - | A2 - E3 - C3 - G3 - | F2 - C3 - C3 - G3 - | G2 - D3 - A2 - E3 - | E2 - B2 - E2 - - -", drums: "k...s...", vol: 0.45 },
  party: { bpm: 132, lead: "G5 E5 C5 E5 G5 - A5 G5 | F5 D5 B4 D5 F5 - G5 F5 | E5 G5 C6 - B5 A5 G5 E5 | F5 - E5 - D5 - . . | G5 E5 C5 E5 G5 - A5 G5 | A5 F5 D5 F5 A5 - B5 A5 | G5 C6 B5 A5 G5 F5 E5 D5 | C5 - G4 - C5 - . .",
    bass: "C3 . E3 . G3 . E3 . | G2 . B2 . D3 . B2 . | C3 . E3 . A2 . C3 . | F2 . A2 . G2 . B2 . | C3 . E3 . G3 . E3 . | D3 . F3 . A2 . F3 . | G2 . B2 . G2 . B2 . | C3 . G2 . C3 . . .", drums: "k.hsk.hs", vol: 0.45 },
  peak: { bpm: 120, lead: "D5 - D5 F5 A5 - G5 F5 | E5 - C5 - D5 - - - | D5 - D5 F5 A5 - C6 A5 | Bb5 - A5 - G5 - - - | G5 - F5 - E5 - D5 - | C5 - E5 - G5 - F5 E5 | D5 - A4 - D5 F5 E5 C5 | D5 - - - . . . .",
    bass: "D3 . A2 . D3 . A2 . | C3 . G2 . D3 . A2 . | D3 . A2 . F3 . C3 . | G2 . D3 . G2 . D3 . | Bb2 . F3 . A2 . E3 . | C3 . G3 . C3 . G3 . | D3 . A2 . A2 . E3 . | D3 . A2 . D3 . . .", drums: "k.h.s.hh", vol: 0.45 },
  maze: { bpm: 126, lead: "A5 - . A5 G5 E5 C5 D5 | E5 - . . D5 C5 A4 - | C5 - . C5 D5 E5 G5 A5 | G5 - E5 - D5 - . . | A5 - . A5 C6 A5 G5 E5 | F5 - . F5 E5 D5 C5 - | D5 - E5 - C5 - A4 - | A4 - - - . . . .",
    bass: "A2 . E3 . A2 . E3 . | C3 . G3 . C3 . G3 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . D3 . | A2 . E3 . A2 . E3 . | D3 . A3 . D3 . A3 . | E2 . B2 . E2 . G#2 . | A2 . E3 . A2 . . .", drums: "k.hsk.hh", vol: 0.42 },
  keep_dungeon: { bpm: 84, lead: "E5 - - . D5 - C5 - | B4 - - - A4 - - . | C5 - - . D5 - E5 - | F5 - E5 - D5 - - - | E5 - - . G5 - F5 - | E5 - - - D5 - - . | C5 - B4 - A4 - G#4 - | A4 - - - . . . .",
    bass: "A2 - - - E3 - - - | F2 - - - C3 - - - | D3 - - - A2 - - - | B2 - - - E2 - - - | A2 - - - C3 - - - | G2 - - - D3 - - - | F2 - - - E2 - - - | A2 - - - A2 - - -", drums: "k.......", vol: 0.42 },
  keep_boss: { bpm: 144, lead: "A4 C5 E5 A4 C5 E5 F5 E5 | G#4 B4 E5 G#4 B4 E5 F5 E5 | A4 C5 E5 A5 G5 F5 E5 D5 | C5 B4 A4 B4 G#4 - - . | D5 F5 A5 D5 F5 A5 Bb5 A5 | E5 G#5 B5 E5 G#5 B5 C6 B5 | A5 G5 F5 E5 D5 C5 B4 G#4 | A4 - E4 - A4 - . .",
    bass: "A2 A2 A2 A2 A2 A2 A2 A2 | E2 E2 E2 E2 E2 E2 E2 E2 | F2 F2 F2 F2 F2 F2 F2 F2 | E2 E2 E2 E2 E2 E2 E2 E2 | D2 D2 D2 D2 D2 D2 D2 D2 | E2 E2 E2 E2 E2 E2 E2 E2 | F2 F2 D2 D2 E2 E2 E2 E2 | A2 . E2 . A2 . . .", drums: "kskskkss", vol: 0.4 },
  party_game: { bpm: 160, lead: "C6 - G5 - E5 G5 C6 - | B5 - G5 - D5 G5 B5 - | A5 - F5 - C5 F5 A5 - | G5 F5 E5 D5 C5 - . . | C6 - G5 - E5 G5 C6 - | D6 - B5 - G5 B5 D6 - | E6 D6 C6 B5 A5 G5 F5 D5 | C5 - C6 - C5 - . .",
    bass: "C3 G3 C3 G3 C3 G3 C3 G3 | G2 D3 G2 D3 G2 D3 G2 D3 | F2 C3 F2 C3 F2 C3 F2 C3 | G2 D3 G2 D3 C3 G3 C3 . | C3 G3 C3 G3 C3 G3 C3 G3 | G2 D3 G2 D3 G2 D3 G2 D3 | A2 E3 F2 C3 G2 D3 G2 B2 | C3 . G2 . C3 . . .", drums: "khshkhsh", vol: 0.4 },
  maze_sleepy: { bpm: 80, lead: "E5 - - - C5 - - - | D5 - - - G4 - - - | E5 - - - G5 - - - | F5 - E5 - D5 - - - | E5 - - - C5 - - - | D5 - - - B4 - - - | C5 - D5 - E5 - D5 - | C5 - - - . . . .",
    bass: "C3 - - - - - - - | G2 - - - - - - - | A2 - - - - - - - | F2 - - - G2 - - - | C3 - - - - - - - | G2 - - - - - - - | F2 - - - G2 - - - | C3 - - - - - - -", drums: "........", vol: 0.38 },
  comet_caves: { bpm: 156, lead: "D5 F5 A5 D6 C6 A5 F5 A5 | Bb5 - A5 - G5 - F5 - | E5 G5 A5 C6 Bb5 A5 G5 E5 | F5 - E5 - D5 - - - | D5 F5 A5 D6 C6 A5 F5 A5 | Bb5 - C6 - D6 - Bb5 - | A5 G5 F5 E5 F5 G5 A5 C6 | D6 - - - . . . .",
    bass: "D3 D3 . D3 A2 A2 . A2 | Bb2 Bb2 . Bb2 F2 F2 . F2 | C3 C3 . C3 G2 G2 . G2 | A2 A2 . A2 D3 D3 . D3 | D3 D3 . D3 A2 A2 . A2 | G2 G2 . G2 Bb2 Bb2 . Bb2 | C3 C3 . C3 A2 A2 . A2 | D3 D3 . D3 D2 . . .", drums: "khshkhsh", vol: 0.42 },
  comet_sky: { bpm: 168, lead: "G5 B5 D6 G6 F#6 D6 B5 D6 | E6 - D6 - C6 - B5 - | A5 C6 E6 A6 G6 E6 C6 E6 | F#6 - E6 - D6 - - - | G5 B5 D6 G6 F#6 D6 B5 D6 | E6 - F#6 - G6 - E6 - | D6 C6 B5 A5 B5 C6 D6 F#6 | G6 - - - . . . .",
    bass: "G2 G2 . G2 D3 D3 . D3 | C3 C3 . C3 G2 G2 . G2 | A2 A2 . A2 E3 E3 . E3 | D3 D3 . D3 F#2 F#2 . F#2 | G2 G2 . G2 D3 D3 . D3 | C3 C3 . C3 E3 E3 . E3 | D3 D3 . D3 D2 D2 . D2 | G2 G2 . G2 G2 . . .", drums: "khshkhsh", vol: 0.42 },
  victory: { bpm: 120, lead: "C5 E5 G5 C6 - - G5 - | A5 - B5 - C6 - - - | F5 A5 C6 F6 - - C6 - | D6 - E6 - F6 - - - | E6 - D6 - C6 - B5 - | A5 - B5 - C6 - G5 - | A5 B5 C6 D6 E6 - D6 - | C6 - - - - - - -",
    bass: "C3 . G3 . C3 . G3 . | F2 . C3 . F2 . C3 . | F2 . C3 . F2 . C3 . | Bb2 . F3 . Bb2 . F3 . | C3 . G3 . A2 . E3 . | F2 . C3 . G2 . D3 . | F2 . G2 . G2 . G2 . | C3 . G2 . C3 - - -", drums: "k.h.s.h.", vol: 0.45 },
  stack: { bpm: 126, lead: "F5 - A5 - C6 - A5 . | Bb5 A5 G5 - F5 - - . | G5 - Bb5 - D6 - C6 . | A5 - - - . . . . | F5 - A5 - C6 - D6 C6 | Bb5 - G5 - E5 - C5 - | D5 E5 F5 G5 A5 - G5 - | F5 - - - . . . .",
    bass: "F2 . C3 . F2 . C3 . | Bb2 . F3 . Bb2 . F3 . | G2 . D3 . G2 . D3 . | C3 . G3 . C3 . E3 . | F2 . C3 . F2 . A2 . | G2 . D3 . C3 . G3 . | Bb2 . F3 . C3 . E3 . | F2 . C3 . F2 . . .", drums: "k.hsk.hs", vol: 0.42 },
  tiles: { bpm: 76, lead: "E5 - G5 - A5 - - - | G5 - E5 - D5 - - - | E5 - D5 - C5 - A4 - | C5 - - - . . . . | A4 - C5 - D5 - - - | E5 - G5 - E5 - - - | D5 - C5 - A4 - G4 - | A4 - - - . . . .",
    bass: "A2 - - - E3 - - - | C3 - - - G3 - - - | A2 - - - E3 - - - | D3 - - - A2 - - - | F2 - - - C3 - - - | C3 - - - G2 - - - | D3 - - - E3 - - - | A2 - - - A2 - - -", drums: "........", vol: 0.4 },
  comet: { bpm: 152, lead: "E5 G5 B5 E6 D6 B5 G5 B5 | C6 - B5 - A5 - G5 - | F#5 A5 B5 D6 C#6 B5 A5 F#5 | G5 - A5 - B5 - - - | E5 G5 B5 E6 D6 B5 G5 B5 | C6 - D6 - E6 - C6 - | B5 A5 G5 F#5 G5 A5 B5 D6 | E6 - - - . . . .",
    bass: "E3 E3 . E3 B2 B2 . B2 | C3 C3 . C3 G2 G2 . G2 | D3 D3 . D3 A2 A2 . A2 | G2 G2 . G2 B2 B2 . B2 | E3 E3 . E3 B2 B2 . B2 | A2 A2 . A2 C3 C3 . C3 | D3 D3 . D3 B2 B2 . B2 | E3 E3 . E3 E2 . . .", drums: "khshkhsh", vol: 0.45 }
};
var MUSIC_NAMES = Object.keys(MUSIC);

var makeMusic = function (name) {
  const song = MUSIC[name], R = SOUND_RATE, { tone, noise } = synth;
  const eighth = 60 / song.bpm / 2;
  const notes = line => line.replace(/\|/g, " ").trim().split(/\s+/);
  const lead = notes(song.lead), bass = notes(song.bass);
  const total = Math.max(lead.length, bass.length);
  const out = new Float32Array(Math.ceil(total * eighth * R) + R);
  const add = (at, s, v) => { const o = Math.floor(at * R); for (let i = 0; i < s.length && o + i < out.length; i++) out[o + i] += s[i] * v; };
  const play = (list, kind, vol, decay) => {
    for (let i = 0; i < list.length; i++) {
      const f = NOTE(list[i]);
      if (!f) continue;
      let len = 1; while (list[i + len] === "-") len++;
      add(i * eighth, tone(f, len * eighth * 0.95, vol, kind, decay), 1);
    }
  };
  play(lead, "square", 0.16, 1.5);
  play(lead, "tri", 0.1, 1.5);
  play(bass, "tri", 0.3, 2);
  for (let i = 0; i < total; i++) {
    const c = song.drums[i % song.drums.length];
    if (c === "k") add(i * eighth, tone(110, 0.15, 0.45, "sine", 18, 45), 1);
    if (c === "s") add(i * eighth, noise(0.12, 0.22, 28, 2, false, i + 3), 1);
    if (c === "h") add(i * eighth, noise(0.04, 0.1, 90, 1, false, i + 5), 1);
  }
  const len = Math.floor(total * eighth * R);
  const res = out.subarray(0, len);
  for (let i = 0; i < res.length; i++) res[i] = Math.max(-1, Math.min(1, res[i] * song.vol));
  return res;
};

// "Learn the sounds": what each game's sounds mean.
var SOUND_GUIDE = {
  keep: [["voice_rowan", "Rowan the red panda's voice."], ["voice_thistle", "Old Thistle the tortoise's hum."], ["voice_bogwhistle", "Bogwhistle the swamp newt."], ["voice_mothqueen", "The Ice Moth Queen."], ["voice_morrow", "Morrow the shadow dragon."],
    ["voice_pipkin", "Pipkin the mouse."], ["amb_bird", "Birds in the valley."], ["amb_drip", "Water dripping in a dungeon."], ["step", "A footstep on the path. It comes from your side of the room."], ["step_grass", "A footstep in grass."], ["step_stone", "A footstep on a dungeon floor."],
    ["bump", "You bumped into a wall."], ["splash", "Water is in the way."], ["room", "You walked into a new room."], ["edge", "You are at an exit at the edge of the room."],
    ["growl_s", "A puddle blob is near. Louder means closer."], ["growl_v", "A flitter moth is near."], ["growl_g", "A thornling is near."], ["growl_boss", "The dungeon's boss is near."],
    ["swing", "Your staff swing missed."], ["hit", "Your staff hit a monster."], ["defeat", "A monster is gone."], ["ouch", "A monster hit you."],
    ["key", "You found a key."], ["unlock", "A locked door opens."], ["locked", "Locked. You need a key, or something else."], ["bomb", "A bomb goes off."], ["secret", "A secret way opened."],
    ["heart", "A heart fills up your hearts."], ["gem", "A gem, 50 points."], ["crystal", "A crystal!"]],
  party: [["voice_maple", "Maple the raccoon's chitter."], ["voice_sprout", "Sprout the frog's croak."], ["voice_tango", "Tango the parrot's squawk."], ["voice_willow", "Willow the deer's soft call."], ["amb_cheer", "The crowd cheers."], ["party_slide", "An icy space: sliding on."], ["party_vent", "A steam vent."], ["rhythm_count", "Rhythm Tap: a count-in click. Wait."], ["rhythm_beat", "Rhythm Tap: a drum beat. Press Space with it."], ["turn", "A new player's turn."], ["dice", "The dice roll."], ["hop_6", "A hop from space to space. The notes go down as you near the end of your move."],
    ["coins", "Coins gained."], ["lose_coins", "Coins lost."], ["lucky", "A lucky space."], ["unlucky", "An unlucky space."], ["star_here", "You reached the star."], ["star_get", "You got a star!"],
    ["minigame", "Time for a sound game."], ["bell", "Quick Draw: the bell. Press Space now!"], ["note_high", "Echo Notes: a high note. Press Up."], ["note_low", "Echo Notes: a low note. Press Down."],
    ["coin_drop", "Coin Count: one coin. Count them."], ["twinkle", "Star Catch: a star. Press the arrow for its side."], ["catch", "You caught it."], ["miss", "Missed."]],
  peak: [["voice_tuck", "Tuck the pika's squeak."], ["voice_dot", "Dot the baby yak's call."], ["voice_rumbold", "Rumbold the stone giant's rumble."], ["amb_wind", "Wind on the mountain."], ["step_0", "A footstep. Higher ledges have higher footsteps."], ["ladder_up", "A ladder up is here. Press Up."], ["ladder_down", "A ladder down is here."],
    ["beacon", "The ladder beacon: the nearest ladder up is on this side. Louder means closer."], ["beacon_here", "You are standing at a ladder up."], ["climb_3", "Climbing a rung."],
    ["throw", "Rumbold the stone giant throws a boulder."], ["rumble_5", "A boulder is rolling toward you, still far."], ["rumble_2", "A boulder is close!"], ["rumble_fast", "A fast boulder is rolling toward you: jump sooner!"], ["extralife_peak", "Gem quest done."], ["jump_now", "Jump now! Press Space."],
    ["over", "You jumped over a boulder."], ["thud", "A boulder dropped onto your ledge."], ["tumble", "A boulder tumbles down a ladder."], ["crash", "A boulder hit you."], ["gem", "A gem, 50 points."]],
  comet: [["voice_skye", "Skye the swift's cry."], ["amb_whoosh", "Rushing air."], ["run", "Skye's wingbeats."], ["swish", "You changed lanes."], ["warn_spark", "Sparks ahead. Go to their side to pick them up."], ["spark", "You picked up a spark."],
    ["warn_spike", "Spikes ahead in that lane."], ["now_spike", "Spikes right in front of you: jump now!"], ["warn_bar", "A low bar ahead."], ["now_bar", "Low bar in front of you: duck now!"],
    ["warn_wall", "A wall ahead in that lane."], ["now_wall", "A wall in front of you: change lanes now!"], ["warn_spring", "A spring ahead. Run onto it for a big bounce."], ["bubble", "A bubble: 3 sparks."], ["warn_bolt", "A crackle: lightning will strike that lane. Get out of it!"], ["now_bolt", "Lightning strikes!"],
    ["warn_gust", "A gust of wind is coming from this side. It will push you one lane."], ["gust_push", "The gust pushed you."],
    ["cleared", "You cleared the spikes."], ["lose_sparks", "Hit! You lost your sparks but kept your life."], ["crash", "Hit! You lost a life."]],
  stack: [["voice_bea", "Bea the beaver builder."], ["stack_new", "A new shape appears."], ["stack_col_0", "Moving: a low click on the left side."], ["stack_col_9", "Moving: a high click on the right side."],
    ["stack_turn", "The shape turned."], ["bump", "The wall or the stack is in the way."], ["stack_fit", "Fit helper: the shape fits snugly here, with no gaps under it."],
    ["stack_clear_hint", "Fit helper: dropping here will clear a row!"], ["stack_drop", "Dropped."], ["stack_lock", "The shape is down."], ["stack_clear_1", "One row cleared."], ["stack_clear_4", "Four rows cleared at once!"]],
  tiles: [["voice_lotus", "Lotus the crane."], ["tile_dots", "A dots tile."], ["tile_bamboo", "A bamboo tile."], ["tile_characters", "A characters tile."], ["tile_honor", "A wind, dragon, flower or season tile."],
    ["tile_select", "Tile chosen."], ["tile_match", "A matching pair taken away."], ["buzz", "Not a match."], ["tile_hint", "A match hint."], ["tile_undo", "Took back a pair."], ["tile_shuffle", "The tiles are shuffled."]],
  maze: [["voice_kip", "Kip the hamster's squeak."], ["amb_cricket", "Crickets in the garden."], ["maze_berry", "Kip eats a glowberry."], ["bump", "A hedge: Kip stops."], ["maze_open_left", "A tick on the left: you can go left."], ["maze_open_right", "A tick on the right: you can go right."],
    ["maze_open_up", "A high tick: you can go up."], ["maze_open_down", "A low tick: you can go down."], ["maze_beacon_left", "The berry beacon: the nearest berry is this way. High means up, low means down."],
    ["maze_chirp_0", "Snip's chirp."], ["maze_chirp_1", "Clatter's clicks."], ["maze_chirp_2", "Bumble's buzz."], ["maze_chirp_3", "Whirr's whistle."],
    ["maze_near", "Danger! A beetle is very close, on this side."], ["maze_sunseed", "A sunseed: the beetles get sleepy."], ["maze_gate", "A magic gate carried Kip to the other side."], ["maze_acorn_here", "The golden acorn is waiting, on this side."], ["maze_acorn", "Kip ate the golden acorn!"], ["maze_snore", "A sleepy beetle. Go and shoo it!"],
    ["maze_waking", "The beetles are waking up!"], ["maze_shoo", "You shooed a beetle home."], ["maze_caught", "A beetle caught Kip."]]
};

// Make a WAV file (16 bit, mono) from samples. Used by the Linux app.
var wavBytes = function (samples) {
  const n = samples.length, buf = new Uint8Array(44 + n * 2), v = new DataView(buf.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SOUND_RATE, true); v.setUint32(28, SOUND_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 30000), true);
  return buf;
};

if (typeof module !== "undefined" && module.exports)
  module.exports = { SOUND_GUIDE, SOUND_NAMES, MUSIC_NAMES, makeSound, makeMusic, wavBytes, SOUND_RATE };
