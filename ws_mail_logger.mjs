// Log mail nhận qua WebSocket hub của Worker vào file, để kiểm tra domain mail.
import WebSocket from 'ws';
import fs from 'node:fs';
const OUT = process.env.WS_MAIL_LOG || '/tmp/ws_mail.log';
const ws = new WebSocket('wss://snowy-cloud-f577.qu4n5s.workers.dev/ws?key=asynctas');
const write = (o) => fs.appendFileSync(OUT, JSON.stringify({ at: Date.now(), ...o }) + '\n');
ws.on('open', () => write({ type: 'open' }));
ws.on('message', (d) => {
  const t = d.toString();
  if (t === 'pong') return;
  try { const m = JSON.parse(t); write(m); } catch { write({ type: 'raw', text: t.slice(0, 500) }); }
});
ws.on('error', (e) => write({ type: 'error', error: e.message }));
ws.on('close', (c) => { write({ type: 'close', code: c }); setTimeout(() => process.exit(0), 500); });
setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000);
