// Screenshots of the shell for every role at phone and desktop size.
// Usage: npm run dev (in another terminal), then `node scripts/shots.mjs [baseUrl] [outDir]`.
import { chromium } from "playwright";

const base = process.argv[2] || "http://localhost:5173";
const out = process.argv[3] || "../docs/shots";
const sizes = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];
const pages = [
  ["admin", "/?role=admin"],
  ["trainer", "/?role=trainer"],
  ["learner", "/?role=learner"],
  ...(process.env.EXTRA ? process.env.EXTRA.split(",").map((p) => [p.replace(/\W+/g, "-").replace(/^-|-$/g, ""), p]) : []),
];

const browser = await chromium.launch();
for (const size of sizes) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && console.error(`[${size.name}] console:`, m.text()));
  for (const [name, path] of pages) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForSelector("h1");
    await page.evaluate(() => document.fonts.ready);
    const file = `${out}/shell-${name}-${size.name}.png`;
    await page.screenshot({ path: file });
    console.log(file);
  }
  await ctx.close();
}
await browser.close();
