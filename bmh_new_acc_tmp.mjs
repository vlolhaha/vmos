import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const local = 'bmh' + Math.random().toString(36).slice(2, 9);
const email = local + '@hquaml.de5.net';
const password = 'Bmh@' + Math.random().toString(36).slice(2, 10) + 'A1';
console.log('EMAIL', email, 'PASS', password);

const decodeQp = (raw) => raw.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

async function waitCode(timeoutMs = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(3000);
    if (!fs.existsSync('/tmp/ws_mail.log')) continue;
    const lines = fs.readFileSync('/tmp/ws_mail.log', 'utf8').trim().split('\n');
    for (const l of lines.reverse()) {
      try {
        const m = JSON.parse(l);
        if (!String(m.to || '').includes(email)) continue;
        const dec = decodeQp(String(m.raw || ''));
        const mm = dec.match(/verification code is:?[^0-9]{0,200}(\d{6})/i) || dec.match(/\b(\d{6})\b/g)?.pop();
        if (mm) return typeof mm === 'string' ? mm : mm[1];
      } catch { /* ignore */ }
    }
  }
  return null;
}

const browser = await puppeteer.launch({
  executablePath: '/opt/pw-browsers/chrome/linux-158.0.8127.107/chrome-linux64/chrome',
  headless: false,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-blink-features=AutomationControlled'],
  ignoreDefaultArgs: ['--enable-automation'],
});
const [page] = await browser.pages();
const apiLog = [];
let reg = null;
page.on('response', async (res) => {
  if (/\/api\/register$/.test(res.url())) {
    try { reg = { status: res.status(), body: await res.text() }; } catch { /* ignore */ }
  }
});
page.on('response', async (res) => {
  const u = res.url();
  if (/\/api\//.test(u)) {
    try {
      const t = await res.text();
      apiLog.push({ url: u, status: res.status(), body: t.slice(0, 500) });
    } catch { /* ignore */ }
  }
});
await page.setViewport({ width: 1280, height: 900 });
await page.goto('https://cloud.bmhien.xyz/register', { waitUntil: 'domcontentloaded', timeout: 120000 });
await sleep(9000);

await page.type('input[name=email]', email, { delay: 10 });
await page.type('input[name=password]', password, { delay: 10 });
await page.click('input[name=accept_terms]').catch(() => {});
await sleep(15000);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /create account/i.test((x.innerText || '').trim()));
  b?.click();
});
await sleep(4000);
console.log('REG', JSON.stringify(reg));

const code = await waitCode();
console.log('CODE', code);
if (!code) { await browser.close(); process.exit(1); }

const signupId = reg ? (JSON.parse(reg.body).signup_id || '') : '';
const verify = await page.evaluate(async (sid, c) => {
  const r = await fetch('/api/register/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signup_id: sid, code: c }) });
  return r.status + ' ' + (await r.text()).slice(0, 200);
}, signupId, code).catch((e) => e.message);
console.log('VERIFY', verify);
await sleep(4000);

// tìm menu referral/invite
await page.goto('https://cloud.bmhien.xyz/', { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
await sleep(5000);
const meCheck = await page.evaluate(async () => { const r = await fetch('/api/me'); return r.status + ' ' + (await r.text()).slice(0, 120); }).catch((e) => e.message);
console.log('ME', meCheck);
const menuClicked = await page.evaluate(() => {
  const els = [...document.querySelectorAll('a,button,div,span,li')].filter((e) => e.offsetParent);
  const el = els.find((e) => /referral|invite|mời|giới thiệu|rewards/i.test((e.innerText || '').trim()) && (e.innerText || '').trim().length < 40);
  if (el) { el.click(); return (el.innerText || '').trim(); }
  return null;
});
console.log('MENU', menuClicked);
await sleep(8000);
const pageText = await page.evaluate(() => (document.body.innerText || '').slice(0, 800));
console.log('PAGETEXT', JSON.stringify(pageText));

const ls = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).map(([k, v]) => [k, String(v).slice(0, 80)])));
console.log('LS', JSON.stringify(ls).slice(0, 600));
for (const a of apiLog.slice(-10)) console.log('API', a.url, a.status, a.body.slice(0, 200));

fs.appendFileSync('/tmp/bmh_new_accounts.txt', `${email}|${password}\n`);
await browser.close();
process.exit(0);
