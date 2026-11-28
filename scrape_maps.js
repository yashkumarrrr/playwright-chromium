const fs = require("fs");
const { chromium } = require("playwright");

const QUERY = process.argv[2];
const MAX_RESULTS = parseInt(process.argv[3] || "30", 10);

if (!QUERY) {
  console.error('Usage: node scrape_maps.js "<search query>" [max_results]');
  console.error('Example: node scrape_maps.js "Fruit and Vegetable Importer Dubai" 30');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const escapeCsv = (val) => `"${String(val || "").replace(/\r?\n|\r/g, " ").replace(/"/g, '""').trim()}"`;

async function run() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: "en-US"
  });
  const page = await context.newPage();

  console.log(`🔍 Searching Google Maps for: "${QUERY}"...`);
  await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(QUERY)}`, {
    waitUntil: "domcontentloaded",
    timeout: 30000
  });
  await sleep(4000);

  // Dismiss Google cookie consent popup if it appears
  const acceptBtn = page.locator('button:has-text("Accept all"), button:has-text("Reject all")').first();
  if ((await acceptBtn.count()) > 0) {
    await acceptBtn.click().catch(() => {});
    await sleep(2000);
  }

  // Scroll the left results panel until we have enough place links
  const feed = page.locator('div[role="feed"]');
  await feed.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});

  const placeUrls = new Set();
  let staleScrolls = 0;

  while (placeUrls.size < MAX_RESULTS && staleScrolls < 6) {
    const links = await page.locator('a[href*="/maps/place/"]').evaluateAll((els) =>
      els.map((el) => el.href)
    );

    const prevSize = placeUrls.size;
    links.forEach((l) => placeUrls.add(l));

    if (placeUrls.size === prevSize) {
      staleScrolls++;
    } else {
      staleScrolls = 0;
    }

    // Scroll down inside the results feed
    await feed.evaluate((el) => el.scrollBy(0, 1500)).catch(() => {});
    await sleep(2000);
  }

  const urls = Array.from(placeUrls).slice(0, MAX_RESULTS);
  console.log(`✅ Found ${urls.length} places. Extracting phone numbers & websites...`);

  const leads = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
      await sleep(2500);

      const name = await page.locator("h1").first().innerText().catch(() => "");
      const category = await page.locator("button.DkEaL").first().innerText().catch(() => "");
      const phone = await page
        .locator('button[data-item-id^="phone:tel:"]')
        .first()
        .getAttribute("aria-label")
        .then((v) => (v ? v.replace(/^Phone:\s*/i, "").trim() : ""))
        .catch(() => "");
      const website = await page
        .locator('a[data-item-id="authority"]')
        .first()
        .getAttribute("href")
        .catch(() => "");
      const address = await page
        .locator('button[data-item-id="address"]')
        .first()
        .getAttribute("aria-label")
        .then((v) => (v ? v.replace(/^Address:\s*/i, "").trim() : ""))
        .catch(() => "");

      if (!name) continue;

      leads.push({ name, category, phone, website, address, url });
      console.log(`[${i + 1}/${urls.length}] ${name} | 📞 ${phone || "No phone"} | 🌐 ${website || "No site"}`);
    } catch (err) {
      console.error(`[${i + 1}/${urls.length}] Skipped: ${err.message}`);
    }
  }

  // Save to CSV
  const safeName = QUERY.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const outFile = `maps_${safeName}.csv`;

  const headers = ["Name", "Category", "Phone", "Website", "Address", "Maps URL"];
  const rows = leads.map((l) =>
    [l.name, l.category, l.phone, l.website, l.address, l.url].map(escapeCsv).join(",")
  );
  fs.writeFileSync(outFile, [headers.join(","), ...rows].join("\n"), "utf8");

  console.log(`\n🚀 Done! Saved ${leads.length} leads to ${outFile}`);
  await browser.close();
}

run();
