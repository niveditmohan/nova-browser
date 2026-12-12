// Downloads a hosts-format blocklist and writes blocklist.txt (one domain per line).
// Usage: npm run update-blocklist [-- <https-url>]
const fs = require('fs');
const path = require('path');

const URL_ = process.argv[2] || 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts';

(async () => {
  if (!/^https:\/\//.test(URL_)) throw new Error('List URL must start with https://');
  const res = await fetch(URL_);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  const domains = new Set();
  for (let line of text.split('\n')) {
    line = line.split('#')[0].trim();
    if (!line) continue;
    const p = line.split(/\s+/);
    const host = (p.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(p[0]) ? p[1] : p.length === 1 ? p[0] : '').toLowerCase();
    if (host.includes('.') && /^[a-z0-9.-]+$/.test(host)) domains.add(host);
  }
  if (domains.size < 100) throw new Error('No domains found in that list');
  fs.writeFileSync(path.join(__dirname, '..', 'blocklist.txt'), [...domains].sort().join('\n'));
  console.log(domains.size.toLocaleString() + ' domains written to blocklist.txt');
})().catch((e) => { console.error(e.message); process.exit(1); });
