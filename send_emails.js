const fs = require("fs");
const nodemailer = require("nodemailer");

const CSV_FILE = process.argv[2];
const GMAIL_USER = (process.env.GMAIL_USER || "").trim();
const GMAIL_APP_PASS = (process.env.GMAIL_APP_PASS || "").trim();
const SHEET_URL = (process.env.SHEET_URL || "PASTE_YOUR_APPS_SCRIPT_EXEC_URL_HERE").trim();

if (!CSV_FILE || !fs.existsSync(CSV_FILE) || !GMAIL_USER || !GMAIL_APP_PASS) {
  console.error(
    'Usage: GMAIL_USER="you@gmail.com" GMAIL_APP_PASS="xxxx xxxx xxxx xxxx" SHEET_URL="https://script.google.com/macros/s/.../exec" node send_emails.js <enriched_csv>'
  );
  process.exit(1);
}

const MAX_EMAILS = 25;
const LOG_FILE = "sent_emails.txt";
const sentSet = new Set(
  fs.existsSync(LOG_FILE)
    ? fs.readFileSync(LOG_FILE, "utf8").split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter(Boolean)
    : []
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

async function logToSheet({ name, email, status }) {
  if (!SHEET_URL || SHEET_URL.startsWith("PASTE_")) return;

  const params = new URLSearchParams({
    type: "outreach",
    name,
    email,
    status,
    followup1: "Pending",
    followup2: "Pending"
  });

  try {
    const res = await fetch(SHEET_URL, {
      method: "POST",
      body: params,
      redirect: "follow"
    });
    const body = (await res.text()).trim();
    if (body !== "OK") {
      console.warn(`⚠️ Sheet log warning for ${email}: ${body.slice(0, 120)}`);
    }
  } catch (err) {
    console.warn(`⚠️ Could not log ${email} to sheet:`, err.message);
  }
}

async function run() {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASS }
  });

  const rows = fs
    .readFileSync(CSV_FILE, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map(parseCsvLine);

  let sentCount = 0;

  for (const row of rows) {
    if (sentCount >= MAX_EMAILS) break;

    const name = (row[0] || "").trim();
    const email = (row[3] || "").trim().toLowerCase();
    if (!email || sentSet.has(email)) continue;

    const subject = `Direct India/China sourcing quote – ${name}`;
    const text =
      `Hi ${name} team,\n\n` +
      `We source directly from audited factories and packhouses in India and China—helping importers and wholesalers cut 10–15% in trading-company markups with itemized landed quotes in 48 hours.\n\n` +
      `Are you benchmarking suppliers for next quarter, or is there a buyer on your team I should send a quick blind quote or rate sheet to?\n\n` +
      `Best,\n` +
      `Yash\n` +
      `Apex Direct\n` +
      `https://apexdirect.vercel.app/`;

    try {
      await transporter.sendMail({ from: GMAIL_USER, to: email, subject, text });

      sentSet.add(email);
      fs.appendFileSync(LOG_FILE, `${email}\n`);
      sentCount++;
      console.log(`✅ [${sentCount}/${MAX_EMAILS}] Sent to ${email} (${name})`);

      await logToSheet({ name, email, status: "First Outreach Sent" });

      if (sentCount < MAX_EMAILS) await randomDelay();
    } catch (err) {
      console.error(`❌ Failed to email ${email}:`, err.message);
    }
  }

  console.log(`\n🚀 Batch complete. Sent ${sentCount} emails.`);
}

run();
