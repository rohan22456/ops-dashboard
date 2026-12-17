'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { clean, buildReport } = require('./lib/data');

const FILE = path.join(__dirname, 'data', 'service-usage.json');
const SOURCE = 'https://hiring.id8devhub.com/datasets/service-usage.json';

async function loadRaw() {
  if (!fs.existsSync(FILE)) { // first run: fetch the dataset so `npm start` is the only command needed
    console.log('Downloading dataset...');
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`Download failed (${res.status}). Save the file to ${FILE} and retry.`);
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, await res.text());
  }
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}

(async () => {
  const cleaned = clean(await loadRaw());
  const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/usage') {
      const p = Object.fromEntries(url.searchParams);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(buildReport(cleaned, p)));
    }
    if (url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page); }
    res.writeHead(404); res.end('Not found');
  }).listen(process.env.PORT || 3000, () => console.log(`Dashboard: http://localhost:${process.env.PORT || 3000}`));
})().catch((e) => { console.error(e.message); process.exit(1); });
