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
      ok(btns().length === 7, "menu has 5 games, settings and help");
      for (const g of GAMES) {
        go(g.name); go("Learn the sounds"); ok(btns().length > 10, "sound list"); btns()[0].click(); go("Back");
        go("Play"); await tick(300);
        ok(document.querySelector("canvas"), "canvas");
        for (const k of ["ArrowRight", "ArrowUp", " ", "l", "s", "ArrowLeft"]) { document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); await tick(120); }
        go("Look"); await tick(500);
        go("Pause"); ok(document.title.startsWith("Paused") || document.querySelector("h1").textContent === "Paused", "paused"); go("Resume"); await tick(200);
        go("Pause"); go("Quit to the menu");
        ok(document.title.startsWith("Sona Arcade Quest"), "back at menu");
      }
      go("Settings"); document.querySelectorAll("input[type=checkbox]")[4].click(); go("Back");
      go("How to play"); ok(document.body.textContent.includes("LANTERN KEEP"), "help"); go("Back");
      return "OK: 5 games played, " + said.length + " messages spoken";
    })()`);
  } catch (e) { out = "FAIL " + e.message; }
  console.log(out, errors);
  app.exit(out.startsWith("OK") && !errors.length ? 0 : 1);
});
