'use strict';
// NEXARA AI opponent - plays through the same command API as humans
const D = require('../shared/defs');
const { T, BUILDINGS: B, CFG } = D;

const DIFF = {
  easy: { every: 45, grace: 9000, ratio: 2.2, maxSites: 2, milRate: 2600 },
  normal: { every: 22, grace: 4500, ratio: 1.35, maxSites: 3, milRate: 1700 },
  hard: { every: 11, grace: 2400, ratio: 1.0, maxSites: 5, milRate: 1100 },
};

class AI {
  constructor(game, p, difficulty) {
    this.g = game; this.p = p;
    this.cfg = DIFF[difficulty] || DIFF.normal;
    this.fails = new Map();
    this.lastAttack = 0;
  }

  tick() {
    const g = this.g;
    if (!g.players[this.p].alive || g.over) return;
    if ((g.tickN + this.p * 7) % this.cfg.every !== 0) return;
    try { this.think(); } catch (e) { console.error('AI error', e); }
  }

  hqFlag() {
    const g = this.g;
    const wh = g.anyWarehouse(this.p);
    return wh ? wh.flag : 0;
  }

  think() {
    const g = this.g, p = this.p;
    const whf = this.hqFlag();
    if (!whf) return;
    const rt = g.route(whf);
    // 1. connect unconnected flags of buildings
    for (const b of g.buildings.values()) {
      if (b.owner !== p) continue;
      if (rt.dist.has(b.flag)) continue;
      const n = (this.fails.get(b.id) || 0) + 1;
      this.fails.set(b.id, n);
      if (n > 4 && b.type !== 'hq') { g.command(p, { t: 'demolish', tile: b.t }); this.fails.delete(b.id); return; }
      if (this.connect(b.flag)) return;
    }
    // demolish exhausted buildings (frees the worker and the spot)
    for (const b of g.buildings.values()) if (b.owner === p && b.depleted && (b.depT || 0) > 40) { g.command(p, { t: 'demolish', tile: b.t }); return; }
    // remove dangling flags without building and without roads
    for (const f of g.flags.values()) if (f.owner === p && !f.building && f.roads.length === 0) { g.command(p, { t: 'demolish', tile: f.t }); return; }

    // 2. inventory
    const cnt = {}, sites = [];
    for (const k in B) cnt[k] = 0;
    for (const b of g.buildings.values()) if (b.owner === p) { cnt[b.type]++; if (b.state === 'site') sites.push(b); }
    const tot = g.totals(p);
    const st = tot.stock;
    const mil = cnt.outpost + cnt.bastion + cnt.fortress;
    const tk = g.tickN;

    // 3. attack
    if (tk > this.cfg.grace && tk - this.lastAttack > this.cfg.every * 6) this.tryAttack();

    const milSites = sites.filter((b) => B[b.type].mil).length;
    if (sites.length >= this.cfg.maxSites + (milSites ? 1 : 0)) return;

    // 4. economy plan
    const plan = [
      ['harvester', 1], ['quarry', 1], ['refinery', 1], ['outpost', 1], ['harvester', 2], ['seeder', 1],
      ['solar', 1], ['oremine', 1], ['smelter', 1], ['crystalmine', 1], ['chipfab', 1], ['robotfab', 1],
      ['pump', 1], ['fusion', 1], ['quarry', 2], ['seeder', 2], ['refinery', 2], ['solar', 2],
      ['dronefab', 1], ['datacenter', 1], ['oremine', 2], ['harvester', 3], ['fusion', 2], ['smelter', 2], ['crystalmine', 2], ['chipfab', 2], ['robotfab', 2], ['depot', 1],
    ];
    if (st.bot < 6 && cnt.dronefab === 0 && cnt.smelter > 0) plan.unshift(['dronefab', 1]);
    if (st.bot < 3 && cnt.dronefab === 1 && tk > 12000) plan.unshift(['dronefab', 2]);
    // military expansion pressure
    const hqRob = g.anyWarehouse(p) ? g.anyWarehouse(p).robots.length : 0;
    const wantMil = 1 + Math.floor(tk / this.cfg.milRate) + (hqRob > 12 ? 2 : 0);
    if (mil < wantMil && milSites === 0) {
      const idle = g.anyWarehouse(p) ? g.anyWarehouse(p).robots.length : 0;
      const type = tk < 5000 ? 'outpost' : (idle > 14 && st.alloy >= 1 ? 'fortress' : (idle > 6 || this.g.rand() < 0.4) ? 'bastion' : 'outpost');
      if (this.buildBest(type)) return;
      if (type !== 'outpost' && this.buildBest('outpost')) return;
    }
    for (const [type, n] of plan) {
      if (cnt[type] >= n) continue;
      const cost = B[type].cost;
      let afford = true;
      for (const k in cost) if ((st[k] || 0) < cost[k] && k !== 'polymer' && k !== 'silicate') afford = false;
      if (!afford) continue;
      if (this.buildBest(type)) return;
      // could not place it: expand towards the needed resource
      if ((B[type].mine || type === 'pump' || B[type].kind === 'field') && milSites === 0) {
        if (this.buildBest('outpost', type)) return;
      }
    }
  }

  connect(flagId) {
    const r = this.g.autoConnect(this.p, flagId);
    return r.ok && !r.already;
  }

  tryAttack() {
    const g = this.g, p = this.p;
    let best = null, bs = -1e9;
    for (const t of g.buildings.values()) {
      if (!g.canAttack(p, t)) continue;
      const srcs = g.attackSources(p, t);
      const avail = srcs.reduce((a, s) => a + s.avail, 0);
      const def = g.garrison(t);
      const defPow = def.reduce((a, l) => a + 1 + l * 0.35, 0);
      let attPow = 0;
      for (const s of srcs) { const gg = g.garrison(s.b).slice().sort((a, c) => c - a).slice(0, s.avail); attPow += gg.reduce((a, l) => a + 1 + l * 0.35, 0); }
      if (avail < 1 || attPow < defPow * this.cfg.ratio + 0.5) continue;
      const score = attPow - defPow * this.cfg.ratio + (t.type === 'hq' ? 3 : 0);
      if (score > bs) { bs = score; best = { t, n: Math.min(avail, Math.ceil(def.length * this.cfg.ratio) + 2) }; }
    }
    if (best) { const r = g.command(p, { t: 'attack', target: best.t.id, n: best.n }); if (r.ok) this.lastAttack = g.tickN; }
  }

  buildBest(type, towards) {
    const g = this.g, p = this.p;
    const hq = g.anyWarehouse(p);
    if (!hq) return false;
    const def = B[type];
    let best = null, bs = -1e9;
    const W = g.W, H = g.H;
    const enemies = [];
    for (const b of g.buildings.values()) if (b.owner !== p && b.type === 'hq') enemies.push(b);
    const myMil = [...g.buildings.values()].filter((b) => b.owner === p && g.isMil(b));
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 1; x++) {
      const t = y * W + x;
      if (g.owner[t] !== p) continue;
      if ((x + y + g.tickN) % (def.mil ? 1 : 2) !== 0) continue;
      if (g.canBuild(p, type, x, y)) continue;
      const dHQ = Math.hypot(x - hq.x, y - hq.y);
      let score = -dHQ;
      if (def.kind === 'field') {
        const R = def.range; let n = 0;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          if (!g.inb(x + dx, y + dy) || dx * dx + dy * dy > R * R) continue;
          const tt = g.idx(x + dx, y + dy);
          if (def.job === 'harvest' && g.terrain[tt] === T.TREE) n++;
          if (def.job === 'quarry' && g.terrain[tt] === T.ROCK) n += g.res[tt];
          if (def.job === 'plant') {
            if (g.terrain[tt] === T.TREE) n += 0.5;
            if (g.bAt[tt] && g.buildings.get(g.bAt[tt]).type === 'harvester') n += 6;
          }
        }
        if ((def.job === 'harvest' && n < 4) || (def.job === 'quarry' && n < 5)) continue;
        score += n * 1.5;
      } else if (def.mil) {
        // near border, away from own military, towards resources/enemies
        let border = 99;
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
          if (!g.inb(x + dx, y + dy)) continue;
          if (g.owner[g.idx(x + dx, y + dy)] !== p) { const d = Math.hypot(dx, dy); if (d < border) border = d; }
        }
        if (border > 4.5) continue;
        let minMil = 99; for (const m of myMil) minMil = Math.min(minMil, Math.hypot(m.x - x, m.y - y));
        score = -border * 2 + Math.min(minMil, 10) * 1.2 - dHQ * 0.15;
        let resv = 0;
        for (let dy = -8; dy <= 8; dy += 2) for (let dx = -8; dx <= 8; dx += 2) {
          if (!g.inb(x + dx, y + dy)) continue;
          const tt = g.idx(x + dx, y + dy);
          if (g.owner[tt] === p) continue;
          const ter = g.terrain[tt];
          if (ter === T.MOUNT) resv += (towards && B[towards] && B[towards].mine === g.mineral[tt]) ? 3 : 1;
          if (ter === T.TREE) resv += towards === 'harvester' ? 2 : 0.4;
          if (ter === T.ROCK) resv += towards === 'quarry' ? 2 : 0.4;
          if (ter === T.WATER && towards === 'pump') resv += 2;
          if (ter === T.GRASS) resv += 0.25;
        }
        score += resv * 0.5;
        for (const e of enemies) score += Math.max(0, 30 - Math.hypot(e.x - x, e.y - y)) * 0.15;
      } else if (def.kind === 'eco' || def.kind === 'store') {
        score = -dHQ * (type === 'depot' ? -0.5 : 1);
        // avoid blocking good field spots near trees
      }
      // closeness to existing road network
      let near = 99;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        if (!g.inb(x + dx, y + 1 + dy)) continue;
        const tt = g.idx(x + dx, y + 1 + dy);
        if (g.fAt[tt] || g.rAt[tt]) near = Math.min(near, Math.abs(dx) + Math.abs(dy));
      }
      score -= near * 0.6;
      score += g.rand() * 0.5;
      if (score > bs) { bs = score; best = [x, y]; }
    }
    if (!best) return false;
    const r = g.command(p, { t: 'build', type, x: best[0], y: best[1] });
    if (r.ok) {
      const b = g.buildings.get(r.id);
      if (b) this.connect(b.flag);
    }
    return r.ok;
  }
}

module.exports = { AI };
