'use strict';
// NEXARA: Machine Colonies - authoritative game simulation
const D = require('../shared/defs');
const { T, MINERAL, BUILDINGS: B, CFG, GOOD_LIST } = D;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

class Game {
  constructor(opts) {
    this.seed = opts.seed >>> 0 || ((Math.random() * 1e9) | 0);
    this.rand = mulberry32(this.seed);
    this.players = opts.players.map((p, i) => ({
      idx: i, id: p.id, name: p.name, color: p.color || D.PLAYER_COLORS[i], ai: !!p.ai, difficulty: p.difficulty || 'normal',
      alive: true, hq: 0, surrendered: false,
      stats: { built: 0, produced: 0, kills: 0, losses: 0, conquered: 0, maxLand: 0 },
      events: [],
    }));
    const n = this.players.length;
    this.W = this.H = opts.size || (n <= 2 ? 52 : 68);
    this.tickN = 0;
    this.nextId = 1;
    this.buildings = new Map();
    this.flags = new Map();
    this.roads = new Map();
    this.units = new Map();
    this.goods = new Map();
    this.duels = [];
    this.routeCache = new Map();
    this.roadVersion = 1;
    this.terrVersion = 1;
    this.terrDirty = new Set();
    this.over = false;
    this.winner = -1;
    this.reservedTiles = new Set();
    const S = this.W * this.H;
    this.terrain = new Uint8Array(S);
    this.res = new Int16Array(S);
    this.mineral = new Uint8Array(S);
    this.mineAmt = new Int16Array(S);
    this.owner = new Int8Array(S).fill(-1);
    this.bAt = new Int32Array(S);
    this.fAt = new Int32Array(S);
    this.rAt = new Int32Array(S);
    this.genMap();
  }

  id() { return this.nextId++; }
  idx(x, y) { return y * this.W + x; }
  xy(t) { return [t % this.W, (t / this.W) | 0]; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  event(p, msg, x, y) { const pl = this.players[p]; if (pl) { pl.events.push({ m: msg, x, y, t: this.tickN }); if (pl.events.length > 60) pl.events.shift(); } }

  // ---------------- map generation ----------------
  noise(scale, rnd) {
    const W = this.W, H = this.H;
    const gw = Math.ceil(W / scale) + 2, gh = Math.ceil(H / scale) + 2;
    const g = new Float32Array(gw * gh).map(() => rnd());
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = x / scale, fy = y / scale; const ix = fx | 0, iy = fy | 0;
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
      out[y * W + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
    return out;
  }

  genMap() {
    const W = this.W, H = this.H, r = this.rand;
    const h1 = this.noise(11, r), h2 = this.noise(5, r), fo = this.noise(6, r), mi = this.noise(4, r), ro = this.noise(3, r);
    for (let t = 0; t < W * H; t++) {
      const h = h1[t] * 0.7 + h2[t] * 0.3;
      let ter = T.GRASS;
      if (h < 0.2) ter = T.WATER;
      else if (h > 0.76) ter = T.MOUNT;
      else if (fo[t] > 0.62) ter = T.TREE;
      else if (ro[t] > 0.82) ter = T.ROCK;
      this.terrain[t] = ter;
      if (ter === T.TREE) this.res[t] = CFG.TREE_GROW;
      if (ter === T.ROCK) this.res[t] = 4 + ((r() * 3) | 0);
      if (ter === T.MOUNT) { this.mineral[t] = mi[t] > 0.5 ? MINERAL.ORE : MINERAL.CRYSTAL; this.mineAmt[t] = 12; }
    }
    // map border water
    for (let x = 0; x < W; x++) { this.setTer(this.idx(x, 0), T.WATER); this.setTer(this.idx(x, H - 1), T.WATER); }
    for (let y = 0; y < H; y++) { this.setTer(this.idx(0, y), T.WATER); this.setTer(this.idx(W - 1, y), T.WATER); }

    // start positions
    const n = this.players.length, m = 11;
    const corners = [[m, m], [W - 1 - m, H - 1 - m], [W - 1 - m, m], [m, H - 1 - m], [(W / 2) | 0, m], [(W / 2) | 0, H - 1 - m]];
    const order = n === 2 ? [0, 1] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3, 4, 5];
    this.starts = [];
    for (let i = 0; i < n; i++) {
      const [cx, cy] = corners[order[i]];
      this.starts.push([cx, cy]);
      // direction towards centre
      // starts on the vertical centre line have no x direction: give them one, point-symmetric to each other
      // (top centre leans right, bottom centre leans left), so their kit is a diagonal layout like the corners'
      const dx = Math.sign(W / 2 - cx) || (cy < H / 2 ? 1 : -1), dy = Math.sign(H / 2 - cy) || 1;
      // clear base area
      this.stamp(cx, cy, 5, () => T.GRASS);
      // resource kit (identical for every player, mirrored)
      this.stamp(cx - 4 * dx, cy + 5 * dy, 2.6, () => T.TREE);
      this.stamp(cx + 5 * dx, cy - 4 * dy, 2.6, () => T.TREE);
      this.stamp(cx - 5 * dx, cy - 3 * dy, 1.6, () => T.ROCK);
      this.stamp(cx + 3 * dx, cy + 6 * dy, 1.6, () => T.ROCK);
      this.stamp(cx + 9 * dx, cy + 2 * dy, 2.3, () => T.MOUNT, MINERAL.ORE);
      this.stamp(cx + 2 * dx, cy + 9 * dy, 2.3, () => T.MOUNT, MINERAL.CRYSTAL);
      this.stamp(cx - 6 * dx, cy + 1 * dy, 1.5, () => T.WATER);
      this.stamp(cx, cy, 2.5, () => T.GRASS);
    }
    for (let i = 0; i < n; i++) {
      const [cx, cy] = this.starts[i];
      const p = this.players[i];
      const fl = this.createFlag(i, this.idx(cx, cy + 1), true);
      const b = this.createBuilding(i, 'hq', cx, cy, fl, true);
      p.hq = b.id;
    }
    this.recomputeTerritory();
    this.terrDirty.clear();
  }

  setTer(t, ter, mineral) {
    this.terrain[t] = ter;
    this.res[t] = ter === T.TREE ? CFG.TREE_GROW : ter === T.ROCK ? 5 : 0;
    if (ter === T.MOUNT) { this.mineral[t] = mineral || this.mineral[t] || MINERAL.ORE; this.mineAmt[t] = 12; }
    else { this.mineral[t] = 0; this.mineAmt[t] = 0; }
    this.terrDirty.add(t);
  }

  stamp(cx, cy, rad, fn, mineral) {
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
      if (x < 1 || y < 1 || x >= this.W - 1 || y >= this.H - 1) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) this.setTer(this.idx(x, y), fn(), mineral);
    }
  }

  // ---------------- entities ----------------
  createFlag(p, t, force) {
    const f = { id: this.id(), owner: p, t, goods: [], roads: [], building: 0 };
    this.flags.set(f.id, f); this.fAt[t] = f.id;
    if (force && this.terrain[t] !== T.GRASS && this.terrain[t] !== T.MOUNT) this.setTer(t, T.GRASS);
    return f;
  }

  createBuilding(p, type, x, y, flag, instant) {
    const def = B[type];
    const b = {
      id: this.id(), type, owner: p, x, y, t: this.idx(x, y), flag: flag.id,
      state: instant ? 'active' : 'site', progress: 0, buildTime: CFG.BUILD_TIME + 8 * Object.values(def.cost).reduce((a, c) => a + c, 0),
      need: Object.assign({}, def.cost), delivered: {}, incoming: {}, stock: {}, robots: [], soldiers: [], incomingSoldiers: 0,
      worker: 0, workerComing: 0, builder: 0, builderComing: 0, timer: 0, paused: false, depleted: false, fieldState: 'idle',
      attackers: [], lastMsg: 0,
    };
    for (const g of GOOD_LIST) { b.delivered[g] = 0; b.incoming[g] = 0; b.stock[g] = 0; }
    if (type === 'hq') {
      Object.assign(b.stock, D.START_STOCK);
      for (let i = 0; i < D.START_ROBOTS; i++) b.robots.push(i < 2 ? 1 : 0);
    }
    flag.building = b.id;
    this.buildings.set(b.id, b);
    this.bAt[b.t] = b.id;
    if (this.terrain[b.t] === T.TREE || this.terrain[b.t] === T.ROCK) this.setTer(b.t, T.GRASS);
    return b;
  }

  isWarehouse(b) { return b && b.state === 'active' && B[b.type].kind === 'store'; }
  needsWorker(b) { const k = B[b.type].kind; return k === 'eco' || k === 'field'; }
  isMil(b) { return !!B[b.type].mil; }
  garrison(b) { return b.type === 'hq' ? b.robots : b.soldiers; }
  claims(b) { return this.isMil(b) && b.state === 'active' && (b.type === 'hq' || b.soldiers.length > 0); }

  // ---------------- validation ----------------
  roadFree(p, t) {
    if (this.owner[t] !== p) return false;
    const ter = this.terrain[t];
    if (ter === T.WATER || ter === T.TREE || ter === T.ROCK) return false;
    return !this.bAt[t] && !this.fAt[t] && !this.rAt[t];
  }

  canFlag(p, t, allowRoad) {
    if (this.owner[t] !== p) return false;
    const ter = this.terrain[t];
    if (ter === T.WATER || ter === T.TREE || ter === T.ROCK) return false;
    if (this.bAt[t] || this.fAt[t]) return false;
    if (this.rAt[t] && !allowRoad) return false;
    if (this.rAt[t]) {
      // must not be road end (ends are flags anyway); fine
    }
    const [x, y] = this.xy(t);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (this.inb(nx, ny) && this.fAt[this.idx(nx, ny)]) return false;
    }
    return true;
  }

  canBuild(p, type, x, y) {
    const def = B[type];
    if (!def || def.buildable === false) return 'invalid';
    if (!this.inb(x, y) || !this.inb(x, y + 1) || y + 1 >= this.H - 1) return 'bounds';
    const t = this.idx(x, y), ft = this.idx(x, y + 1);
    if (this.owner[t] !== p || this.owner[ft] !== p) return 'territory';
    if (this.bAt[t] || this.fAt[t] || this.rAt[t]) return 'occupied';
    const ter = this.terrain[t];
    if (def.mine) {
      if (ter !== T.MOUNT || this.mineral[t] !== def.mine) return 'needmineral';
    } else if (ter !== T.GRASS) return 'terrain';
    if (this.bAt[ft]) return 'occupied';
    const fter = this.terrain[ft];
    if (fter === T.WATER || fter === T.TREE || fter === T.ROCK) return 'terrain';
    if (this.fAt[ft]) { if (this.flags.get(this.fAt[ft]).owner !== p || this.flags.get(this.fAt[ft]).building) return 'occupied'; }
    else if (!this.canFlag(p, ft, true)) return 'flagspace';
    // building may not touch another flag (other than its own) on its own tile neighbourhood row
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if (dx && this.inb(nx, y) && this.bAt[this.idx(nx, y)]) return 'crowded';
    }
    if (def.near === 'water') {
      let ok = false;
      for (let dy = -2; dy <= 2 && !ok; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (this.inb(x + dx, y + dy) && this.terrain[this.idx(x + dx, y + dy)] === T.WATER) { ok = true; break; }
      }
      if (!ok) return 'needwater';
    }
    return null;
  }

  // ---------------- commands ----------------
  command(p, c) {
    const pl = this.players[p];
    if (!pl || !pl.alive || this.over || !c) return { ok: false, err: 'dead' };
    try {
      switch (c.t) {
        case 'build': return this.cmdBuild(p, c.type, c.x | 0, c.y | 0, !!c.auto);
        case 'road': return this.cmdRoad(p, c.path);
        case 'flag': return this.cmdFlag(p, c.tile | 0);
        case 'demolish': return this.cmdDemolish(p, c.tile | 0);
        case 'attack': return this.cmdAttack(p, c.target | 0, c.n | 0);
        case 'connect': { const f = this.flags.get(c.flag | 0); if (!f || f.owner !== p) return { ok: false, err: 'start' }; return this.autoConnect(p, f.id); }
        case 'pause': { const b = this.buildings.get(c.id | 0); if (b && b.owner === p) { b.paused = !b.paused; return { ok: true }; } return { ok: false }; }
        case 'surrender': this.eliminate(p, true); return { ok: true };
        default: return { ok: false, err: 'unknown' };
      }
    } catch (e) { console.error('command error', e); return { ok: false, err: 'error' }; }
  }

  cmdBuild(p, type, x, y, auto) {
    const err = this.canBuild(p, type, x, y);
    if (err) return { ok: false, err };
    const ft = this.idx(x, y + 1);
    let fl = this.fAt[ft] ? this.flags.get(this.fAt[ft]) : null;
    if (!fl) fl = this.placeFlag(p, ft);
    if (!fl) return { ok: false, err: 'flagspace' };
    const b = this.createBuilding(p, type, x, y, fl, false);
    let road = null;
    if (auto) road = this.autoConnect(p, fl.id);
    return { ok: true, id: b.id, road: road ? road.ok : null };
  }

  placeFlag(p, t) {
    if (!this.canFlag(p, t, true)) return null;
    if (this.rAt[t]) {
      const r = this.roads.get(this.rAt[t]);
      const i = r.path.indexOf(t);
      if (i <= 0 || i >= r.path.length - 1) return null;
      return this.splitRoad(r, i);
    }
    return this.createFlag(p, t);
  }

  cmdFlag(p, t) {
    if (t < 0 || t >= this.W * this.H) return { ok: false };
    const f = this.placeFlag(p, t);
    return f ? { ok: true, id: f.id } : { ok: false, err: 'flagspace' };
  }

  cmdRoad(p, path) {
    if (!Array.isArray(path) || path.length < 2 || path.length > 120) return { ok: false, err: 'path' };
    path = path.map((v) => v | 0);
    const S = this.W * this.H;
    for (const t of path) if (t < 0 || t >= S) return { ok: false, err: 'path' };
    const sf = this.flags.get(this.fAt[path[0]]);
    if (!sf || sf.owner !== p) return { ok: false, err: 'start' };
    const seen = new Set([path[0]]);
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = this.xy(path[i - 1]), [x1, y1] = this.xy(path[i]);
      if (Math.abs(x0 - x1) + Math.abs(y0 - y1) !== 1) return { ok: false, err: 'path' };
      if (seen.has(path[i])) return { ok: false, err: 'path' };
      seen.add(path[i]);
      const last = i === path.length - 1;
      if (last && this.fAt[path[i]]) {
        const ef = this.flags.get(this.fAt[path[i]]);
        if (ef.owner !== p || ef.id === sf.id) return { ok: false, err: 'end' };
      } else if (last) {
        if (!this.canFlag(p, path[i], true)) return { ok: false, err: 'end' };
        if (this.rAt[path[i]]) { const rr = this.roads.get(this.rAt[path[i]]); if (!rr || rr.owner !== p) return { ok: false, err: 'end' }; }
      } else if (!this.roadFree(p, path[i])) return { ok: false, err: 'blocked' };
    }
    const endT = path[path.length - 1];
    let ef = this.fAt[endT] ? this.flags.get(this.fAt[endT]) : this.placeFlag(p, endT);
    if (!ef) return { ok: false, err: 'end' };
    // avoid duplicate direct roads of length 1 between same flags
    const r = this.createRoad(p, sf, ef, path);
    this.autoFlags(r);
    return { ok: true, id: r.id };
  }

  isConnected(p, flagId) {
    const rt = this.route(flagId);
    for (const b of this.buildings.values()) if (b.owner === p && this.isWarehouse(b) && rt.dist.has(b.flag)) return true;
    return false;
  }

  // connect a flag to the nearest flag/road that already reaches a warehouse
  autoConnect(p, flagId) {
    const f = this.flags.get(flagId);
    if (!f) return { ok: false, err: 'start' };
    if (this.isConnected(p, flagId)) return { ok: true, already: true };
    const wh = this.anyWarehouse(p);
    if (!wh) return { ok: false, err: 'blocked' };
    const rt = this.route(wh.flag);
    const S = this.W * this.H, prev = new Int32Array(S).fill(-1);
    const q = [f.t]; prev[f.t] = f.t;
    let goal = -1;
    for (let qi = 0; qi < q.length && goal < 0; qi++) {
      const t = q[qi]; const x = t % this.W, y = (t / this.W) | 0;
      for (const [dx, dy] of N4) {
        const nx = x + dx, ny = y + dy; if (!this.inb(nx, ny)) continue;
        const nt = ny * this.W + nx; if (prev[nt] !== -1) continue;
        const fid = this.fAt[nt];
        if (fid) {
          if (fid !== flagId && this.flags.get(fid).owner === p && rt.dist.has(fid)) { prev[nt] = t; goal = nt; break; }
          continue;
        }
        if (this.rAt[nt]) {
          const r = this.roads.get(this.rAt[nt]);
          if (r && r.owner === p && rt.dist.has(r.a) && this.canFlag(p, nt, true) && Math.max(Math.abs(nx - (f.t % this.W)), Math.abs(ny - ((f.t / this.W) | 0))) > 1) { prev[nt] = t; goal = nt; break; }
          continue;
        }
        if (!this.roadFree(p, nt)) continue;
        prev[nt] = t; q.push(nt);
      }
    }
    if (goal < 0) return { ok: false, err: 'blocked' };
    const path = [goal]; let c = goal;
    while (c !== f.t) { c = prev[c]; path.push(c); }
    path.reverse();
    if (path.length > 120) return { ok: false, err: 'blocked' };
    return this.cmdRoad(p, path);
  }

  createRoad(p, a, b, path) {
    const r = { id: this.id(), owner: p, a: a.id, b: b.id, path: path.slice(), carrier: 0, carrierComing: 0 };
    this.roads.set(r.id, r);
    for (let i = 1; i < path.length - 1; i++) this.rAt[path[i]] = r.id;
    a.roads.push(r.id); b.roads.push(r.id);
    this.roadsChanged();
    return r;
  }

  autoFlags(r) {
    // insert flags along long roads to add carriers (throughput)
    let road = r;
    let guard = 0;
    while (road && road.path.length > 6 && guard++ < 40) {
      let placed = false;
      for (let i = 3; i < road.path.length - 1; i++) {
        if (road.path.length - 1 - i < 3) break;
        if (this.canFlag(road.owner, road.path[i], true)) {
          const f = this.splitRoad(road, i);
          // continue with the second half
          road = null;
          for (const rid of f.roads) { const rr = this.roads.get(rid); if (rr.a === f.id) { road = rr; } }
          placed = true;
          break;
        }
      }
      if (!placed) break;
    }
  }

  splitRoad(r, i) {
    const t = r.path[i];
    const a = this.flags.get(r.a), b = this.flags.get(r.b);
    const p1 = r.path.slice(0, i + 1), p2 = r.path.slice(i);
    // carrier & goods handling
    const carrier = this.units.get(r.carrier);
    this.removeRoad(r, true);
    const f = this.createFlag(r.owner, t);
    const r1 = this.createRoad(r.owner, a, f, p1);
    const r2 = this.createRoad(r.owner, f, b, p2);
    if (carrier) {
      // keep carrier on whichever half it stands on
      const pos = carrier.ri || 0;
      const target = pos <= i ? r1 : r2;
      carrier.road = target.id; carrier.ri = pos <= i ? Math.min(pos, p1.length - 1) : Math.max(0, pos - i);
      target.carrier = carrier.id;
      this.units.set(carrier.id, carrier);
      if (carrier.carry) {
        // drop carried good on new flag (or keep if space)
        const g = this.goods.get(carrier.carry);
        if (g) { g.flag = f.id; g.carrier = 0; f.goods.push(g.id); }
        carrier.carry = 0; carrier.job = null;
      }
      carrier.job = null;
    }
    return f;
  }

  removeRoad(r, keepCarrier) {
    if (!this.roads.has(r.id)) return;
    this.roads.delete(r.id);
    for (let i = 1; i < r.path.length - 1; i++) if (this.rAt[r.path[i]] === r.id) this.rAt[r.path[i]] = 0;
    const a = this.flags.get(r.a), b = this.flags.get(r.b);
    if (a) a.roads = a.roads.filter((x) => x !== r.id);
    if (b) b.roads = b.roads.filter((x) => x !== r.id);
    // release reservations
    for (const fl of [a, b]) if (fl) for (const gid of fl.goods) { const g = this.goods.get(gid); if (g && g.reserved === r.carrier) g.reserved = 0; }
    const c = this.units.get(r.carrier);
    if (c && !keepCarrier) {
      if (c.carry) { const g = this.goods.get(c.carry); if (g) this.dropOrDestroyGood(g, a || b); }
      this.returnBot(c);
    } else if (c && keepCarrier) {
      this.units.delete(c.id);
    }
    // carriers walking to this road
    for (const u of this.units.values()) if (u.kind === 'carrierWalk' && u.road === r.id) this.returnBot(u);
    this.roadsChanged();
  }

  dropOrDestroyGood(g, fl) {
    if (fl && fl.goods.length < CFG.FLAG_CAP + 4) { g.flag = fl.id; g.carrier = 0; g.reserved = 0; fl.goods.push(g.id); }
    else this.destroyGood(g);
  }

  destroyGood(g) {
    if (g.dest) { const d = this.buildings.get(g.dest); if (d && d.incoming[g.type] > 0) d.incoming[g.type]--; }
    const fl = this.flags.get(g.flag);
    if (fl) fl.goods = fl.goods.filter((x) => x !== g.id);
    this.goods.delete(g.id);
  }

  roadsChanged() { this.roadVersion++; this.routeCache.clear(); }

  cmdDemolish(p, t) {
    if (this.bAt[t]) {
      const b = this.buildings.get(this.bAt[t]);
      if (!b || b.owner !== p || b.type === 'hq') return { ok: false };
      this.destroyBuilding(b, true);
      return { ok: true };
    }
    if (this.fAt[t]) {
      const f = this.flags.get(this.fAt[t]);
      if (!f || f.owner !== p) return { ok: false };
      if (f.building && this.buildings.get(f.building) && this.buildings.get(f.building).type === 'hq') return { ok: false };
      this.destroyFlag(f, true);
      return { ok: true };
    }
    if (this.rAt[t]) {
      const r = this.roads.get(this.rAt[t]);
      if (!r || r.owner !== p) return { ok: false };
      this.removeRoad(r);
      return { ok: true };
    }
    return { ok: false };
  }

  destroyFlag(f, own) {
    if (!this.flags.has(f.id)) return;
    for (const rid of f.roads.slice()) { const r = this.roads.get(rid); if (r) this.removeRoad(r); }
    if (f.building) { const b = this.buildings.get(f.building); if (b) this.destroyBuilding(b, own, true); }
    for (const gid of f.goods.slice()) { const g = this.goods.get(gid); if (g) this.destroyGood(g); }
    this.flags.delete(f.id);
    if (this.fAt[f.t] === f.id) this.fAt[f.t] = 0;
  }

  destroyBuilding(b, own, fromFlag) {
    if (!this.buildings.has(b.id)) return;
    this.buildings.delete(b.id);
    if (this.bAt[b.t] === b.id) this.bAt[b.t] = 0;
    const fl = this.flags.get(b.flag);
    if (fl && fl.building === b.id) fl.building = 0;
    // worker & builder
    for (const uid of [b.worker, b.builder]) { const u = this.units.get(uid); if (u) this.returnBot(u); }
    for (const u of this.units.values()) {
      if ((u.kind === 'worker' || u.kind === 'builder' || u.kind === 'soldier') && u.dest === b.id) {
        if (u.kind === 'soldier') this.returnSoldier(u); else this.returnBot(u);
      }
      if ((u.kind === 'attacker') && u.target === b.id) this.sendHome(u);
      if (u.kind === 'attacker' && u.home === b.id) u.home = 0;
    }
    // goods heading here
    for (const g of this.goods.values()) if (g.dest === b.id) g.dest = 0;
    const p = b.owner;
    if (own) {
      const wh = this.nearestWarehouse(p, fl ? fl.id : 0, true, b.id);
      if (wh) { for (const lv of b.soldiers) wh.robots.push(lv); }
    } else {
      this.players[p].stats.losses += b.soldiers.length;
    }
    if (b.type === 'hq' || B[b.type].kind === 'store') {
      // stock lost
    }
    this.duels = this.duels.filter((d) => d.target !== b.id);
    if (this.isMil(b) && b.state === 'active') this.recomputeTerritory();
  }

  returnBot(u) {
    this.units.delete(u.id);
    const p = u.owner;
    const wh = this.anyWarehouse(p);
    if (wh) wh.stock.bot++;
  }

  returnSoldier(u) {
    this.units.delete(u.id);
    const wh = this.anyWarehouse(u.owner);
    if (wh) wh.robots.push(u.level);
  }

  anyWarehouse(p) {
    const hq = this.buildings.get(this.players[p].hq);
    if (hq && hq.owner === p) return hq;
    for (const b of this.buildings.values()) if (b.owner === p && this.isWarehouse(b)) return b;
    return null;
  }

  // ---------------- routing ----------------
  route(destFlagId) {
    let rt = this.routeCache.get(destFlagId);
    if (rt) return rt;
    const dist = new Map(), next = new Map();
    dist.set(destFlagId, 0);
    // simple Dijkstra with array-based PQ (graphs are small)
    const open = [[0, destFlagId]];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, u] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (d > dist.get(u)) continue;
      const fu = this.flags.get(u); if (!fu) continue;
      for (const rid of fu.roads) {
        const r = this.roads.get(rid); if (!r) continue;
        const v = r.a === u ? r.b : r.a;
        const nd = d + r.path.length - 1 + 1;
        if (!dist.has(v) || nd < dist.get(v)) { dist.set(v, nd); next.set(v, rid); open.push([nd, v]); }
      }
    }
    rt = { dist, next };
    this.routeCache.set(destFlagId, rt);
    return rt;
  }

  tilePath(fromFlag, toFlag) {
    const rt = this.route(toFlag);
    if (!rt.dist.has(fromFlag)) return null;
    let cur = fromFlag;
    const tiles = [this.flags.get(cur).t];
    let guard = 0;
    while (cur !== toFlag && guard++ < 500) {
      const r = this.roads.get(rt.next.get(cur));
      if (!r) return null;
      if (r.a === cur) { for (let i = 1; i < r.path.length; i++) tiles.push(r.path[i]); cur = r.b; }
      else { for (let i = r.path.length - 2; i >= 0; i--) tiles.push(r.path[i]); cur = r.a; }
    }
    return tiles;
  }

  nearestWarehouse(p, flagId, any, excludeId, pred) {
    let best = null, bd = 1e9;
    const rt = flagId ? this.route(flagId) : null;
    for (const b of this.buildings.values()) {
      if (b.owner !== p || !this.isWarehouse(b) || b.id === excludeId) continue;
      if (pred && !pred(b)) continue;
      const d = rt && rt.dist.has(b.flag) ? rt.dist.get(b.flag) : (any ? 5000 + Math.abs(b.x) : 1e9);
      if (d < bd) { bd = d; best = b; }
    }
    return bd < 1e9 ? best : null;
  }

  walkPath(from, to) {
    // BFS on walkable tiles (all but water)
    if (from === to) return [from];
    const S = this.W * this.H, prev = new Int32Array(S).fill(-1);
    const q = [from]; prev[from] = from;
    let found = false;
    for (let qi = 0; qi < q.length && !found; qi++) {
      const t = q[qi]; const x = t % this.W, y = (t / this.W) | 0;
      for (const [dx, dy] of N4) {
        const nx = x + dx, ny = y + dy; if (!this.inb(nx, ny)) continue;
        const nt = ny * this.W + nx;
        if (prev[nt] !== -1) continue;
        if (this.terrain[nt] === T.WATER && nt !== to) continue;
        prev[nt] = t; q.push(nt);
        if (nt === to) { found = true; break; }
      }
    }
    if (!found) return null;
    const path = [to];
    let c = to;
    while (c !== from) { c = prev[c]; path.push(c); }
    return path.reverse();
  }

  // ---------------- territory ----------------
  recomputeTerritory() {
    const W = this.W, H = this.H;
    const old = this.owner.slice();
    const cover = new Array(this.players.length);
    const mils = [...this.buildings.values()].filter((b) => this.claims(b));
    const covered = (p, x, y) => {
      for (const b of mils) if (b.owner === p) {
        const r = B[b.type].radius; if ((b.x - x) ** 2 + (b.y - y) ** 2 <= r * r) return true;
      }
      return false;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = y * W + x;
      const o = old[t];
      if (o >= 0 && this.players[o].alive && covered(o, x, y)) continue;
      let best = -1, bd = 1e9;
      for (const b of mils) {
        const r = B[b.type].radius; const d = (b.x - x) ** 2 + (b.y - y) ** 2;
        if (d <= r * r && d < bd) { bd = d; best = b.owner; }
      }
      this.owner[t] = best;
    }
    // military building tiles always belong to their owner
    for (const b of mils) { this.owner[b.t] = b.owner; const f = this.flags.get(b.flag); if (f) this.owner[f.t] = b.owner; }
    this.terrVersion++;
    // burn everything standing on foreign land
    for (const r of [...this.roads.values()]) {
      if (r.path.some((t, i) => i > 0 && i < r.path.length - 1 && this.owner[t] !== r.owner)) this.removeRoad(r);
    }
    for (const b of [...this.buildings.values()]) {
      if (this.owner[b.t] !== b.owner) { if (this.isMil(b) && b.state === 'active' && b.soldiers.length) continue; this.destroyBuilding(b, false); }
    }
    for (const f of [...this.flags.values()]) if (this.owner[f.t] !== f.owner) this.destroyFlag(f, false);
    for (const p of this.players) {
      let c = 0; for (let t = 0; t < W * H; t++) if (this.owner[t] === p.idx) c++;
      p.land = c; if (c > p.stats.maxLand) p.stats.maxLand = c;
    }
  }

  // ---------------- simulation ----------------
  tick() {
    if (this.over) return;
    this.tickN++;
    if (this.tickN % 5 === 0) this.economy();
    for (const f of this.flags.values()) this.flagTick(f);
    for (const u of [...this.units.values()]) if (this.units.has(u.id)) this.unitTick(u);
    for (const b of [...this.buildings.values()]) if (this.buildings.has(b.id)) this.buildingTick(b);
    this.combatTick();
    if (this.tickN % 10 === 0) this.growTick();
    if (this.tickN % 20 === 0) this.checkElimination();
  }

  growTick() {
    for (let t = 0; t < this.terrain.length; t++) {
      if (this.terrain[t] === T.TREE && this.res[t] < CFG.TREE_GROW) {
        const before = this.res[t] < CFG.TREE_GROW / 2;
        this.res[t] = Math.min(CFG.TREE_GROW, this.res[t] + 10);
        if ((before && this.res[t] >= CFG.TREE_GROW / 2) || this.res[t] === CFG.TREE_GROW) this.terrDirty.add(t);
      }
    }
  }

  newGood(p, type, flag) {
    const g = { id: this.id(), type, owner: p, flag: flag.id, dest: 0, reserved: 0, carrier: 0, nextRoad: 0, age: 0 };
    this.goods.set(g.id, g); flag.goods.push(g.id);
    return g;
  }

  setDest(g, b) {
    if (g.dest === (b ? b.id : 0)) return;
    if (g.dest) { const d = this.buildings.get(g.dest); if (d && d.incoming[g.type] > 0) d.incoming[g.type]--; }
    g.dest = b ? b.id : 0;
    if (b) b.incoming[g.type]++;
  }

  economy() {
    const perPlayer = this.players.map(() => ({ req: [], wh: [] }));
    for (const b of this.buildings.values()) {
      const P = perPlayer[b.owner]; if (!P) continue;
      const def = B[b.type];
      if (this.isWarehouse(b)) P.wh.push(b);
      if (b.state === 'site') {
        for (const g in b.need) { const miss = b.need[g] - b.delivered[g] - b.incoming[g]; if (miss > 0) P.req.push([b, g, miss, 0]); }
      } else if (def.kind === 'eco' && def.in && !b.paused) {
        for (const g in def.in) { const miss = CFG.INPUT_CAP - b.stock[g] - b.incoming[g]; if (miss > 0) P.req.push([b, g, Math.min(2, miss), 1]); }
      } else if (def.kind === 'mil' && b.state === 'active') {
        if (b.soldiers.some((l) => l < D.MAX_LEVEL) && b.stock.data + b.incoming.data < 1) P.req.push([b, 'data', 1, 2]);
      }
    }
    for (let p = 0; p < this.players.length; p++) {
      if (!this.players[p].alive) continue;
      const P = perPlayer[p];
      // construction first, then production, rotate fairness
      P.req.sort((a, b) => a[3] - b[3] || ((a[0].id * 7 + this.tickN) % 13) - ((b[0].id * 7 + this.tickN) % 13));
      let budget = 40;
      for (const [b, g, miss] of P.req) {
        if (budget <= 0) break;
        const fl = this.flags.get(b.flag); if (!fl) continue;
        const rt = this.route(fl.id);
        for (let k = 0; k < miss && budget > 0; k++) {
          budget--;
          // candidates: loose goods at flags & goods heading to warehouses
          let best = null, bd = 1e9, bwh = null;
          for (const gd of this.goods.values()) {
            if (gd.owner !== p || gd.type !== g || gd.carrier) continue;
            if (gd.dest) { const db = this.buildings.get(gd.dest); if (!db || !this.isWarehouse(db)) continue; }
            const d = rt.dist.get(gd.flag);
            if (d !== undefined && d < bd) { bd = d; best = gd; }
          }
          for (const w of P.wh) {
            if (w.stock[g] <= 0 || w.id === b.id) continue;
            const wf = this.flags.get(w.flag);
            if (!wf || wf.goods.length >= CFG.FLAG_CAP) continue;
            const d = rt.dist.get(w.flag);
            if (d !== undefined && d + 2 < bd) { bd = d + 2; best = null; bwh = w; }
          }
          if (bwh && !best) {
            bwh.stock[g]--;
            const gd = this.newGood(p, g, this.flags.get(bwh.flag));
            this.setDest(gd, b);
          } else if (best) {
            this.setDest(best, b);
          } else break;
        }
      }
      // units: builders, workers, carriers, soldiers
      for (const b of this.buildings.values()) {
        if (b.owner !== p) continue;
        if (b.state === 'site' && !b.builder && !b.builderComing) this.dispatchBot(p, b, 'builder');
        else if (b.state === 'active' && this.needsWorker(b) && !b.worker && !b.workerComing) this.dispatchBot(p, b, 'worker');
        else if (b.state === 'active' && B[b.type].kind === 'mil') {
          const want = B[b.type].cap - b.soldiers.length - b.incomingSoldiers;
          if (want > 0) this.dispatchSoldiers(p, b, want);
        }
      }
      for (const r of this.roads.values()) if (r.owner === p && !r.carrier && !r.carrierComing) this.dispatchCarrier(p, r);
    }
    // loose goods without destination -> nearest warehouse
    for (const gd of this.goods.values()) {
      if (gd.dest || gd.carrier) continue;
      const wh = this.nearestWarehouse(gd.owner, gd.flag, false);
      if (wh) { if (wh.flag === gd.flag) this.deliver(gd, wh); else this.setDest(gd, wh); }
    }
  }

  dispatchBot(p, b, kind) {
    const wh = this.nearestWarehouse(p, b.flag, false, 0, (w) => w.stock.bot > 0);
    if (!wh) return;
    const path = this.tilePath(wh.flag, b.flag);
    if (!path) return;
    wh.stock.bot--;
    const u = this.spawnUnit(p, kind, [wh.t, ...path, b.t]);
    u.dest = b.id;
    if (kind === 'builder') b.builderComing = u.id; else b.workerComing = u.id;
  }

  dispatchCarrier(p, r) {
    const fa = this.flags.get(r.a); if (!fa) return;
    const wh = this.nearestWarehouse(p, r.a, false, 0, (w) => w.stock.bot > 0);
    if (!wh) return;
    const path = this.tilePath(wh.flag, r.a);
    if (!path) return;
    wh.stock.bot--;
    const u = this.spawnUnit(p, 'carrierWalk', [wh.t, ...path]);
    u.road = r.id;
    r.carrierComing = u.id;
  }

  dispatchSoldiers(p, b, want) {
    const wh = this.nearestWarehouse(p, b.flag, false, 0, (w) => w.robots.length > (w.type === 'hq' ? CFG.HQ_KEEP : 0));
    if (!wh) return;
    const path = this.tilePath(wh.flag, b.flag);
    if (!path) return;
    const avail = wh.robots.length - (wh.type === 'hq' ? CFG.HQ_KEEP : 0);
    const n = Math.min(want, avail, 2);
    wh.robots.sort((a, c) => c - a);
    for (let i = 0; i < n; i++) {
      const lv = wh.robots.shift();
      const u = this.spawnUnit(p, 'soldier', [wh.t, ...path, b.t]);
      u.level = lv; u.dest = b.id; u.pi = -i * 1.5;
      b.incomingSoldiers++;
    }
  }

  spawnUnit(p, kind, path) {
    const u = { id: this.id(), owner: p, kind, path, pi: 0, level: 0, hp: 0, dest: 0, road: 0, ri: 0, carry: 0, job: null };
    this.units.set(u.id, u);
    return u;
  }

  deliver(g, b) {
    const fl = this.flags.get(g.flag);
    if (fl) fl.goods = fl.goods.filter((x) => x !== g.id);
    this.goods.delete(g.id);
    if (b.incoming[g.type] > 0 && g.dest === b.id) b.incoming[g.type]--;
    if (b.state === 'site') { b.delivered[g.type]++; return; }
    if (this.isWarehouse(b)) {
      if (g.type === 'bot') b.stock.bot++;
      else if (g.type === 'robot') b.robots.push(0);
      else b.stock[g.type]++;
      return;
    }
    b.stock[g.type]++;
  }

  flagTick(f) {
    if (!f.goods.length) return;
    for (const gid of f.goods.slice()) {
      const g = this.goods.get(gid); if (!g) { f.goods = f.goods.filter((x) => x !== gid); continue; }
      g.age++;
      if (!g.dest) { g.nextRoad = 0; continue; }
      const db = this.buildings.get(g.dest);
      if (!db || db.owner !== g.owner) { g.dest = 0; g.nextRoad = 0; continue; }
      if (db.flag === f.id) { if (!g.reserved) this.deliver(g, db); continue; }
      const rt = this.route(db.flag);
      const nr = rt.next.get(f.id) || 0;
      if (!nr) {
        g.nextRoad = 0;
        if (g.age > 300) { this.setDest(g, null); g.age = 0; }
        continue;
      }
      if (g.nextRoad !== nr && g.reserved) {
        // reservation made for a different road - drop it
        g.reserved = 0;
      }
      g.nextRoad = nr;
    }
  }

  unitPos(u) {
    if (u.kind === 'carrier') {
      const r = this.roads.get(u.road); if (!r) return this.xy(0);
      return this.lerpPath(r.path, u.ri);
    }
    if (u.kind === 'fighter' || u.kind === 'inside') return [u.fx, u.fy];
    return this.lerpPath(u.path, Math.max(0, u.pi));
  }

  lerpPath(path, pi) {
    const i = Math.min(path.length - 1, Math.max(0, Math.floor(pi)));
    const j = Math.min(path.length - 1, i + 1);
    const f = Math.min(1, Math.max(0, pi - i));
    const [x0, y0] = this.xy(path[i]), [x1, y1] = this.xy(path[j]);
    return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
  }

  advance(u, speed) {
    u.pi += speed;
    if (u.pi >= u.path.length - 1) { u.pi = u.path.length - 1; return true; }
    return false;
  }

  unitTick(u) {
    switch (u.kind) {
      case 'builder': case 'worker': {
        if (u.state === 'inside' || u.state === 'site') return;
        if (u.state === 'field') return this.fieldTick(u);
        if (this.advance(u, CFG.WALK_SPEED)) {
          const b = this.buildings.get(u.dest);
          if (!b || b.owner !== u.owner) return this.returnBot(u);
          if (u.kind === 'builder') { b.builder = u.id; b.builderComing = 0; u.state = 'site'; }
          else { b.worker = u.id; b.workerComing = 0; u.state = 'inside'; }
        }
        return;
      }
      case 'carrierWalk': {
        if (this.advance(u, CFG.WALK_SPEED)) {
          const r = this.roads.get(u.road);
          if (!r || r.carrier) return this.returnBot(u);
          u.kind = 'carrier'; u.ri = 0; u.job = null; u.carry = 0; r.carrier = u.id; r.carrierComing = 0;
        }
        return;
      }
      case 'carrier': return this.carrierTick(u);
      case 'soldier': {
        if (this.advance(u, CFG.WALK_SPEED)) {
          const b = this.buildings.get(u.dest);
          if (!b || b.owner !== u.owner || b.state !== 'active') return this.returnSoldier(u);
          b.incomingSoldiers = Math.max(0, b.incomingSoldiers - 1);
          const first = b.soldiers.length === 0;
          b.soldiers.push(u.level);
          this.units.delete(u.id);
          if (first) { this.recomputeTerritory(); this.event(u.owner, 'occupied', b.x, b.y); }
        }
        return;
      }
      case 'attacker': {
        if (u.state === 'waiting' || u.state === 'fighting') {
          const t = this.buildings.get(u.target);
          if (!t || t.owner === u.owner) this.sendHome(u);
          return;
        }
        if (this.advance(u, CFG.WALK_SPEED * 1.1)) {
          const t = this.buildings.get(u.target);
          if (!t || t.owner === u.owner) return this.sendHome(u);
          u.state = 'waiting';
          const [x, y] = this.unitPos(u); u.fx = x; u.fy = y;
          t.attackers.push(u.id);
        }
        return;
      }
      case 'returning': {
        if (this.advance(u, CFG.WALK_SPEED)) {
          const h = this.buildings.get(u.home);
          if (h && h.owner === u.owner && h.state === 'active' && this.isMil(h)) {
            const g = this.garrison(h);
            if (h.type === 'hq' || g.length < B[h.type].cap) { g.push(u.level); this.units.delete(u.id); return; }
          }
          this.returnSoldier(u);
        }
        return;
      }
    }
  }

  carrierTick(u) {
    const r = this.roads.get(u.road);
    if (!r) { this.units.delete(u.id); return; }
    const L = r.path.length - 1;
    const fa = this.flags.get(r.a), fb = this.flags.get(r.b);
    if (!fa || !fb) return;
    const moveTo = (target) => {
      if (Math.abs(u.ri - target) <= CFG.CARRIER_SPEED) { u.ri = target; return true; }
      u.ri += Math.sign(target - u.ri) * CFG.CARRIER_SPEED; return false;
    };
    if (u.carry) {
      const g = this.goods.get(u.carry);
      if (!g) { u.carry = 0; u.job = null; return; }
      const toB = u.job === 'toB';
      const tf = toB ? fb : fa;
      if (moveTo(toB ? L : 0)) {
        if (tf.goods.length >= CFG.FLAG_CAP) {
          // swap with a good waiting to travel back on this road
          const sw = tf.goods.map((x) => this.goods.get(x)).find((x) => x && x.nextRoad === r.id && !x.reserved);
          if (!sw) return; // wait
          tf.goods = tf.goods.filter((x) => x !== sw.id);
          sw.flag = 0; sw.carrier = u.id;
          g.flag = tf.id; g.carrier = 0; g.reserved = 0; g.nextRoad = 0; tf.goods.push(g.id);
          u.carry = sw.id; u.job = toB ? 'toA' : 'toB';
          return;
        }
        g.flag = tf.id; g.carrier = 0; g.reserved = 0; g.nextRoad = 0; tf.goods.push(g.id);
        u.carry = 0; u.job = null;
        this.flagTick(tf);
        // try pick up immediately from this flag
        this.carrierPick(u, r, tf === fa ? 'a' : 'b');
      }
      return;
    }
    if (u.job === 'pickA' || u.job === 'pickB') {
      const fl = u.job === 'pickA' ? fa : fb;
      const g = this.goods.get(u.pickId);
      if (!g || g.flag !== fl.id || g.reserved !== u.id) { if (g && g.reserved === u.id) g.reserved = 0; u.job = null; return; }
      if (moveTo(u.job === 'pickA' ? 0 : L)) {
        fl.goods = fl.goods.filter((x) => x !== g.id);
        g.flag = 0; g.carrier = u.id; g.reserved = 0;
        u.carry = g.id; u.job = u.job === 'pickA' ? 'toB' : 'toA';
      }
      return;
    }
    // idle: look for work at either end (prefer closer end)
    const nearA = u.ri <= L / 2;
    if (!this.carrierPick(u, r, nearA ? 'a' : 'b') && !this.carrierPick(u, r, nearA ? 'b' : 'a')) {
      moveTo(L / 2);
    }
  }

  carrierPick(u, r, end) {
    const from = this.flags.get(end === 'a' ? r.a : r.b), to = this.flags.get(end === 'a' ? r.b : r.a);
    if (!from || !to) return false;
    if (to.goods.length >= CFG.FLAG_CAP && !to.goods.some((x) => { const g = this.goods.get(x); return g && g.nextRoad === r.id; })) return false;
    for (const gid of from.goods) {
      const g = this.goods.get(gid);
      if (g && g.nextRoad === r.id && !g.reserved) {
        g.reserved = u.id; u.pickId = g.id; u.job = end === 'a' ? 'pickA' : 'pickB';
        return true;
      }
    }
    return false;
  }

  // field workers (harvester, seeder, quarry)
  findFieldTarget(b) {
    const def = B[b.type];
    let best = -1, bd = 1e9;
    const R = def.range;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = b.x + dx, y = b.y + dy; if (!this.inb(x, y)) continue;
      const d = dx * dx + dy * dy; if (d > R * R || d >= bd) continue;
      const t = this.idx(x, y);
      if (this.reservedTiles.has(t)) continue;
      if (!this.fieldTileOk(b.owner, t, def.job)) continue;
      const ter = this.terrain[t];
      if (def.job === 'harvest' && ter === T.TREE && this.res[t] >= CFG.TREE_GROW) { best = t; bd = d; }
      else if (def.job === 'quarry' && ter === T.ROCK) { best = t; bd = d; }
      else if (def.job === 'quarry' && ter === T.MOUNT && !this.bAt[t]) { if (d + 40 < bd) { best = t; bd = d + 40; } }
      else if (def.job === 'plant' && ter === T.GRASS && !this.bAt[t] && !this.fAt[t] && !this.rAt[t] && this.plantOk(x, y)) { best = t; bd = d + this.rand() * 4; }
    }
    return best;
  }

  // field workers may harvest and quarry on their own or neutral land, never on enemy land; planting only on own land
  fieldTileOk(p, t, job) {
    const o = this.owner[t];
    return job === 'plant' ? o === p : (o === p || o < 0);
  }

  plantOk(x, y) {
    // keep space around flags/buildings free
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if (!this.inb(nx, ny)) continue;
      const t = this.idx(nx, ny);
      if (this.fAt[t] || this.bAt[t]) return false;
    }
    if (this.inb(x, y + 1) && this.rAt[this.idx(x, y + 1)]) return false;
    return true;
  }

  fieldTick(u) {
    const b = this.buildings.get(u.dest);
    if (!b) { this.reservedTiles.delete(u.target); return this.returnBot(u); }
    if (u.phase === 'out') {
      if (this.advance(u, CFG.WALK_SPEED)) { u.phase = 'work'; u.wt = B[b.type].work * (this.terrain[u.target] === T.MOUNT ? 2 : 1); }
    } else if (u.phase === 'work') {
      if (--u.wt <= 0) {
        const t = u.target, job = B[b.type].job;
        const ter = this.terrain[t];
        let got = false;
        if (!this.fieldTileOk(b.owner, t, job)) { /* border moved while walking: come back empty */ }
        else if (job === 'harvest' && ter === T.TREE && this.res[t] >= CFG.TREE_GROW) { this.setTer(t, T.GRASS); got = true; }
        else if (job === 'quarry' && ter === T.ROCK) { this.res[t]--; got = true; if (this.res[t] <= 0) this.setTer(t, T.GRASS); }
        else if (job === 'quarry' && ter === T.MOUNT) { got = true; }
        else if (job === 'plant' && ter === T.GRASS && !this.bAt[t] && !this.fAt[t] && !this.rAt[t]) { this.terrain[t] = T.TREE; this.res[t] = 1; this.terrDirty.add(t); }
        this.reservedTiles.delete(t);
        u.carryOut = got ? B[b.type].out : null;
        u.path = u.path.slice().reverse(); u.pi = 0; u.phase = 'back';
      }
    } else if (u.phase === 'back') {
      if (this.advance(u, CFG.WALK_SPEED)) {
        u.state = 'inside'; u.phase = null;
        if (u.carryOut) { b.pendingOut = (b.pendingOut || 0) + 1; }
        b.timer = 0;
      }
    }
  }

  buildingTick(b) {
    const def = B[b.type];
    const fl = this.flags.get(b.flag);
    if (!fl) { this.destroyBuilding(b, false, true); return; }
    if (b.state === 'site') {
      const builder = this.units.get(b.builder);
      if (!builder) return;
      let have = 0, tot = 0;
      for (const g in b.need) { have += b.delivered[g]; tot += b.need[g]; }
      const allowed = tot ? (have / tot) * b.buildTime : b.buildTime;
      if (b.progress < allowed) b.progress++;
      if (b.progress >= b.buildTime) {
        b.state = 'active'; b.progress = b.buildTime;
        this.players[b.owner].stats.built++;
        this.event(b.owner, 'built:' + b.type, b.x, b.y);
        if (this.needsWorker(b)) { b.worker = builder.id; builder.kind = 'worker'; builder.state = 'inside'; b.builder = 0; }
        else { b.builder = 0; this.returnBot(builder); }
      }
      return;
    }
    if (b.paused) return;
    // datacenter data -> level up
    if (def.kind === 'mil' && b.stock.data > 0) {
      let li = -1; for (let i = 0; i < b.soldiers.length; i++) if (b.soldiers[i] < D.MAX_LEVEL && (li < 0 || b.soldiers[i] < b.soldiers[li])) li = i;
      if (li >= 0) { b.stock.data--; b.soldiers[li]++; }
    }
    if (b.type === 'hq' && this.tickN % 400 === 0) {
      // cloning bay: slow natural population growth so an economy can never fully stall
      if (this.totals(b.owner).population < 90) b.stock.bot++;
    }
    if (b.type === 'hq' || b.type === 'depot') {
      if (b.stock.data > 0 && this.tickN % 50 === 0) {
        let li = -1; for (let i = 0; i < b.robots.length; i++) if (b.robots[i] < D.MAX_LEVEL && (li < 0 || b.robots[i] < b.robots[li])) li = i;
        if (li >= 0) { b.stock.data--; b.robots[li]++; }
      }
      return;
    }
    if (def.kind === 'field') {
      const w = this.units.get(b.worker);
      if (!w || w.state !== 'inside') return;
      if (b.pendingOut) {
        if (fl.goods.length < CFG.FLAG_CAP) { b.pendingOut--; this.newGood(b.owner, def.out, fl); this.players[b.owner].stats.produced++; }
        return;
      }
      if (++b.timer < 15) return;
      b.timer = 0;
      const tgt = this.findFieldTarget(b);
      if (tgt < 0) { b.depleted = true; b.depT = (b.depT || 0) + 1; return; }
      b.depT = 0;
      b.depleted = false;
      const path = this.walkPath(b.t, tgt);
      if (!path) return;
      this.reservedTiles.add(tgt);
      w.state = 'field'; w.phase = 'out'; w.path = path; w.pi = 0; w.target = tgt;
      return;
    }
    if (def.kind === 'eco') {
      const w = this.units.get(b.worker);
      if (!w) return;
      for (const g in def.in) if (b.stock[g] < def.in[g]) { b.waiting = true; return; }
      const outN = def.outN || 1;
      if (fl.goods.length + outN > CFG.FLAG_CAP) { b.waiting = true; return; }
      if (def.mine) {
        let found = -1;
        for (let dy = -2; dy <= 2 && found < 0; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (!this.inb(b.x + dx, b.y + dy)) continue;
          const t = this.idx(b.x + dx, b.y + dy);
          if (this.terrain[t] === T.MOUNT && this.mineral[t] === def.mine && this.mineAmt[t] > 0) { found = t; break; }
        }
        if (found < 0) { b.depleted = true; b.depT = (b.depT || 0) + 1; return; }
        b.mineTile = found;
      }
      b.waiting = false;
      if (++b.timer >= def.time) {
        b.timer = 0;
        for (const g in def.in) b.stock[g] -= def.in[g];
        if (def.mine && b.mineTile >= 0) { this.mineAmt[b.mineTile]--; }
        for (let i = 0; i < outN; i++) this.newGood(b.owner, def.out, fl);
        this.players[b.owner].stats.produced += outN;
      }
    }
  }

  // ---------------- combat ----------------
  attackSources(p, target) {
    const out = [];
    for (const b of this.buildings.values()) {
      if (b.owner !== p || !this.isMil(b) || b.state !== 'active') continue;
      const d = Math.hypot(b.x - target.x, b.y - target.y);
      if (d > CFG.ATTACK_RANGE) continue;
      const g = this.garrison(b);
      const keep = b.type === 'hq' ? CFG.HQ_KEEP : 1;
      const avail = g.length - keep;
      if (avail > 0) out.push({ b, avail, d });
    }
    out.sort((a, c) => a.d - c.d);
    return out;
  }

  canAttack(p, target) {
    return target && target.owner !== p && this.isMil(target) && target.state === 'active' && this.players[target.owner].alive;
  }

  cmdAttack(p, tid, n) {
    const target = this.buildings.get(tid);
    if (!this.canAttack(p, target)) return { ok: false, err: 'target' };
    n = Math.max(1, Math.min(n || 1, 40));
    const srcs = this.attackSources(p, target);
    const tf = this.flags.get(target.flag);
    let sent = 0;
    for (const s of srcs) {
      const g = this.garrison(s.b);
      g.sort((a, c) => c - a);
      let take = Math.min(s.avail, n - sent);
      while (take-- > 0) {
        const lv = g.shift();
        const sf = this.flags.get(s.b.flag);
        const path = this.walkPath(s.b.t, this.attackSpot(tf.t, sent));
        if (!path) { g.push(lv); break; }
        const u = this.spawnUnit(p, 'attacker', path);
        u.level = lv; u.hp = this.maxHp(lv); u.target = target.id; u.home = s.b.id; u.pi = -sent * 0.6;
        sent++;
      }
      if (sent >= n) break;
    }
    if (sent) this.event(target.owner, 'underattack', target.x, target.y);
    return sent ? { ok: true, sent } : { ok: false, err: 'nosoldiers' };
  }

  attackSpot(ft, i) {
    const [x, y] = this.xy(ft);
    const spots = [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, 2], [-2, 1], [2, 1], [-2, 0], [2, 0]];
    const [dx, dy] = spots[i % spots.length];
    const nx = Math.max(1, Math.min(this.W - 2, x + dx)), ny = Math.max(1, Math.min(this.H - 2, y + dy));
    const t = this.idx(nx, ny);
    return this.terrain[t] === T.WATER ? ft : t;
  }

  maxHp(lv) { return 100 + lv * 30; }

  sendHome(u) {
    const h = this.buildings.get(u.home);
    const [x, y] = this.unitPos(u);
    const from = this.idx(Math.round(x), Math.round(y));
    let dest = h && h.owner === u.owner ? h : null;
    if (!dest) {
      let bd = 1e9;
      for (const b of this.buildings.values()) if (b.owner === u.owner && this.isMil(b) && b.state === 'active') {
        const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; dest = b; }
      }
    }
    if (!dest) { this.units.delete(u.id); return; }
    const path = this.walkPath(from, dest.t);
    if (!path) { this.units.delete(u.id); return; }
    u.kind = 'returning'; u.home = dest.id; u.path = path; u.pi = 0; u.state = null;
  }

  combatTick() {
    for (const b of this.buildings.values()) {
      if (!b.attackers.length) continue;
      b.attackers = b.attackers.filter((id) => { const u = this.units.get(id); return u && u.kind === 'attacker' && u.target === b.id; });
      if (!b.attackers.length) continue;
      let duel = this.duels.find((d) => d.target === b.id);
      if (!duel) {
        const g = this.garrison(b);
        const au = this.units.get(b.attackers[0]);
        if (g.length > 0) {
          g.sort((a, c) => c - a);
          const lv = g.shift();
          au.state = 'fighting';
          const fl = this.flags.get(b.flag); const [fx, fy] = this.xy(fl.t);
          duel = { target: b.id, att: au.id, defLv: lv, defHp: this.maxHp(lv), defOwner: b.owner, x: fx, y: fy, t: 0, hit: 0 };
          this.duels.push(duel);
        } else {
          this.capture(b, au);
          continue;
        }
      }
      // resolve duel
      const au = this.units.get(duel.att);
      if (!au) { this.garrison(b).push(duel.defLv); this.duels = this.duels.filter((d) => d !== duel); continue; }
      duel.t++;
      if (duel.t % 6 === 0) {
        const r = this.rand;
        duel.hit = 0;
        if (r() < 0.55 + 0.07 * (au.level - duel.defLv)) { duel.defHp -= 14 + au.level * 6 + ((r() * 12) | 0); duel.hit |= 1; }
        if (r() < 0.53 + 0.07 * (duel.defLv - au.level)) { au.hp -= 14 + duel.defLv * 6 + ((r() * 12) | 0); duel.hit |= 2; }
        if (duel.defHp <= 0) {
          this.players[au.owner].stats.kills++; this.players[b.owner].stats.losses++;
          au.state = 'waiting';
          this.duels = this.duels.filter((d) => d !== duel);
          if (this.garrison(b).length === 0) this.capture(b, au);
        } else if (au.hp <= 0) {
          this.players[b.owner].stats.kills++; this.players[au.owner].stats.losses++;
          this.units.delete(au.id);
          b.attackers = b.attackers.filter((x) => x !== au.id);
          this.garrison(b).push(duel.defLv);
          this.duels = this.duels.filter((d) => d !== duel);
        }
      }
    }
  }

  capture(b, au) {
    const loser = b.owner, winner = au.owner;
    const others = b.attackers.map((id) => this.units.get(id)).filter((u) => u && u.owner === winner);
    b.attackers = [];
    this.duels = this.duels.filter((d) => d.target !== b.id);
    this.players[winner].stats.conquered++;
    if (b.type === 'hq') {
      this.event(loser, 'hqlost', b.x, b.y);
      this.event(winner, 'hqdestroyed', b.x, b.y);
      const fl = this.flags.get(b.flag);
      this.destroyBuilding(b, false, true);
      if (fl) this.destroyFlag(fl, false);
      for (const u of others) this.sendHome(u);
      this.recomputeTerritory();
      return;
    }
    // ownership transfer
    const fl = this.flags.get(b.flag);
    if (fl) {
      for (const rid of fl.roads.slice()) { const r = this.roads.get(rid); if (r) this.removeRoad(r); }
      for (const gid of fl.goods.slice()) { const g = this.goods.get(gid); if (g) this.destroyGood(g); }
      fl.owner = winner;
    }
    for (const g of this.goods.values()) if (g.dest === b.id) g.dest = 0;
    for (const k of GOOD_LIST) { b.incoming[k] = 0; b.stock[k] = 0; }
    b.owner = winner; b.soldiers = []; b.incomingSoldiers = 0;
    const cap = B[b.type].cap;
    for (const u of others) {
      if (b.soldiers.length < cap) { b.soldiers.push(u.level); this.units.delete(u.id); }
      else this.sendHome(u);
    }
    this.event(loser, 'lost', b.x, b.y);
    this.event(winner, 'conquered', b.x, b.y);
    this.recomputeTerritory();
  }

  checkElimination() {
    for (const p of this.players) {
      if (!p.alive) continue;
      let ok = false;
      for (const b of this.buildings.values()) if (b.owner === p.idx && this.claims(b)) { ok = true; break; }
      if (!ok) this.eliminate(p.idx, false);
    }
    const alive = this.players.filter((p) => p.alive);
    if (alive.length <= 1 && this.players.length > 1) {
      this.over = true; this.winner = alive.length ? alive[0].idx : -1;
    }
  }

  eliminate(pi, surrender) {
    const p = this.players[pi];
    if (!p.alive) return;
    p.alive = false; p.surrendered = surrender;
    for (const q of this.players) this.event(q.idx, 'eliminated:' + pi, 0, 0);
    for (const u of [...this.units.values()]) if (u.owner === pi) this.units.delete(u.id);
    for (const b of [...this.buildings.values()]) if (b.owner === pi) { this.buildings.delete(b.id); this.bAt[b.t] = 0; }
    for (const r of [...this.roads.values()]) if (r.owner === pi) this.removeRoad(r);
    for (const f of [...this.flags.values()]) if (f.owner === pi) this.destroyFlag(f, false);
    for (const g of [...this.goods.values()]) if (g.owner === pi) this.goods.delete(g.id);
    this.duels = this.duels.filter((d) => d.defOwner !== pi);
    this.recomputeTerritory();
    const alive = this.players.filter((q) => q.alive);
    if (alive.length <= 1 && this.players.length > 1) { this.over = true; this.winner = alive.length ? alive[0].idx : -1; }
  }

  // ---------------- serialisation ----------------
  staticState() {
    return {
      W: this.W, H: this.H, seed: this.seed,
      terrain: Array.from(this.terrain).join(''),
      mineral: Array.from(this.mineral).join(''),
      players: this.players.map((p) => ({ idx: p.idx, name: p.name, color: p.color, ai: p.ai })),
    };
  }

  totals(p) {
    const t = {}; for (const g of GOOD_LIST) t[g] = 0;
    let robots = 0, lv = [0, 0, 0, 0, 0];
    for (const b of this.buildings.values()) {
      if (b.owner !== p) continue;
      if (this.isWarehouse(b)) { for (const g of GOOD_LIST) t[g] += b.stock[g]; robots += b.robots.length; for (const l of b.robots) lv[l]++; }
      else if (this.isMil(b)) { robots += b.soldiers.length; for (const l of b.soldiers) lv[l]++; }
    }
    for (const u of this.units.values()) if (u.owner === p && (u.kind === 'soldier' || u.kind === 'attacker' || u.kind === 'returning')) { robots++; lv[u.level]++; }
    let bots = t.bot;
    for (const u of this.units.values()) if (u.owner === p && (u.kind === 'carrier' || u.kind === 'carrierWalk' || u.kind === 'worker' || u.kind === 'builder')) bots++;
    return { stock: t, robots, levels: lv, population: bots };
  }

  snapshotBase(lastRoadV, lastTerrV) {
    const s = { tick: this.tickN };
    s.b = [];
    for (const b of this.buildings.values()) {
      const def = B[b.type];
      const prog = b.state === 'site' ? Math.round((b.progress / b.buildTime) * 100) : (def.time ? Math.round((b.timer / def.time) * 100) : 0);
      s.b.push([b.id, b.type, b.owner, b.x, b.y, b.state === 'site' ? 0 : 1, prog, this.garrison(b).length, b.worker ? 1 : 0, b.paused ? 1 : 0]);
    }
    s.f = [];
    for (const f of this.flags.values()) {
      const gl = f.goods.map((gid) => { const g = this.goods.get(gid); return g ? GOOD_LIST.indexOf(g.type) : 0; });
      s.f.push([f.id, f.owner, f.t, gl]);
    }
    s.u = [];
    const KC = { carrier: 'c', carrierWalk: 'c', worker: 'w', builder: 'b', soldier: 's', attacker: 'a', returning: 'a' };
    for (const u of this.units.values()) {
      if (u.state === 'inside') continue;
      const [x, y] = this.unitPos(u);
      let carry = -1;
      if (u.carry) { const g = this.goods.get(u.carry); if (g) carry = GOOD_LIST.indexOf(g.type); }
      else if (u.carryOut && u.phase === 'back') carry = GOOD_LIST.indexOf(u.carryOut);
      s.u.push([u.id, KC[u.kind] || 'w', u.owner, Math.round(x * 20), Math.round(y * 20), carry, u.level || 0, u.state === 'fighting' ? 1 : 0]);
    }
    s.d = this.duels.map((d) => { const a = this.units.get(d.att); return [d.x, d.y, d.defOwner, a ? a.owner : 0, d.hit, Math.max(0, d.defHp) / this.maxHp(d.defLv), a ? Math.max(0, a.hp) / this.maxHp(a.level) : 0]; });
    s.pl = this.players.map((p) => [p.alive ? 1 : 0, p.land || 0, p.stats.built, p.stats.kills, p.stats.conquered]);
    if (lastRoadV !== this.roadVersion) {
      s.rv = this.roadVersion;
      s.r = [...this.roads.values()].map((r) => [r.id, r.owner, r.a, r.b, r.path, r.carrier ? 1 : 0]);
    }
    if (lastTerrV !== this.terrVersion) {
      s.tv = this.terrVersion;
      s.own = Array.from(this.owner).map((o) => (o < 0 ? '.' : String(o))).join('');
    }
    if (this.terrDirty.size) s.td = [...this.terrDirty].map((t) => [t, this.terrain[t], this.terrain[t] === T.TREE ? (this.res[t] >= CFG.TREE_GROW ? 2 : this.res[t] >= CFG.TREE_GROW / 2 ? 1 : 0) : this.res[t]]);
    if (this.over) s.over = { winner: this.winner, stats: this.players.map((p) => ({ name: p.name, color: p.color, alive: p.alive, ...p.stats })) };
    return s;
  }

  clearDirty() { this.terrDirty.clear(); }

  privateState(p) {
    const pl = this.players[p];
    const own = {};
    for (const b of this.buildings.values()) {
      if (b.owner !== p) continue;
      const def = B[b.type];
      const o = {};
      if (b.state === 'site') { o.need = b.need; o.del = {}; for (const g in b.need) o.del[g] = b.delivered[g]; o.builder = b.builder ? 1 : b.builderComing ? 2 : 0; }
      else {
        if (def.in) { o.in = {}; for (const g in def.in) o.in[g] = b.stock[g]; }
        if (def.kind === 'mil') { o.sold = b.soldiers.slice(); o.data = b.stock.data; o.coming = b.incomingSoldiers; }
        if (def.kind === 'store') { o.stock = b.stock; o.rob = b.robots.slice().sort((a, c) => c - a); }
        o.dep = b.depleted ? 1 : 0; o.wait = b.waiting ? 1 : 0;
        o.wk = b.worker ? 1 : b.workerComing ? 2 : 0;
      }
      o.conn = b.type === 'hq' || this.isConnected(p, b.flag) ? 1 : 0;
      own[b.id] = o;
    }
    const ev = pl.events.splice(0);
    return { me: p, tot: this.totals(p), own, ev };
  }
}

module.exports = { Game };
