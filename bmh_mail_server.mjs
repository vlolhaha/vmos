// Mail hook + WebSocket server cho Cloudflare Email Worker (hquaml.de5.net).
// Worker POST /hook {from,to,raw} -> lưu file + broadcast tới WS clients.
import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 8080);
const SECRET = process.env.HOOK_SECRET || '';
const OUT = process.env.MAIL_FILE || '/app/vmos/mails.jsonl';

const wss = new WebSocketServer({ noServer: true });

function broadcast(msg) {
  const text = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(text);
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/hook')) {
    if (SECRET && req.headers['x-hook-secret'] !== SECRET) {
      res.writeHead(401); res.end('bad secret'); return;
    }
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      try {
        const mail = JSON.parse(body);
        const record = { ...mail, received_at: Date.now() };
        fs.appendFileSync(OUT, JSON.stringify(record) + '\n');
        console.log('[hook]', mail.to, '|', (mail.raw || '').split('\n').find((l) => /^Subject:/i.test(l)) || '');
        broadcast({ type: 'mail', ...record });
      } catch (e) {
        console.error('[hook] invalid json:', e.message);
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }
  if (req.url === '/health') { res.writeHead(200); res.end('ok'); return; }
  res.writeHead(404); res.end('not found');
});

server.on('upgrade', (req, socket, head) => {
  if (!req.url.startsWith('/ws')) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.on('message', (d) => { if (d.toString() === 'ping') ws.send('pong'); });
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`[mail-server] listening 0.0.0.0:${PORT}`));
