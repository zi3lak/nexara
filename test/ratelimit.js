'use strict';
// Rate limit test: 40 messages per second per client, also after a reconnect adopts an old identity.
// PORT=8133 node server/index.js &  URL=ws://127.0.0.1:8133/ws node test/ratelimit.js
const WebSocket = require('ws');
const URL = process.env.URL || 'ws://127.0.0.1:8131/ws';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

function client(name, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(URL);
    const c = { ws, name, msgs: [], token: null };
    c.send = (m) => ws.send(JSON.stringify(m));
    ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t !== 'snap') c.msgs.push(m); if (m.t === 'welcome') { c.token = m.token; c.id = m.id; resolve(c); } });
    ws.on('open', () => c.send({ t: 'hello', name, token }));
  });
}
// count answers to a burst of N cheap commands sent inside one second (each 'cmd' gets one 'res')
async function burst(c, n) {
  const before = c.msgs.filter((m) => m.t === 'res').length;
  for (let i = 0; i < n; i++) c.send({ t: 'cmd', c: { t: 'nop' }, q: 1000 + i });
  await sleep(700);
  return c.msgs.filter((m) => m.t === 'res').length - before;
}

(async () => {
  const A = await client('RateA');
  A.send({ t: 'quick', opponents: 1, difficulty: 'easy' });
  await new Promise((r) => { const iv = setInterval(() => { if (A.msgs.some((m) => m.t === 'start')) { clearInterval(iv); r(); } }, 50); });
  await sleep(1100);
  const n1 = await burst(A, 120);
  ok(n1 > 0 && n1 <= 40, `fresh socket: ${n1} of 120 answered (limit 40/s)`);
  // drop the socket and reconnect with the same token: the server adopts the old identity
  const tok = A.token; A.ws.terminate();
  await sleep(400);
  const B = await client('RateA', tok);
  ok(B.id === A.id, 'reconnect adopted the old identity');
  await sleep(1100);
  const n2 = await burst(B, 120);
  ok(n2 > 0 && n2 <= 40, `after reconnect: ${n2} of 120 answered (limit still enforced)`);
  B.ws.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL RATE LIMIT CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
