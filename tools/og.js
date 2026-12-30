// Draw a share picture (1200x630) for each guide, shown when a guide link is posted on Facebook, in a text message and so on.
// Usage: node tools/og.js   (needs Playwright). Reads the guide list from tools/build.py and writes assets/og/<name>.jpg.
// Run it after adding a guide or changing a guide's title, then run tools/build.py, which points each guide at its picture.
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const guides = JSON.parse(execFileSync("python3", ["-c",
  "import json,sys; sys.path.insert(0,'tools'); import build; print(json.dumps([[g[0],g[1],g[2]] for g in build.GUIDES]+[[k,v[0],v[1]] for k,v in build.OG_EXTRA.items()]))"], { cwd: ROOT }));
const photos = JSON.parse(execFileSync("python3", ["-c", "import json,sys; sys.path.insert(0,'tools'); import build; print(json.dumps(build.GUIDE_PHOTOS))"], { cwd: ROOT }));
const font = (f) => "data:font/woff2;base64," + fs.readFileSync(path.join(ROOT, "assets/fonts", f)).toString("base64");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function page(section, title, photo) {
  const img = photo ? "data:image/webp;base64," + fs.readFileSync(path.join(ROOT, "assets/photos", photo + "-1200.webp")).toString("base64") : "";
  const size = title.length > 60 ? 54 : title.length > 40 ? 62 : 70;
  return `<!doctype html><html><head><style>
@font-face { font-family: L; src: url(${font("lexend-latin-700-normal.woff2")}); font-weight: 700; }
@font-face { font-family: L; src: url(${font("lexend-latin-600-normal.woff2")}); font-weight: 600; }
@font-face { font-family: A; src: url(${font("atkinson-hyperlegible-latin-400-normal.woff2")}); }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; color: #fff; font-family: L;
  background: radial-gradient(110% 120% at 100% 40%, #1d4ed8 0, transparent 55%), radial-gradient(90% 120% at 0 100%, #0f766e 0, transparent 60%), #0d1b3d; }
.wrap { position: absolute; inset: 0; padding: 72px; display: flex; gap: 56px; align-items: center; }
.text { flex: 1; display: flex; flex-direction: column; gap: 30px; }
.brand { display: flex; align-items: center; gap: 18px; font-weight: 600; font-size: 30px; }
.mark { width: 60px; height: 60px; border-radius: 16px; background: #14b8a6; display: grid; place-items: center; color: #0d1b3d; }
.mark svg { width: 38px; height: 38px; }
.sec { display: inline-block; align-self: flex-start; background: rgba(20, 184, 166, .18); border: 2px solid #2dd4bf; color: #99f6e4; border-radius: 999px; padding: 8px 22px; font-weight: 600; font-size: 24px; }
h1 { font-weight: 700; font-size: ${photo ? size - 8 : size}px; line-height: 1.12; }
.foot { font-family: A; font-size: 24px; color: #b9c6de; }
.photo { width: 400px; height: 486px; border-radius: 28px; background: url(${img}) center/cover; box-shadow: 0 24px 60px rgba(0, 0, 0, .45); flex: none; }
</style></head><body><div class="wrap"><div class="text">
<div class="brand"><span class="mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 5v3M5.6 9.1l1.8 1.5M18.4 9.1l-1.8 1.5"/></svg></span>Public Pension Planner</div>
<span class="sec">${esc(section)}</span>
<h1>${esc(title)}</h1>
<p class="foot">Plain English, from the official rules. Free.</p>
</div>${photo ? '<div class="photo"></div>' : ""}</div></body></html>`;
}

(async () => {
  const out = path.join(ROOT, "assets/og");
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [href, section, title] of guides) {
    const name = href.replace(/\/$/, "").split("/").pop();
    await p.setContent(page(section, title, photos[href]), { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(out, name + ".jpg"), type: "jpeg", quality: 82 });
    console.log("drew assets/og/" + name + ".jpg");
  }
  await browser.close();
})();
