import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

mkdirSync("/tmp/bor-shots", { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE", m.text());
});

await page.goto("http://127.0.0.1:5173/?shot=1&main=1", { waitUntil: "networkidle" });
await page.waitForTimeout(900);

const info = () => page.evaluate(() => window.__bor.info());
async function drive(x, y, steps) {
  await page.evaluate(([x, y]) => window.__bor.hold(x, y), [x, y]);
  await page.evaluate((n) => window.__bor.step(n), steps);
  await page.waitForTimeout(80);
}
async function shot(name) {
  await page.evaluate(() => window.__bor.hold(0, 0));
  await page.evaluate(() => window.__bor.step(2));
  await page.waitForTimeout(320);
  await page.screenshot({ path: `/tmp/bor-shots/${name}.png` });
  const i = await info();
  console.log(name, { depth: i.depth, status: i.status, hull: Math.round(i.hull), fuel: Math.round(i.fuel), cargo: i.cargo, px: i.px, py: i.py, bossY: i.bossY });
}

async function descend(untilDepth, stopPy = -999) {
  for (let i = 0; i < 180; i++) {
    const s = await info();
    if (!s || s.status !== "run") return s;
    if (s.depth >= untilDepth || s.py <= stopPy) return s;
    if (s.fuel < 28 && s.py > -20) await drive(0, 1, 50);
    else await drive(0, -1, 28);
  }
  return info();
}

console.log("start", await info().then((s) => ({ depth: s.depth, fuel: s.fuel, py: s.py })));

await descend(28);
await page.evaluate(() => window.__bor.hold(0, -1));
await page.waitForTimeout(500);
await page.evaluate(() => window.__bor.hold(0, 0));
await page.evaluate(() => window.__bor.closeup(true));
await page.waitForTimeout(400);
await page.screenshot({ path: "/tmp/bor-shots/bor.png" });
console.log("bor closeup", await info().then((s) => ({ depth: s.depth, py: s.py })));
await page.evaluate(() => window.__bor.closeup(false));

await descend(36);
await page.evaluate(() => window.__bor.hold(0, -1));
await page.waitForTimeout(1100);
await page.screenshot({ path: "/tmp/bor-shots/bor-sedang.png" });
console.log("drilling", await info().then((s) => ({ depth: s.depth, py: s.py, status: s.status })));
await page.evaluate(() => window.__bor.hold(0, 0));
console.log("drilling", await info().then((s) => ({ depth: s.depth, py: s.py, status: s.status })));
await page.evaluate(() => window.__bor.hold(0, 0));

await descend(70);
await shot("atas");
await descend(120);
await shot("tengah");

for (let i = 0; i < 500; i++) {
  const cur = await info();
  if (!cur || cur.status !== "run") break;
  if (cur.py <= cur.bossY + 5.4) break;
  if (cur.fuel < 16) {
    await drive(0, 1, 40);
    continue;
  }
  await drive(Math.abs(cur.px - 0.5) > 0.3 ? Math.sign(0.5 - cur.px) : 0, -1, 6);
}
await page.evaluate(() => window.__bor.hold(0, 0));
await page.waitForTimeout(700);
await shot("gua");
console.log("final", await info().then((s) => ({ depth: s.depth, status: s.status, hull: s.hull, fuel: s.fuel, py: s.py, bossY: s.bossY })));
await browser.close();
