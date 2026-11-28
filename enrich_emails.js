const fs = require("fs");

const INPUT_CSV = process.argv[2];
if (!INPUT_CSV || !fs.existsSync(INPUT_CSV)) {
  console.error("Usage: node enrich_emails.js <maps_csv_file>");
  process.exit(1);
}

// Parse quoted CSV lines safely
function parseCsvLine(line) {
  const res = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
    else if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) { res.push(cur); cur = ""; }
    else cur += ch;
  }
  res.push(cur);
  return res;
}

const escapeCsv = (val) => `"${String(val || "").replace(/\r?\n|\r/g, " ").replace(/"/g, '""').trim()}"`;

function extractBestEmail(html) {
  const matches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const junk = ["wixpress", "sentry", "example.com", "domain.com", "email.com", ".png", ".jpg", ".svg", ".webp"];
  const valid = [...new Set(matches.map((e) => e.toLowerCase()))].filter(
    (e) => !junk.some((j) => e.includes(j))
  );
  // Prefer buyer/business inboxes
  return valid.find((e) => /^(import|purchasing|procurement|sales|info|contact|hello)@/.test(e)) || valid[0] || "";
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" }
    });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  const lines = fs.readFileSync(INPUT_CSV, "utf8").split("\n").filter(Boolean);
  const rows = lines.slice(1).map(parseCsvLine);
  const output = ['"Name","Category","Phone","Email","Website","Address"'];

  let foundCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const [name, category, phone, website, address] = rows[i];
    let email = "";

    if (website && website.startsWith("http")) {
      const base = website.replace(/\/+$/, "");
      let html = await fetchHtml(base);
      email = extractBestEmail(html);

      if (!email) {
        html = await fetchHtml(`${base}/contact`) || (await fetchHtml(`${base}/contact-us`));
        email = extractBestEmail(html);
      }
    }

    if (email) foundCount++;
    console.log(`[${i + 1}/${rows.length}] ${name} -> ${email || "No email"}`);
    output.push([name, category, phone, email, website, address].map(escapeCsv).join(","));
  }

  const outFile = `enriched_${INPUT_CSV.split("/").pop()}`;
  fs.writeFileSync(outFile, output.join("\n"), "utf8");
  console.log(`\n✅ Done! Found ${foundCount} emails. Saved to ${outFile}`);
}

run();
