'use strict';
// Starts a fast AI-vs-AI room (host client stays idle) for visual spectating: prints room id.
const WebSocket = require('ws');
const URL = process.env.URL || 'ws://127.0.0.1:8131/ws';
const ws = new WebSocket(URL);
const send = (m) => ws.send(JSON.stringify(m));
ws.on('open', () => send({ t: 'hello', name: 'Host' }));
let started = false;
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.t === 'welcome') send({ t: 'create', name: 'Spectate', max: 3 });
  if (m.t === 'room' && m.room.state === 'lobby' && m.room.slots.length === 1) { send({ t: 'addai', difficulty: 'hard' }); send({ t: 'addai', difficulty: 'normal' }); }
  if (m.t === 'room' && m.room.state === 'lobby' && m.room.slots.length === 3 && !started) {
    started = true; send({ t: 'settings', speed: +process.env.SPEED || 20 }); setTimeout(() => send({ t: 'start' }), 200);
    console.log('ROOM', m.room.id);
  }
});
setTimeout(() => process.exit(0), +process.env.KEEP || 600000);
