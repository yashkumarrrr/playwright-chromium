# Apex Outreach Automation

Node.js + Playwright automation suite for B2B lead scraping (Google Maps), website email enrichment, and cold outreach (Email & Instagram).

## Setup

    npm install
    npx playwright install chromium

*(For CI/CD or a clean install on a new machine, use `npm ci` instead of `npm install`.)*

---

## Scripts Overview

| Script | Purpose | Input | Output |
| :--- | :--- | :--- | :--- |
| `scrape_maps.js` | Scrapes business names, phones, websites, and addresses from Google Maps | Search query + max count | `maps_<query>.csv` |
| `enrich_emails.js` | Visits each website in a Maps CSV and extracts business emails | `maps_<query>.csv` | `enriched_maps_<query>.csv` |
| `send_emails.js` | Sends personalized cold emails via Gmail with deduplication (`sent_emails.txt`) | `enriched_*.csv` | Sends emails + updates log |
| `auto_dm.js` | Sends automated Instagram DMs to profile URLs in a CSV | Leads CSV + `cookies.json` | Sends DMs |

---

## Full Pipeline Usage

### 1. Scrape Google Maps Leads
Pass any `"<niche> <city>"` query and the maximum number of results:

    node scrape_maps.js "Fruit and Vegetable Importer Dubai" 30

*Output:* `maps_fruit_and_vegetable_importer_dubai.csv`

### 2. Enrich Leads with Emails
Visits each business website (and `/contact` page) to pull `info@`, `sales@`, `import@`, or `procurement@` emails:

    node enrich_emails.js maps_fruit_and_vegetable_importer_dubai.csv

*Output:* `enriched_maps_fruit_and_vegetable_importer_dubai.csv`

### 3. Send Automated Cold Emails
Requires a Gmail **16-character App Password** (Google Account → Security → 2-Step Verification → App passwords).

    GMAIL_USER="your_outreach_email@gmail.com" \
    GMAIL_APP_PASS="xxxx xxxx xxxx xxxx" \
    node send_emails.js enriched_maps_fruit_and_vegetable_importer_dubai.csv

* Automatically skips anyone already logged in `sent_emails.txt`.
* Caps at 25 emails/run with 30–60s random delays.

### 4. Instagram Auto DM (Optional)
Export your logged-in Instagram cookies to `cookies.json`, then run:

    node auto_dm.js path/to/leads.csv

---

## Safety & Best Practices
* **Never commit secrets:** Keep `.env`, `cookies.json`, `sent_emails.txt`, `*.csv`, and `node_modules/` in `.gitignore`.
* **Gmail limits:** Use a secondary Gmail account (not your primary inbox). Start at **10–15 emails/day** on a new account and stay under **25/day**.
* **Google Maps:** Keep scrapes to **30–50 listings per run** to avoid temporary CAPTCHAs.
