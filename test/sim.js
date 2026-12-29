'use strict';
// Headless AI-vs-AI simulation: node test/sim.js [players] [ticks] [seed]
const { Game } = require('../server/game');
const { AI } = require('../server/ai');
const n = +process.argv[2] || 2, ticks = +process.argv[3] || 20000, seed = +process.argv[4] || 1234;
const diffs = ['hard', 'normal', 'normal', 'easy'];
const g = new Game({ seed, players: Array.from({ length: n }, (_, i) => ({ id: 'ai' + i, name: 'AI ' + i, ai: true, difficulty: diffs[i] })) });
const ais = g.players.map((p) => new AI(g, p.idx, p.difficulty));
const t0 = Date.now();
let maxSnap = 0;
for (let i = 0; i < ticks && !g.over; i++) {
  for (const a of ais) a.tick();
  g.tick();
  if (i % 2 === 0) { const s = JSON.stringify(g.snapshotBase(-1, -1)); maxSnap = Math.max(maxSnap, s.length); g.clearDirty(); }
  if (i % 2000 === 0 || g.over) {
    const line = g.players.map((p) => {
      const tot = g.totals(p.idx);
      const cnt = {};
      for (const b of g.buildings.values()) if (b.owner === p.idx) cnt[b.type] = (cnt[b.type] || 0) + (b.state === 'active' ? 1 : 0);
      return `${p.name}${p.alive ? '' : '(X)'} land=${p.land} rob=${tot.robots} pop=${tot.population} poly=${tot.stock.polymer} sil=${tot.stock.silicate} alloy=${tot.stock.alloy} chip=${tot.stock.chip} prod=${p.stats.produced} k=${p.stats.kills} conq=${p.stats.conquered} B=${JSON.stringify(cnt)}`;
    });
    console.log(`t=${i} (${Math.round(i / 600)}min) units=${g.units.size} goods=${g.goods.size} roads=${g.roads.size}\n  ` + line.join('\n  '));
  }
}
console.log('over', g.over, 'winner', g.winner, 'ms', Date.now() - t0, 'ticks', g.tickN, 'maxSnapBytes', maxSnap);
