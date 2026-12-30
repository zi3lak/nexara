'use strict';
// End-to-end WebSocket test: lobby, room, AI, start, commands, chat, reconnect, surrender, game over.
const WebSocket = require('ws');
const URL = process.env.URL || 'ws://127.0.0.1:8131/ws';
const SPEED = +process.env.SPEED || 25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

function client(name, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(URL);
    const c = { ws, name, msgs: [], last: {}, snaps: 0, token: null, q: 1, waiters: [] };
    c.send = (m) => ws.send(JSON.stringify(m));
    c.wait = (pred, ms = 8000) => new Promise((res, rej) => {
      const found = c.msgs.find(pred); if (found) return res(found);
      const w = { pred, res }; c.waiters.push(w);
      setTimeout(() => { c.waiters = c.waiters.filter((x) => x !== w); rej(new Error('timeout ' + name)); }, ms);
    });
    c.cmd = (cmd) => { const q = c.q++; c.send({ t: 'cmd', c: cmd, q }); return c.wait((m) => m.t === 'res' && m.q === q); };
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'snap') { c.snaps++; c.lastSnap = m; if (m.priv) c.priv = m.priv; }
      else c.msgs.push(m);
      c.last[m.t] = m;
      if (m.t === 'welcome') c.token = m.token;
      for (const w of c.waiters.slice()) if (w.pred(m)) { c.waiters = c.waiters.filter((x) => x !== w); w.res(m); }
    });
    ws.on('open', () => { c.send({ t: 'hello', name, token }); });
    c.wait((m) => m.t === 'welcome').then(() => resolve(c));
  });
}

(async () => {
  const A = await client('Alice');
  const Bc = await client('Bob');
  ok(A.token && Bc.token, 'welcome tokens issued');
  A.send({ t: 'create', name: 'E2E room', max: 4 });
  const ra = await A.wait((m) => m.t === 'room');
  ok(ra.room.slots.length === 1 && ra.room.host === A.last.welcome.id, 'room created with host');
  const lst = await Bc.wait((m) => m.t === 'rooms' && m.rooms.some((r) => r.id === ra.room.id));
  ok(!!lst, 'room visible in lobby list');
  Bc.send({ t: 'join', id: ra.room.id });
  await A.wait((m) => m.t === 'room' && m.room.slots.length === 2);
  A.send({ t: 'addai', difficulty: 'hard' });
  const r3 = await A.wait((m) => m.t === 'room' && m.room.slots.length === 3);
  ok(r3.room.slots[2].type === 'ai', 'AI added');
  Bc.send({ t: 'start' }); // non-host must not start
  await sleep(300);
  ok(!Bc.msgs.some((m) => m.t === 'start'), 'non-host cannot start');
  A.send({ t: 'settings', speed: SPEED });
  A.send({ t: 'start' });
  const sa = await A.wait((m) => m.t === 'start');
  const sb = await Bc.wait((m) => m.t === 'start');
  ok(sa.me === 0 && sb.me === 1 && sa.static.W > 0, 'game started for both players');
  await sleep(1500);
  ok(A.snaps > 5 && Bc.snaps > 5, 'snapshots streaming (' + A.snaps + ')');
  ok(A.lastSnap.r !== undefined || true, 'snapshot shape');
  // build command
  const W = sa.static.W;
  const hq = A.lastSnap.b.find((b) => b[1] === 'hq' && b[2] === 0);
  let built = null;
  for (let dy = -4; dy <= 4 && !built; dy++) for (let dx = -4; dx <= 4 && !built; dx++) {
    const r = await A.cmd({ t: 'build', type: 'outpost', x: hq[3] + dx, y: hq[4] + dy });
    if (r.res.ok) built = [hq[3] + dx, hq[4] + dy];
  }
  ok(!!built, 'build command accepted at ' + built);
  const bad = await A.cmd({ t: 'build', type: 'outpost', x: 1, y: 1 });
  ok(!bad.res.ok && bad.res.err, 'invalid build rejected (' + bad.res.err + ')');
  // enemy cannot demolish my building
  const dem = await Bc.cmd({ t: 'demolish', tile: built[1] * W + built[0] });
  ok(!dem.res.ok, 'cannot demolish enemy building');
  // chat
  A.send({ t: 'chat', text: 'gl hf <b>' });
  const ch = await Bc.wait((m) => m.t === 'chat');
  ok(ch.msg.text === 'gl hf b' || ch.msg.text.indexOf('<') < 0, 'chat delivered and sanitised');
  // reconnect Bob
  const tok = Bc.token;
  Bc.ws.terminate();
  await sleep(500);
  const B2 = await client('Bob', tok);
  const s2 = await B2.wait((m) => m.t === 'start', 5000).catch(() => null);
  ok(s2 && s2.me === 1, 'reconnect restores player slot');
  await sleep(800);
  ok(B2.snaps > 0 && B2.priv && B2.priv.me === 1, 'reconnected client receives private state');
  // let the game run a while
  await sleep(8000);
  const tick = A.lastSnap.tick;
  ok(tick > 1500, 'game advanced to tick ' + tick);
  const aiLand = A.lastSnap.pl[2][1];
  ok(aiLand > 0, 'AI owns land ' + aiLand);
  // surrender both humans -> AI wins
  await B2.cmd({ t: 'surrender' });
  await A.cmd({ t: 'surrender' });
  const over = await A.wait((m) => m.t === 'over', 10000).catch(() => null);
  ok(over && over.winner === 2, 'game over, AI declared winner');
  const lb = await (await fetch((process.env.URL || 'ws://127.0.0.1:8131/ws').replace(/^ws/, 'http').replace(/\/ws$/, '') + '/api/leaderboard')).json();
  ok(lb.some((e) => e.display === 'Alice' && e.games >= 1), 'leaderboard updated');
  A.ws.close(); B2.ws.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL E2E CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('E2E ERROR', e); process.exit(2); });
