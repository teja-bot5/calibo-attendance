// Screenshots at 390×844 and 1440×900 against the running dev servers (vite + API with seed data).
// Usage: node scripts/shots.mjs <name> <role|-> <path> [<name> <role|-> <path> …]
//   role: admin | trainer | learner signs in as the seeded demo account; "-" stays signed out.
//   Env: BASE (default http://localhost:5173), OUT (default ../docs/shots), FULL=1 for full-page,
//        MOTION=1 to keep animations (default: reduced motion, so shots are stable),
//        SIZES=360x780,768x1024 to shoot other sizes (default 390x844,1440x900), DPR (default 2).
// Writes <OUT>/<name>-390.png and <OUT>/<name>-1440.png.
import { chromium } from "playwright";

const base = process.env.BASE || "http://localhost:5173";
const out = process.env.OUT || "../docs/shots";
const DEMO = { admin: "admin@calibo.demo", trainer: "ravi.trainer@calibo.demo", learner: "priya@calibo.demo" };
const sizes = (process.env.SIZES || "390x844,1440x900").split(",").map((s) => {
  const [width, height] = s.split("x").map(Number);
  return { name: String(width), width, height };
});

const args = process.argv.slice(2);
const jobs = [];
for (let i = 0; i + 2 < args.length; i += 3) jobs.push({ name: args[i], role: args[i + 1], path: args[i + 2] });

async function tokenFor(role) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: DEMO[role], password: "Calibo@123" }),
  });
  if (!res.ok) throw new Error(`login ${role}: ${res.status}`);
  return (await res.json()).access_token;
}

const browser = await chromium.launch();
for (const size of sizes) {
  for (const job of jobs) {
    const ctx = await browser.newContext({
      viewport: size,
      deviceScaleFactor: Number(process.env.DPR || 2),
      reducedMotion: process.env.MOTION ? "no-preference" : "reduce",
    });
    if (job.role !== "-") {
      const token = await tokenFor(job.role);
      await ctx.addInitScript((t) => localStorage.setItem("calibo.token", t), token);
    }
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && console.error(`[${size.name} ${job.name}] console:`, m.text()));
    page.on("pageerror", (e) => console.error(`[${size.name} ${job.name}] pageerror:`, e.message));
    await page.goto(base + job.path, { waitUntil: "networkidle" });
    await page.waitForSelector("h1", { timeout: 10000 }).catch(() => console.error(`[${job.name}] no h1`));
    if (process.env.CLICK) await page.locator(process.env.CLICK).first().click().catch(() => console.error(`[${job.name}] no ${process.env.CLICK}`));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    const file = `${out}/${job.name}-${size.name}.png`;
    await page.screenshot({ path: file, fullPage: Boolean(process.env.FULL) });
    console.log(file);
    await ctx.close();
  }
}
await browser.close();
