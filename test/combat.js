'use strict';
// Combat unit test on a tiny map: HQs within attack range of each other.
const { Game } = require('../server/game');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const g = new Game({ seed: 5, size: 30, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
const hqA = g.buildings.get(g.players[0].hq), hqB = g.buildings.get(g.players[1].hq);
ok(Math.hypot(hqA.x - hqB.x, hqA.y - hqB.y) <= 16, 'HQs within attack range');
// weaken B and boost A
hqB.robots = [0, 0, 0];
hqA.robots = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const r = g.command(0, { t: 'attack', target: hqB.id, n: 10 });
ok(r.ok && r.sent === 10, 'attack dispatched ' + JSON.stringify(r));
const bad = g.command(0, { t: 'attack', target: hqA.id, n: 3 });
ok(!bad.ok, 'cannot attack own building');
let duelSeen = false;
for (let i = 0; i < 3000 && !g.over; i++) { g.tick(); if (g.duels.length) duelSeen = true; }
ok(duelSeen, 'duels happened');
ok(!g.buildings.has(hqB.id), 'enemy HQ destroyed');
ok(g.over && g.winner === 0, 'player A wins (over=' + g.over + ', winner=' + g.winner + ')');
ok(g.players[0].stats.kills >= 3, 'kills counted: ' + g.players[0].stats.kills);

// capture of a normal military building transfers ownership
const g2 = new Game({ seed: 9, size: 30, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
const A2 = g2.buildings.get(g2.players[0].hq), B2 = g2.buildings.get(g2.players[1].hq);
// place an outpost for B, instantly active with one weak soldier
let placed = null;
for (let y = B2.y - 5; y <= B2.y + 5 && !placed; y++) for (let x = B2.x - 5; x <= B2.x + 5 && !placed; x++) {
  if (Math.hypot(x - A2.x, y - A2.y) > 15) continue;
  if (!g2.canBuild(1, 'outpost', x, y)) { const res = g2.command(1, { t: 'build', type: 'outpost', x, y }); if (res.ok) placed = g2.buildings.get(res.id); }
}
ok(!!placed, 'enemy outpost placed');
placed.state = 'active'; placed.soldiers = [0];
g2.recomputeTerritory();
B2.robots = [4, 4, 4, 4, 4, 4, 4, 4];
A2.robots = [4, 4, 4, 4, 4, 4, 4, 4];
const r2 = g2.command(0, { t: 'attack', target: placed.id, n: 4 });
ok(r2.ok, 'attack on outpost dispatched');
for (let i = 0; i < 2000; i++) { g2.tick(); if (placed.owner === 0) break; }
ok(placed.owner === 0 && placed.soldiers.length > 0, 'outpost captured and garrisoned by attacker');
ok(g2.owner[placed.t] === 0, 'territory transferred');
console.log(fails ? `${fails} FAILED` : 'ALL COMBAT CHECKS PASSED');
process.exit(fails ? 1 : 0);
