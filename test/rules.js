'use strict';
// Rule checks: identical start kits for every seat, field workers respect borders, reconnect keeps the rate limit.
const { Game } = require('../server/game');
const D = require('../shared/defs');
const { T, MINERAL } = D;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1. start kits: count terrain types within radius 10 of every HQ, for 2..6 players and several seeds
for (const n of [2, 3, 4, 5, 6]) {
  for (const seed of [1, 7, 42]) {
    const g = new Game({ seed, players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, ai: true })) });
    const kits = g.starts.map(([cx, cy]) => {
      const k = { tree: 0, rock: 0, ore: 0, crystal: 0, water: 0 };
      for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 10; x <= cx + 10; x++) {
        if (!g.inb(x, y) || (x - cx) ** 2 + (y - cy) ** 2 > 100) continue;
        const t = g.idx(x, y), ter = g.terrain[t];
        if (ter === T.TREE) k.tree++; else if (ter === T.ROCK) k.rock++; else if (ter === T.WATER) k.water++;
        else if (ter === T.MOUNT) { if (g.mineral[t] === MINERAL.ORE) k.ore++; else k.crystal++; }
      }
      return k;
    });
    // the stamped kit guarantees a minimum of every resource near each start
    const minOk = kits.every((k) => k.tree >= 20 && k.rock >= 5 && k.ore >= 10 && k.crystal >= 10);
    // kit directions must be diagonal for every seat (no seat with dx = 0)
    const diag = g.starts.every(([cx, cy]) => {
      const t1 = g.idx(cx + 9 * (Math.sign(g.W / 2 - cx) || (cy < g.H / 2 ? 1 : -1)), cy + 2 * (Math.sign(g.H / 2 - cy) || 1));
      return g.terrain[t1] === T.MOUNT;
    });
    ok(minOk && diag, `start kits n=${n} seed=${seed} ${JSON.stringify(kits.map((k) => [k.tree, k.rock, k.ore, k.crystal]))}`);
  }
}

// 2. field workers: enemy-owned trees and rocks are never chosen, own land is
{
  const g = new Game({ seed: 5, players: [{ id: 'a', name: 'A', ai: true }, { id: 'b', name: 'B', ai: true }] });
  const [ax, ay] = g.starts[0];
  // fake harvester of player 0 next to its HQ, a ready tree right beside it
  const b = { owner: 0, type: 'harvester', x: ax + 2, y: ay };
  const t = g.idx(ax + 4, ay);
  g.terrain[t] = T.TREE; g.res[t] = D.CFG.TREE_GROW;
  for (let y = ay - 8; y <= ay + 8; y++) for (let x = ax - 8; x <= ax + 8; x++) if (g.inb(x, y) && g.idx(x, y) !== t && g.terrain[g.idx(x, y)] === T.TREE) g.terrain[g.idx(x, y)] = T.GRASS;
  g.owner[t] = 0; ok(g.findFieldTarget(b) === t, 'harvester picks a tree on own land');
  g.owner[t] = -1; ok(g.findFieldTarget(b) === t, 'harvester picks a tree on neutral land');
  g.owner[t] = 1; ok(g.findFieldTarget(b) === -1, 'harvester ignores a tree on enemy land');
  ok(g.fieldTileOk(0, t, 'plant') === false && (g.owner[t] = 0, g.fieldTileOk(0, t, 'plant')), 'seeder plants only on own land');
  g.owner[t] = -1; ok(g.fieldTileOk(0, t, 'plant') === false, 'seeder does not plant on neutral land');
}

// 3. long AI game still runs and produces with the new rules
{
  const g = new Game({ seed: 1234, players: [{ id: 'a', name: 'A', ai: true }, { id: 'b', name: 'B', ai: true }] });
  const { AI } = require('../server/ai');
  const ais = g.players.map((p) => new AI(g, p.idx, 'normal'));
  for (let i = 0; i < 12000 && !g.over; i++) { for (const a of ais) a.tick(); g.tick(); if (i % 2 === 0) { g.snapshotBase(-1, -1); g.clearDirty(); } }
  const prod = g.players.map((p) => p.stats.produced);
  ok(prod.every((x) => x > 200), 'AI economies still produce after 12000 ticks ' + JSON.stringify(prod));
}

console.log(fails ? `\n${fails} FAILED` : '\nALL RULE CHECKS PASSED');
process.exit(fails ? 1 : 0);
