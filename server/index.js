'use strict';
// NEXARA: Machine Colonies - HTTP + WebSocket server (lobby, rooms, authoritative game loop)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const D = require('../shared/defs');
const { Game } = require('./game');
const { AI } = require('./ai');

const PORT = +process.env.PORT || 8130;
const SPEEDS = [1, 1.5, 2, 3];
if (+process.env.NX_MAX_SPEED > 3) SPEEDS.push(+process.env.NX_MAX_SPEED); // test hook only
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });
const STATS_FILE = path.join(DATA, 'leaderboard.json');
let board = {};
try { board = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8')); } catch (e) { board = {}; }
const saveBoard = () => fs.writeFile(STATS_FILE, JSON.stringify(board, null, 1), () => {});

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.md': 'text/markdown; charset=utf-8' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: clients.size, uptime: process.uptime() | 0 })); }
  if (p === '/api/leaderboard') {
    const list = Object.entries(board).map(([name, s]) => ({ name, ...s })).sort((a, b) => b.wins - a.wins || b.games - a.games).slice(0, 50);
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(list));
  }
  let file;
  if (p === '/shared/defs.js') file = path.join(ROOT, 'shared', 'defs.js');
  else { if (p === '/') p = '/index.html'; else if (p === '/play' || p === '/play/') p = '/play.html'; else if (p === '/docs') { res.writeHead(301, { Location: '/docs/' }); return res.end(); } else if (p.endsWith('/')) p += 'index.html'; file = path.join(PUB, path.normalize(p).replace(/^(\.\.[/\\])+/, '')); }
  if (!file.startsWith(PUB) && !file.endsWith(path.join('shared', 'defs.js'))) { res.writeHead(403); return res.end(); }
  if (path.extname(file) === '.mp4') {
    return fs.stat(file, (err, st) => {
      if (err) { res.writeHead(404); return res.end(); }
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      const head = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
      if (!m) { res.writeHead(200, { ...head, 'Content-Length': st.size }); return fs.createReadStream(file).pipe(res); }
      const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
      fs.createReadStream(file, { start: a, end: b }).pipe(res);
    });
  }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024, perMessageDeflate: { threshold: 512 } });
const clients = new Map(); // id -> client
const tokens = new Map(); // token -> client id
const rooms = new Map();
let roomSeq = 1;
const globalChat = [];

const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const send = (c, m) => { if (c && c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };

function roomInfo(r) {
  return {
    id: r.id, name: r.name, host: r.host, state: r.state, max: r.max, speed: r.speed, priv: r.priv,
    slots: r.slots.map((s) => ({ type: s.type, name: s.name, difficulty: s.difficulty, color: s.color, online: s.type === 'human' ? !!(clients.get(s.cid) && clients.get(s.cid).ws) : true, cid: s.cid })),
  };
}
function lobbyList() { return [...rooms.values()].filter((r) => !r.priv).map(roomInfo); }
function broadcastLobby() { const list = lobbyList(); for (const c of clients.values()) if (!c.room) send(c, { t: 'rooms', rooms: list }); }
function broadcastRoom(r, m) { for (const s of r.slots) if (s.type === 'human') send(clients.get(s.cid), m); for (const cid of r.spect) send(clients.get(cid), m); }
function pushRoom(r) { broadcastRoom(r, { t: 'room', room: roomInfo(r) }); broadcastLobby(); }

function freeColor(r) { for (const c of D.PLAYER_COLORS) if (!r.slots.some((s) => s.color === c)) return c; return '#ffffff'; }

const MAX_ROOMS = +process.env.NX_MAX_ROOMS || 60;
function createRoom(c, opts) {
  if (rooms.size >= MAX_ROOMS) { send(c, { t: 'error', m: 'busy' }); return null; }
  const r = {
    id: String(roomSeq++), name: clean(opts.name, 32) || (c.name + ' – kolonia'), host: c.id, state: 'lobby',
    max: Math.max(2, Math.min(6, opts.max | 0 || 4)), speed: 1, priv: !!opts.priv, slots: [], spect: new Set(), chat: [],
    game: null, ais: [], timer: null, lastSnap: 0,
  };
  rooms.set(r.id, r);
  joinRoom(c, r);
  return r;
}

function joinRoom(c, r) {
  if (c.room) leaveRoom(c);
  if (r.state !== 'lobby') {
    // spectator
    r.spect.add(c.id); c.room = r.id; c.pidx = -1;
    send(c, { t: 'room', room: roomInfo(r) });
    if (r.game) sendGameStart(r, c);
    return;
  }
  if (r.slots.length >= r.max) return send(c, { t: 'error', m: 'full' });
  r.slots.push({ type: 'human', cid: c.id, name: c.name, color: freeColor(r) });
  c.room = r.id;
  pushRoom(r);
}

function leaveRoom(c) {
  const r = rooms.get(c.room);
  c.room = null; c.pidx = -1;
  if (!r) return;
  r.spect.delete(c.id);
  if (r.state === 'lobby') {
    r.slots = r.slots.filter((s) => s.cid !== c.id);
    if (r.host === c.id) { const h = r.slots.find((s) => s.type === 'human'); r.host = h ? h.cid : null; }
  } else {
    // keep slot during game (player may reconnect); mark as left
    const s = r.slots.find((x) => x.cid === c.id); if (s) s.left = true;
  }
  if (!r.slots.some((s) => s.type === 'human' && !s.left && clients.get(s.cid) && clients.get(s.cid).room === r.id)) closeRoom(r);
  else pushRoom(r);
  send(c, { t: 'rooms', rooms: lobbyList() });
}

function closeRoom(r) {
  if (r.timer) clearInterval(r.timer);
  rooms.delete(r.id);
  broadcastLobby();
}

function startGame(r) {
  if (r.state !== 'lobby' || r.slots.length < 2) return false;
  r.state = 'playing';
  const seed = crypto.randomInt(1, 2 ** 31);
  r.game = new Game({ seed, players: r.slots.map((s, i) => ({ id: s.cid || 'ai' + i, name: s.name, color: s.color, ai: s.type === 'ai', difficulty: s.difficulty })) });
  r.ais = [];
  r.slots.forEach((s, i) => {
    if (s.type === 'ai') r.ais.push(new AI(r.game, i, s.difficulty));
    else { const c = clients.get(s.cid); if (c) c.pidx = i; }
  });
  r.clientVers = new Map();
  r.paused = false;
  for (const s of r.slots) if (s.type === 'human') sendGameStart(r, clients.get(s.cid));
  for (const cid of r.spect) sendGameStart(r, clients.get(cid));
  scheduleLoop(r);
  pushRoom(r);
  return true;
}

function scheduleLoop(r) {
  if (r.timer) clearInterval(r.timer);
  r.timer = setInterval(() => loop(r), Math.round(D.CFG.TICK_MS / r.speed));
}

function sendGameStart(r, c) {
  if (!c) return;
  const pidx = r.slots.findIndex((s) => s.cid === c.id);
  c.pidx = pidx;
  r.clientVers && r.clientVers.set(c.id, { rv: -1, tv: -1 });
  const st = r.game.staticState();
  st.tree = Array.from(r.game.terrain).map((t, i) => (t === D.T.TREE ? (r.game.res[i] >= D.CFG.TREE_GROW ? 2 : r.game.res[i] >= D.CFG.TREE_GROW / 2 ? 1 : 0) : 0)).join('');
  send(c, { t: 'start', me: pidx, static: st, room: roomInfo(r), solo: r.slots.filter((s) => s.type === 'human').length === 1 });
}

function loop(r) {
  const g = r.game;
  if (!g || r.paused) return;
  const t0 = Date.now();
  for (const a of r.ais) a.tick();
  g.tick();
  if (g.tickN % 2 === 0 || g.over) {
    const base = g.snapshotBase(g.roadVersion, g.terrVersion);
    let roadsCache = null, ownCache = null;
    const targets = [...r.slots.map((s) => s.cid).filter(Boolean), ...r.spect];
    for (const cid of targets) {
      const c = clients.get(cid);
      if (!c || !c.ws || c.room !== r.id) continue;
      const v = r.clientVers.get(cid) || { rv: -1, tv: -1 };
      const msg = Object.assign({ t: 'snap' }, base);
      if (v.rv !== g.roadVersion) {
        roadsCache = roadsCache || [...g.roads.values()].map((rd) => [rd.id, rd.owner, rd.a, rd.b, rd.path, rd.carrier ? 1 : 0]);
        msg.rv = g.roadVersion; msg.r = roadsCache; v.rv = g.roadVersion;
      }
      if (v.tv !== g.terrVersion) {
        ownCache = ownCache || Array.from(g.owner).map((o) => (o < 0 ? '.' : String(o))).join('');
        msg.tv = g.terrVersion; msg.own = ownCache; v.tv = g.terrVersion;
      }
      r.clientVers.set(cid, v);
      if (c.pidx >= 0 && c.pidx < g.players.length) msg.priv = g.privateState(c.pidx);
      send(c, msg);
    }
    g.clearDirty();
    for (const p of g.players) if (p.ai) p.events.length = 0;
  }
  if (g.over && r.state === 'playing') finishGame(r);
  const dt = Date.now() - t0;
  if (dt > 60 && g.tickN % 50 === 0) console.warn(`room ${r.id} slow tick ${dt}ms`);
}

function finishGame(r) {
  r.state = 'over';
  clearInterval(r.timer); r.timer = null;
  const g = r.game;
  r.slots.forEach((s, i) => {
    if (s.type !== 'human') return;
    const key = s.name.toLowerCase();
    const e = board[key] || { games: 0, wins: 0, kills: 0, conquered: 0 };
    e.games++; if (g.winner === i) e.wins++;
    e.kills += g.players[i].stats.kills; e.conquered += g.players[i].stats.conquered;
    e.display = s.name;
    board[key] = e;
  });
  saveBoard();
  broadcastRoom(r, { t: 'over', winner: g.winner, stats: g.players.map((p) => ({ name: p.name, color: p.color, alive: p.alive, ai: p.ai, ...p.stats, land: p.land })), ticks: g.tickN });
  pushRoom(r);
}

// one rate-limited message handler for every socket, also after a reconnect takes over an old identity
const RATE_MAX = 40; // messages per second per client
function bindMessages(cl, ws) {
  ws.on('message', (raw) => {
    if (cl.ws !== ws) return;
    const now = Date.now();
    if (now - cl.rateT > 1000) { cl.rateT = now; cl.rate = 0; }
    if (++cl.rate > RATE_MAX) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    handle(cl, m);
  });
}

wss.on('connection', (ws, req) => {
  const c = { id: crypto.randomBytes(6).toString('hex'), ws, name: 'Gracz', room: null, pidx: -1, rate: 0, rateT: Date.now(), token: null };
  clients.set(c.id, c);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  bindMessages(c, ws);
  ws.on('close', () => {
    if (c.ws !== ws) return;
    c.ws = null;
    const r = rooms.get(c.room);
    if (r && r.state === 'lobby') { leaveRoom(c); clients.delete(c.id); if (c.token) tokens.delete(c.token); }
    else if (r) {
      pushRoom(r);
      // keep client record for reconnection (5 min)
      c.gone = Date.now();
    } else { clients.delete(c.id); if (c.token) tokens.delete(c.token); }
  });
  send(c, { t: 'hi', v: 1 });
});

// heartbeat + reconnect cleanup
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
  const now = Date.now();
  for (const c of [...clients.values()]) {
    if (!c.ws && c.gone && now - c.gone > 5 * 60 * 1000) {
      const r = rooms.get(c.room);
      clients.delete(c.id); if (c.token) tokens.delete(c.token);
      if (r) {
        r.spect.delete(c.id);
        const humansLeft = r.slots.some((s) => s.type === 'human' && clients.get(s.cid) && clients.get(s.cid).ws);
        if (!humansLeft) closeRoom(r);
      }
    }
  }
}, 15000);

function handle(c, m) {
  switch (m.t) {
    case 'hello': {
      c.name = clean(m.name, 18) || 'Gracz';
      // reconnection by token
      const tok = typeof m.token === 'string' ? m.token.slice(0, 64) : null;
      if (tok && tokens.has(tok) && tokens.get(tok) !== c.id) {
        const old = clients.get(tokens.get(tok));
        if (old && !old.ws) {
          // adopt the old identity
          clients.delete(c.id);
          old.ws = c.ws; old.gone = 0; old.name = c.name;
          c.ws.removeAllListeners('message'); c.ws.removeAllListeners('close');
          const ws = old.ws;
          // the adopted identity inherits the current rate window, so a reconnect cannot reset or skip the limit
          old.rate = c.rate; old.rateT = c.rateT;
          bindMessages(old, ws);
          ws.on('close', () => { if (old.ws !== ws) return; old.ws = null; old.gone = Date.now(); const r = rooms.get(old.room); if (r) pushRoom(r); });
          send(old, { t: 'welcome', id: old.id, token: tok, name: old.name });
          const r = rooms.get(old.room);
          if (r) {
            const s = r.slots.find((x) => x.cid === old.id); if (s) s.left = false;
            send(old, { t: 'room', room: roomInfo(r) });
            if (r.game && r.state !== 'lobby') sendGameStart(r, old);
            pushRoom(r);
          } else send(old, { t: 'rooms', rooms: lobbyList() });
          return;
        }
      }
      c.token = tok && !tokens.has(tok) ? tok : crypto.randomBytes(16).toString('hex');
      tokens.set(c.token, c.id);
      send(c, { t: 'welcome', id: c.id, token: c.token, name: c.name });
      send(c, { t: 'rooms', rooms: lobbyList() });
      send(c, { t: 'gchat', list: globalChat.slice(-30) });
      return;
    }
    case 'rooms': return send(c, { t: 'rooms', rooms: lobbyList() });
    case 'create': return createRoom(c, m);
    case 'join': { const r = rooms.get(String(m.id)); if (r) joinRoom(c, r); else send(c, { t: 'error', m: 'noroom' }); return; }
    case 'leave': return leaveRoom(c);
    case 'quick': {
      const r = createRoom(c, { name: c.name + ' vs AI', max: 6, priv: true });
      if (!r) return;
      const n = Math.max(1, Math.min(5, m.ais | 0 || 1));
      for (let i = 0; i < n; i++) r.slots.push({ type: 'ai', name: aiName(r), difficulty: ['easy', 'normal', 'hard'].includes(m.difficulty) ? m.difficulty : 'normal', color: freeColor(r) });
      startGame(r);
      return;
    }
    case 'addai': {
      const r = rooms.get(c.room); if (!r || r.host !== c.id || r.state !== 'lobby' || r.slots.length >= r.max) return;
      r.slots.push({ type: 'ai', name: aiName(r), difficulty: ['easy', 'normal', 'hard'].includes(m.difficulty) ? m.difficulty : 'normal', color: freeColor(r) });
      return pushRoom(r);
    }
    case 'kick': {
      const r = rooms.get(c.room); if (!r || r.host !== c.id || r.state !== 'lobby') return;
      const i = m.i | 0; const s = r.slots[i]; if (!s || s.cid === c.id) return;
      r.slots.splice(i, 1);
      if (s.type === 'human') { const k = clients.get(s.cid); if (k) { k.room = null; send(k, { t: 'kicked' }); send(k, { t: 'rooms', rooms: lobbyList() }); } }
      return pushRoom(r);
    }
    case 'color': {
      const r = rooms.get(c.room); if (!r || r.state !== 'lobby') return;
      const s = r.slots.find((x) => x.cid === c.id); if (!s) return;
      const col = D.PLAYER_COLORS.includes(m.color) ? m.color : null;
      if (col && !r.slots.some((x) => x.color === col)) s.color = col;
      return pushRoom(r);
    }
    case 'settings': {
      const r = rooms.get(c.room); if (!r || r.host !== c.id) return;
      if (SPEEDS.includes(+m.speed)) { r.speed = +m.speed; if (r.timer) scheduleLoop(r); }
      return pushRoom(r);
    }
    case 'start': { const r = rooms.get(c.room); if (r && r.host === c.id) startGame(r); return; }
    case 'pause': {
      const r = rooms.get(c.room); if (!r || !r.game) return;
      if (r.slots.filter((s) => s.type === 'human').length !== 1) return;
      r.paused = !r.paused; broadcastRoom(r, { t: 'paused', v: r.paused }); return;
    }
    case 'cmd': {
      const r = rooms.get(c.room); if (!r || !r.game || r.state !== 'playing' || c.pidx < 0) return;
      const res = r.game.command(c.pidx, m.c);
      return send(c, { t: 'res', q: m.q, res });
    }
    case 'chat': {
      const text = clean(m.text, 200); if (!text) return;
      const r = rooms.get(c.room);
      const msg = { from: c.name, text, color: r ? (r.slots.find((s) => s.cid === c.id) || {}).color : null, ts: Date.now() };
      if (r) { r.chat.push(msg); broadcastRoom(r, { t: 'chat', msg }); }
      else { globalChat.push(msg); if (globalChat.length > 100) globalChat.shift(); for (const k of clients.values()) if (!k.room) send(k, { t: 'gchat', list: [msg], add: true }); }
      return;
    }
    case 'ping': return send(c, { t: 'pong', ts: m.ts });
  }
}

const AI_NAMES = ['NEURA-7', 'AXIOM', 'KRONOS AI', 'VEGA-3', 'OMNICORE', 'HALCYON', 'SYNAPSE', 'ORBITAL-9', 'QUANTA', 'HELIX'];
function aiName(r) { for (const n of AI_NAMES) if (!r.slots.some((s) => s.name === n)) return n; return 'AI-' + r.slots.length; }

server.listen(PORT, HOST, () => console.log(`NEXARA server listening on http://${HOST}:${PORT}`));
process.on('uncaughtException', (e) => console.error('uncaught', e));
