// SPDX-License-Identifier: GPL-3.0-or-later
// Tests the phone and Windows app. Needs a hidden display: electron tests/web_smoke.js
const { app, BrowserWindow } = require("electron");
const fs = require("fs"), os = require("os"), path = require("path");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "arcade-")));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 420, height: 860, show: false });
  const errors = [];
  win.webContents.on("console-message", e => { if (e.level === "error" || e.level === "warning") errors.push(e.message); });
  let out;
  try {
    await win.loadFile(path.join(__dirname, "..", "www", "index.html"));
    out = await win.webContents.executeJavaScript(`(async () => {
      const tick = ms => new Promise(r => setTimeout(r, ms));
      const btns = () => [...document.querySelectorAll("#main button")];
      const go = t => { const b = btns().find(b => b.textContent.startsWith(t)) || btns().find(b => b.textContent.includes(t)); if (!b) throw new Error("no button " + t + " on " + document.title); b.click(); };
      const ok = (c, m) => { if (!c) throw new Error(m); };
      const said = []; window.speechSynthesis.speak = u => said.push(u.text);
      // Sign in: make a profile with a password, then sign out and in again.
      go("New profile"); const ins = document.querySelectorAll("#main input"); ins[0].value = "Sam"; ins[1].value = ins[2].value = "pw1"; go("Make profile"); await tick(300);
      ok(document.body.textContent.includes("Signed in as Sam"), "signed in");
      go("Sign out"); go("Play as Sam"); document.querySelector("#main input").value = "wrong"; go("Sign in"); await tick(300);
      ok(document.title.startsWith("Password"), "wrong password refused");
      document.querySelector("#main input").value = "pw1"; go("Sign in"); await tick(300);
      ok(btns().filter(b => / \d|^\d/.test(b.textContent) || /^[0-9]\./.test(b.textContent)).length === 7, "menu has 7 games");
      go("Settings"); const r = document.querySelector("input[type=range]"); r.value = 40; r.dispatchEvent(new Event("input")); go("Back");
      ok(JSON.parse(localStorage.getItem("profiles")).users.Sam.settings.effectsVolume === 40, "setting saved");
      for (const g of GAMES) {
        go(g.name); go("Learn the sounds"); ok(btns().length > 10, "sound list"); btns()[0].click(); go("Back");
        go("Play"); await tick(300);
        ok(document.querySelector("canvas"), "canvas");
        for (const k of ["ArrowRight", "ArrowUp", " ", "l", "s", "ArrowLeft"]) { document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); await tick(120); }
        go("Look"); await tick(500);
        go("Pause"); ok(document.title.startsWith("Paused") || document.querySelector("h1").textContent === "Paused", "paused"); go("Resume"); await tick(200);
        go("Pause");
        if (g.id !== "party") {
          go("Save and quit"); ok(JSON.parse(localStorage.getItem("profiles")).users.Sam.saves[g.id], "saved " + g.id);
          go(g.name); go("Continue your saved game"); await tick(200); ok(document.querySelector("canvas"), "continued " + g.id);
          game.over = true; game.won = true;
          for (let k = 0; k < 40 && !(JSON.parse(localStorage.getItem("profiles")).users.Sam.scores || {})[g.id]; k++) await tick(250);
          if (!JSON.parse(localStorage.getItem("profiles")).users.Sam.scores[g.id]) throw new Error("score not kept " + g.id + "; page " + document.title + "; game " + (game ? "on, over=" + game.over : "null"));
          ok(JSON.parse(localStorage.getItem("profiles")).users.Sam.scores[g.id], "score kept " + g.id); go("Back to the menu");
        } else go("Quit to the menu");
        ok(document.title.startsWith("Sona Arcade"), "back at menu");
      }
      go("Scoreboard"); ok(document.querySelectorAll("li").length >= 6, "scoreboard lists scores"); go("Back");
      go("How to play"); ok(document.body.textContent.includes("LANTERN KEEP"), "help"); go("Back");
      return "OK: 7 games played, " + said.length + " messages spoken";
    })()`);
  } catch (e) { out = "FAIL " + e.message; }
  console.log(out, errors);
  app.exit(out.startsWith("OK") && !errors.length ? 0 : 1);
});
