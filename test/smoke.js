'use strict';
// Production smoke test over wss: hello -> create room -> add AI -> start -> snapshots -> build -> leave
const WebSocket = require('ws');
const URL = process.env.URL || 'wss://nexara.cssltd.ai/ws';
const ws = new WebSocket(URL);
const send = (m) => ws.send(JSON.stringify(m));
let snaps = 0, me = -1, built = false, q = 1, hq = null;
const done = (ok, msg) => { console.log((ok ? 'SMOKE PASS ' : 'SMOKE FAIL ') + msg); send({ t: 'leave' }); setTimeout(() => process.exit(ok ? 0 : 1), 300); };
ws.on('open', () => send({ t: 'hello', name: 'SmokeTest' }));
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.t === 'welcome') send({ t: 'quick', ais: 1, difficulty: 'easy' });
  if (m.t === 'start') me = m.me;
  if (m.t === 'snap') {
    snaps++;
    if (!hq) hq = m.b.find((b) => b[1] === 'hq' && b[2] === me);
    if (snaps === 5 && hq) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) send({ t: 'cmd', q: q++, c: { t: 'build', type: 'outpost', x: hq[3] + dx, y: hq[4] + dy, auto: true } });
    }
    if (snaps > 25) done(built, `snapshots=${snaps} me=${me} buildingAccepted=${built} tick=${m.tick}`);
  }
  if (m.t === 'res' && m.res.ok) built = true;
});
ws.on('error', (e) => done(false, String(e)));
setTimeout(() => done(false, 'timeout snaps=' + snaps), 20000);
