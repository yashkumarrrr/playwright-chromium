const fs = require("fs");
const { chromium } = require("playwright");

const CSV_FILE = process.argv[2];
const SESSION_ID = (process.env.IG_SESSION_ID || "").trim();

if (!CSV_FILE || !fs.existsSync(CSV_FILE)) {
  console.error("Usage: IG_SESSION_ID='your_cookie' node auto_dm.js <path-to-csv>");
  process.exit(1);
}
if (!SESSION_ID) {
  console.error("Missing IG_SESSION_ID environment variable.");
  process.exit(1);
}

const MAX_DMS = 15;
const OPENERS = [
  "hey saw your brand—we connect fba founders directly with vetted factories in india & china to beat alibaba margins. open to seeing factory quotes?",
  "hey quick question—are you currently sourcing from alibaba or direct factories? we help fba brands cut landed costs via vetted india/china factories.",
  "hey love what you're building. we run direct-to-factory sourcing in india & china for fba sellers—happy to send a quick quote comparison if you're open."
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randomDelay = () => sleep(45000 + Math.floor(Math.random() * 75000));

async function run() {
  const lines = fs.readFileSync(CSV_FILE, "utf8").split("\n").slice(1);
  const igUrls = lines
    .filter((l) => l.toLowerCase().includes("instagram.com/"))
    .map((l) => (l.match(/https?:\/\/(?:www\.)?instagram\.com\/[^",\s]+/i) || [])[0])
    .filter((url) => {
      if (!url) return false;
      // Skip posts, reels, topic pages, and tags—keep only real user profiles
      return !/instagram\.com\/(p|reel|reels|popular|explore|tags|stories|tv)\//i.test(url);
    })
    .slice(0, MAX_DMS);

  if (igUrls.length === 0) {
    console.log("No real Instagram profile URLs found in this CSV.");
    return;
  }

  console.log(`Found ${igUrls.length} real Instagram profiles.`);

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  await context.addCookies([
    {
      name: "sessionid",
      value: SESSION_ID,
      domain: ".instagram.com",
      path: "/",
      httpOnly: true,
      secure: true
    }
  ]);

  const page = await context.newPage();

  for (const url of igUrls) {
    try {
      console.log(`Opening: ${url}`);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await sleep(5000);

      const notNow = page.locator('button:has-text("Not Now")').first();
      if ((await notNow.count()) > 0) await notNow.click().catch(() => {});

      const msgBtn = page.locator('div[role="button"]:has-text("Message")').first();
      if ((await msgBtn.count()) === 0) {
        console.log("No Message button—skipping.");
        continue;
      }

      await msgBtn.click();
      await sleep(4000);

      const input = page.locator('div[role="textbox"]').first();
      await input.waitFor({ state: "visible", timeout: 10000 });

      const text = OPENERS[Math.floor(Math.random() * OPENERS.length)];
      await input.click();
      await page.keyboard.type(text, { delay: 45 });
      await sleep(1000);
      await page.keyboard.press("Enter");

      console.log(`✅ DM sent to ${url}`);
      await randomDelay();
    } catch (err) {
      console.error(`❌ Failed on ${url}:`, err.message);
    }
  }

  console.log("Batch complete.");
  await browser.close();
}

run();
