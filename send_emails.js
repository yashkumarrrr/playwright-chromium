const fs = require("fs");
const nodemailer = require("nodemailer");

const CSV_FILE = process.argv[2];
const GMAIL_USER = (process.env.GMAIL_USER || "").trim();
const GMAIL_APP_PASS = (process.env.GMAIL_APP_PASS || "").trim();

if (!CSV_FILE || !fs.existsSync(CSV_FILE) || !GMAIL_USER || !GMAIL_APP_PASS) {
  console.error('Usage: GMAIL_USER="you@gmail.com" GMAIL_APP_PASS="xxxx xxxx xxxx xxxx" node send_emails.js <enriched_csv>');
  process.exit(1);
}

const MAX_EMAILS = 25;
const LOG_FILE = "sent_emails.txt";
const sentSet = new Set(
  fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, "utf8").split("\n").map((l) => l.trim()).filter(Boolean) : []
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randomDelay = () => sleep(30000 + Math.floor(Math.random() * 30000));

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

async function run() {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASS }
  });

  const rows = fs.readFileSync(CSV_FILE, "utf8").split("\n").slice(1).filter(Boolean).map(parseCsvLine);
  let sentCount = 0;

  for (const [name, , , email] of rows) {
    if (sentCount >= MAX_EMAILS) break;
    if (!email || sentSet.has(email.toLowerCase())) continue;

    const subject = `Direct India/China sourcing quote – ${name}`;
    const text =
      `Hi ${name} team,\n\n` +
      `We work directly with vetted factories and packhouses in India & China to help importers and wholesalers cut out middleman margins.\n\n` +
      `Are you currently taking quotes for the upcoming quarter, or is there a buyer on your team I should send our rate sheet to?\n\n` +
      `Best,\nYash`;

    try {
      await transporter.sendMail({ from: GMAIL_USER, to: email, subject, text });
      sentSet.add(email.toLowerCase());
      fs.appendFileSync(LOG_FILE, `${email.toLowerCase()}\n`);
      sentCount++;
      console.log(`✅ [${sentCount}/${MAX_EMAILS}] Sent to ${email} (${name})`);
      await randomDelay();
    } catch (err) {
      console.error(`❌ Failed to email ${email}:`, err.message);
    }
  }

  console.log(`\n🚀 Batch complete. Sent ${sentCount} emails.`);
}

run();
