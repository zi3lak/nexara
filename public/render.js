// NEXARA renderer v2 - canvas 2D, painted sprites (Higgsfield), particles, light, animated world
'use strict';
(function () {
  const { T, MINERAL, GOODS, GOOD_LIST, BUILDINGS: B } = window.DEFS;
  const TS = 32;

  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
  function hexRGB(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  // ---------- sprite atlas ----------
  const SPRITES = {};
  const SPRITE_NAMES = Object.keys(B).concat(['u_carrier', 'u_worker', 'u_builder', 'u_robot',
    't_tree1', 't_tree2', 't_rock1', 't_rock2', 't_mount1', 't_mount2', 't_ore', 't_crystal']);
  let spritesLeft = SPRITE_NAMES.length;
  const QUALITY = (() => { try { return localStorage.getItem('nx_gfx') || 'high'; } catch (e) { return 'high'; } })();
  SPRITE_NAMES.forEach((n) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { SPRITES[n] = img; if (--spritesLeft === 0) window.dispatchEvent(new Event('nx-sprites')); };
    img.onerror = () => { if (--spritesLeft === 0) window.dispatchEvent(new Event('nx-sprites')); };
    img.src = '/assets/sprites/' + n + '.webp?v=2';
  });

  // world-pixel draw widths
  const BW = { hq: 92, fortress: 80, bastion: 64, outpost: 48, depot: 56, solar: 56, fusion: 58, robotfab: 62, smelter: 58, datacenter: 58, chipfab: 58, dronefab: 58 };
  const bw = (type) => BW[type] || 54;

  // particle presets per building type (world-space offsets relative to sprite box: ox 0..1, oy 0..1 from top)
  const EMIT = {
    smelter: [{ k: 'smoke', ox: 0.66, oy: 0.08, rate: 7, col: [70, 70, 84] }, { k: 'ember', ox: 0.4, oy: 0.55, rate: 6, col: [255, 140, 50] }],
    refinery: [{ k: 'steam', ox: 0.7, oy: 0.12, rate: 5, col: [190, 230, 255] }],
    fusion: [{ k: 'spark', ox: 0.5, oy: 0.4, rate: 9, col: [255, 230, 120] }],
    robotfab: [{ k: 'spark', ox: 0.5, oy: 0.55, rate: 10, col: [255, 90, 70] }],
    chipfab: [{ k: 'bit', ox: 0.5, oy: 0.25, rate: 5, col: [34, 227, 165] }],
    datacenter: [{ k: 'bit', ox: 0.5, oy: 0.2, rate: 6, col: [255, 95, 162] }],
    dronefab: [{ k: 'spark', ox: 0.5, oy: 0.35, rate: 6, col: [120, 230, 255] }],
    harvester: [{ k: 'spore', ox: 0.5, oy: 0.4, rate: 3, col: [120, 255, 140] }],
    seeder: [{ k: 'spore', ox: 0.5, oy: 0.3, rate: 4, col: [120, 255, 140] }],
    quarry: [{ k: 'dust', ox: 0.5, oy: 0.6, rate: 4, col: [200, 180, 140] }],
    oremine: [{ k: 'dust', ox: 0.5, oy: 0.65, rate: 3, col: [224, 122, 58] }],
    crystalmine: [{ k: 'bit', ox: 0.5, oy: 0.4, rate: 3, col: [199, 125, 255] }],
    pump: [{ k: 'steam', ox: 0.5, oy: 0.2, rate: 2, col: [120, 180, 255] }],
  };
  const GLOW = { fusion: [255, 225, 90, 0.55], smelter: [255, 120, 40, 0.45], hq: [0, 229, 255, 0.4], datacenter: [255, 95, 162, 0.35], chipfab: [34, 227, 165, 0.35], robotfab: [255, 60, 60, 0.35], crystalmine: [199, 125, 255, 0.3], refinery: [79, 209, 255, 0.3] };

  class Renderer {
    constructor(canvas, mini, S) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.mini = mini; this.mctx = mini.getContext('2d');
      this.S = S;
      this.cam = { x: 0, y: 0, z: 1 };
      this.terr = null; this.terrCtx = null; this.own = null; this.ownCtx = null;
      this.miniT = 0;
      this.dpr = 1;
      this.parts = [];
      this.fx = [];          // big one-shot effects (explosions, rings)
      this.shake = 0;
      this.lastNow = 0;
      this.dust = [];
      this.facing = new Map();
      this.prevB = new Map();
      this.hi = QUALITY !== 'low';
      this.slowN = 0;
    }

    init() {
      const S = this.S;
      this.terr = document.createElement('canvas');
      this.terr.width = S.W * TS; this.terr.height = S.H * TS;
      this.terrCtx = this.terr.getContext('2d');
      this.own = document.createElement('canvas');
      this.own.width = S.W * TS; this.own.height = S.H * TS;
      this.ownCtx = this.own.getContext('2d');
      this.buildNoise();
      for (let t = 0; t < S.W * S.H; t++) this.drawTile(t);
      this.drawOwner();
      this.parts = []; this.fx = []; this.prevB = new Map();
      this.dust = [];
      for (let i = 0; i < 70; i++) this.dust.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.6, v: 0.004 + Math.random() * 0.01, p: Math.random() * 6.28 });
    }

    resize() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = this.cv.clientWidth, h = this.cv.clientHeight;
      this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
      this.vignette = null;
    }

    // pre-scaled sprite cache: each sprite is resampled once per zoom level to its exact on-screen pixel size,
    // so the per-frame drawImage is a near 1:1 blit instead of a 288 px -> 40 px high-quality downscale.
    sp(name, w, flip) {
      const img = SPRITES[name]; if (!img) return null;
      const s = this.cam.z * this.dpr;
      if (s !== this._spS) { this._spS = s; this._spC = new Map(); }
      const pw = Math.max(4, Math.round(w * s)), key = name + '|' + pw + (flip ? 'f' : '');
      let cv = this._spC.get(key);
      if (!cv) {
        const ph = Math.max(4, Math.round(pw * img.height / img.width));
        let src = img, sw = img.width, sh = img.height;
        while (sw / 2 >= pw * 1.25) {
          const t = document.createElement('canvas'); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
          const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(src, 0, 0, t.width, t.height);
          src = t; sw = t.width; sh = t.height;
        }
        cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
        const cc = cv.getContext('2d'); cc.imageSmoothingQuality = 'high';
        if (flip) { cc.translate(pw, 0); cc.scale(-1, 1); }
        cc.drawImage(src, 0, 0, pw, ph);
        this._spC.set(key, cv);
      }
      return cv;
    }
    dimg(c, name, x, y, w, h) { const cv = this.sp(name, w); if (cv) c.drawImage(cv, x, y, w, h); }

    // smooth value noise canvas (8 px per tile) used as ground macro-variation
    buildNoise() {
      const S = this.S, R = 8, w = S.W * R, h = S.H * R;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d'), img = c.createImageData(w, h), d = img.data;
      const vn = (x, y, s) => {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const a = hash(xi * 374761 + yi * 668265 + s), b = hash((xi + 1) * 374761 + yi * 668265 + s);
        const c2 = hash(xi * 374761 + (yi + 1) * 668265 + s), d2 = hash((xi + 1) * 374761 + (yi + 1) * 668265 + s);
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        return a + (b - a) * u + (c2 - a) * v + (a - b - c2 + d2) * u * v;
      };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const n = vn(x / 22, y / 22, 1) * 0.55 + vn(x / 9, y / 9, 2) * 0.3 + vn(x / 3, y / 3, 3) * 0.15;
        const m = vn(x / 40, y / 40, 7);
        const i = (y * w + x) * 4;
        // dark slate-teal regolith with violet/rust tints
        d[i] = 16 + n * 22 + m * 14; d[i + 1] = 22 + n * 26 + (1 - m) * 8; d[i + 2] = 34 + n * 30 + m * 10; d[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      this.noise = cv;
    }

    // ---------- terrain layer (ground only; props are drawn live, y-sorted) ----------
    drawTile(t) {
      const S = this.S, c = this.terrCtx;
      const tx = t % S.W, ty = (t / S.W) | 0, x = tx * TS, y = ty * TS;
      const ter = S.terrain[t], h = hash(t * 7 + 3), h2 = hash(t * 13 + 1);
      c.imageSmoothingEnabled = true;
      c.drawImage(this.noise, tx * 8, ty * 8, 8, 8, x, y, TS, TS);
      // pebbles, micro craters
      c.fillStyle = 'rgba(150,190,230,0.07)';
      for (let i = 0; i < 4; i++) c.fillRect(x + hash(t * 31 + i) * TS, y + hash(t * 17 + i) * TS, 1.3, 1.3);
      if (h > 0.86) {
        const cx = x + 6 + h2 * 20, cy = y + 6 + hash(t * 3) * 20, r = 2 + h2 * 4;
        c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(cx, cy, r, r * 0.7, 0, 0, 6.29); c.fill();
        c.strokeStyle = 'rgba(160,190,220,0.12)'; c.lineWidth = 0.8; c.beginPath(); c.ellipse(cx, cy + 0.6, r, r * 0.7, 0, 0.2, 3); c.stroke();
      }
      // faint survey grid
      c.strokeStyle = 'rgba(90,150,210,0.035)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, TS - 1, TS - 1);
      if (ter === T.WATER) {
        const g = c.createLinearGradient(x, y, x + TS, y + TS);
        g.addColorStop(0, '#06364a'); g.addColorStop(1, '#03202e');
        c.fillStyle = g; c.fillRect(x, y, TS, TS);
        // shore foam toward land
        const land = (dx, dy) => { const nx = tx + dx, ny = ty + dy; return nx >= 0 && ny >= 0 && nx < S.W && ny < S.H && S.terrain[ny * S.W + nx] !== T.WATER; };
        c.fillStyle = 'rgba(120,230,255,0.16)';
        if (land(0, -1)) c.fillRect(x, y, TS, 2.5);
        if (land(0, 1)) c.fillRect(x, y + TS - 2.5, TS, 2.5);
        if (land(-1, 0)) c.fillRect(x, y, 2.5, TS);
        if (land(1, 0)) c.fillRect(x + TS - 2.5, y, 2.5, TS);
      } else if (ter === T.MOUNT) {
        c.fillStyle = 'rgba(28,22,46,0.82)'; c.fillRect(x, y, TS, TS);
      } else if (ter === T.TREE) {
        const g = c.createRadialGradient(x + 16, y + 18, 2, x + 16, y + 18, 20);
        g.addColorStop(0, 'rgba(30,120,80,0.35)'); g.addColorStop(1, 'rgba(30,120,80,0)');
        c.fillStyle = g; c.fillRect(x - 4, y - 4, TS + 8, TS + 8);
      } else if (ter === T.ROCK) {
        c.fillStyle = 'rgba(120,100,70,0.18)'; c.beginPath(); c.ellipse(x + 16, y + 20, 15, 9, 0, 0, 6.29); c.fill();
      }
      const pg = this.propGeom(t);
      if (pg) {
        c.save(); c.beginPath(); c.rect(x - 6, y, TS + 12, TS + 6); c.clip();
        c.fillStyle = 'rgba(0,0,0,0.32)'; c.beginPath(); c.ellipse(pg.cx + 3, Math.min(pg.base - 1, y + TS + 1), Math.min(pg.w * 0.38, 19), pg.w * 0.12, 0, 0, 6.29); c.fill();
        c.restore();
      }
    }

    // procedural fallback for props (until sprites load)
    drawPropVector(c, t, x, y) {
      const S = this.S, ter = S.terrain[t], h = hash(t * 7 + 3), h2 = hash(t * 13 + 1);
      if (ter === T.MOUNT) {
        c.fillStyle = '#3b3358';
        c.beginPath(); c.moveTo(x + 2, y + TS - 3); c.lineTo(x + 10 + h * 6, y + 5 + h2 * 5); c.lineTo(x + 22, y + TS - 3); c.fill();
        c.fillStyle = '#1d1830';
        c.beginPath(); c.moveTo(x + 13, y + TS - 2); c.lineTo(x + 22 + h2 * 4, y + 9 + h * 6); c.lineTo(x + TS - 1, y + TS - 2); c.fill();
        const m = S.mineral[t];
        if (m) {
          c.fillStyle = m === MINERAL.ORE ? '#e07a3a' : '#c77dff';
          for (let i = 0; i < 3; i++) {
            const px = x + 5 + hash(t * 3 + i) * (TS - 10), py = y + 6 + hash(t * 5 + i) * (TS - 12);
            c.beginPath(); c.moveTo(px, py - 2.5); c.lineTo(px + 2, py); c.lineTo(px, py + 2.5); c.lineTo(px - 2, py); c.fill();
          }
        }
      } else if (ter === T.ROCK) {
        const cols = ['#c8b48f', '#a99474', '#ddd0b2'];
        for (let i = 0; i < 3; i++) {
          const cx = x + 8 + hash(t + i * 9) * 16, cy = y + 9 + hash(t * 2 + i * 5) * 12, r = 4 + hash(t * 3 + i) * 4;
          c.fillStyle = cols[i]; c.beginPath();
          for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + h; const rr = r * (0.75 + hash(t * 11 + k + i) * 0.4); c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8); }
          c.closePath(); c.fill();
        }
      } else if (ter === T.TREE) {
        const st = S.tree[t];
        const r = st === 2 ? 10 : st === 1 ? 7 : 3.5;
        const cx = x + 16 + (h - 0.5) * 6, cy = y + 15 + (h2 - 0.5) * 6;
        c.fillStyle = '#0d3b2a'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#16624a'; c.beginPath(); c.arc(cx - r * 0.25, cy - r * 0.25, r * 0.7, 0, Math.PI * 2); c.fill();
      }
    }

    // geometry of a terrain prop (shared by the static shadow pass and the live sprite pass)
    propGeom(t) {
      const S = this.S, ter = S.terrain[t];
      if (ter !== T.TREE && ter !== T.ROCK && ter !== T.MOUNT) return null;
      const x = (t % S.W) * TS, y = ((t / S.W) | 0) * TS;
      const h = hash(t * 7 + 3), h2 = hash(t * 13 + 1);
      let name, w, base = y + TS - 2;
      if (ter === T.TREE) {
        const st = S.tree[t]; name = h2 < 0.6 ? 't_tree1' : 't_tree2';
        w = (st === 2 ? 38 : st === 1 ? 27 : 15) * (0.9 + h * 0.25);
      } else if (ter === T.ROCK) { name = h2 < 0.5 ? 't_rock1' : 't_rock2'; w = 34 + h * 8; base = y + TS - 3; }
      else {
        const m = S.mineral[t];
        name = m === MINERAL.ORE && h2 < 0.55 ? 't_ore' : m === MINERAL.CRYSTAL && h2 < 0.55 ? 't_crystal' : (h < 0.5 ? 't_mount1' : 't_mount2');
        w = 50 + h2 * 12; base = y + TS + 4;
      }
      return { ter, name, w: Math.round(w), base, cx: x + TS / 2 + (h - 0.5) * 6, x, y, flip: h > 0.5 };
    }

    drawProp(c, t, now) {
      const g = this.propGeom(t); if (!g) return;
      const img = SPRITES[g.name];
      if (!img) { this.drawPropVector(c, t, g.x, g.y); return; }
      const w = g.w, hh = w * img.height / img.width, cv = this.sp(g.name, w, g.flip);
      if (g.ter === T.TREE && this.hi) {
        const sway = Math.sin(now / 900 + t) * 0.035;
        c.save(); c.transform(1, 0, sway, 1, -sway * g.base, 0); c.drawImage(cv, g.cx - w / 2, g.base - hh, w, hh); c.restore();
        if (this.S.tree[t] === 2 && hash(t * 5 + Math.floor(now / 1500)) > 0.985) this.spawn('spore', g.cx, g.base - hh * 0.6, [140, 255, 160]);
      } else c.drawImage(cv, g.cx - w / 2, g.base - hh, w, hh);
    }

    drawOwner() {
      const S = this.S, c = this.ownCtx;
      c.clearRect(0, 0, this.own.width, this.own.height);
      if (!S.owner) return;
      for (let pass = 0; pass < 2; pass++) {
        for (let t = 0; t < S.W * S.H; t++) {
          const o = S.owner[t]; if (o < 0) continue;
          const col = S.players[o] ? S.players[o].color : '#fff';
          const x = (t % S.W) * TS, y = ((t / S.W) | 0) * TS;
          const tx = t % S.W, ty = (t / S.W) | 0;
          const nb = (dx, dy) => { const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) return -2; return S.owner[ny * S.W + nx]; };
          if (pass === 0) { c.fillStyle = hexA(col, 0.075); c.fillRect(x, y, TS, TS); continue; }
          const e = [nb(0, -1) !== o, nb(0, 1) !== o, nb(-1, 0) !== o, nb(1, 0) !== o];
          if (!e[0] && !e[1] && !e[2] && !e[3]) continue;
          // inner glow strip + bright line
          c.fillStyle = hexA(col, 0.16);
          if (e[0]) c.fillRect(x, y, TS, 6); if (e[1]) c.fillRect(x, y + TS - 6, TS, 6);
          if (e[2]) c.fillRect(x, y, 6, TS); if (e[3]) c.fillRect(x + TS - 6, y, 6, TS);
          c.strokeStyle = hexA(col, 0.9); c.lineWidth = 1.6; c.setLineDash([6, 4]);
          c.beginPath();
          if (e[0]) { c.moveTo(x, y + 1); c.lineTo(x + TS, y + 1); }
          if (e[1]) { c.moveTo(x, y + TS - 1); c.lineTo(x + TS, y + TS - 1); }
          if (e[2]) { c.moveTo(x + 1, y); c.lineTo(x + 1, y + TS); }
          if (e[3]) { c.moveTo(x + TS - 1, y); c.lineTo(x + TS - 1, y + TS); }
          c.stroke(); c.setLineDash([]);
        }
      }
    }

    // ---------- coordinate helpers ----------
    screenToTile(sx, sy) {
      const z = this.cam.z;
      const wx = this.cam.x + sx / z, wy = this.cam.y + sy / z;
      return [Math.floor(wx / TS), Math.floor(wy / TS), wx / TS, wy / TS];
    }
    centerOn(tx, ty) {
      const z = this.cam.z;
      this.cam.x = tx * TS + TS / 2 - this.cv.clientWidth / (2 * z);
      this.cam.y = ty * TS + TS / 2 - this.cv.clientHeight / (2 * z);
      this.clampCam();
    }
    clampCam() {
      const S = this.S, z = this.cam.z;
      const vw = this.cv.clientWidth / z, vh = this.cv.clientHeight / z;
      this.cam.x = Math.max(-vw * 0.4, Math.min(S.W * TS - vw * 0.6, this.cam.x));
      this.cam.y = Math.max(-vh * 0.4, Math.min(S.H * TS - vh * 0.6, this.cam.y));
    }

    // ---------- particles ----------
    spawn(k, x, y, col, n) {
      if (this.parts.length > (this.hi ? 900 : 250)) return;
      for (let i = 0; i < (n || 1); i++) {
        const p = { k, x, y, col, t: 0, vx: 0, vy: 0, life: 1, s: 1 };
        const r = Math.random;
        switch (k) {
          case 'smoke': p.vx = (r() - 0.3) * 6; p.vy = -10 - r() * 8; p.life = 2.6 + r(); p.s = 3 + r() * 2; break;
          case 'steam': p.vx = (r() - 0.5) * 5; p.vy = -12 - r() * 6; p.life = 1.6 + r() * 0.6; p.s = 2 + r() * 1.5; break;
          case 'ember': p.vx = (r() - 0.5) * 18; p.vy = -14 - r() * 14; p.life = 0.9 + r() * 0.6; p.s = 0.9 + r() * 0.8; break;
          case 'spark': { const a = r() * 6.28, v = 14 + r() * 30; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 10; p.life = 0.35 + r() * 0.4; p.s = 0.8 + r() * 0.8; break; }
          case 'bit': p.vx = (r() - 0.5) * 6; p.vy = -8 - r() * 10; p.life = 1.1 + r() * 0.7; p.s = 1 + r() * 1.2; break;
          case 'spore': p.vx = (r() - 0.5) * 8; p.vy = -4 - r() * 6; p.life = 2 + r() * 1.5; p.s = 0.8 + r() * 0.9; break;
          case 'dust': p.vx = (r() - 0.5) * 14; p.vy = -3 - r() * 5; p.life = 1.2 + r() * 0.8; p.s = 1.5 + r() * 2; break;
          case 'debris': { const a = r() * 6.28, v = 30 + r() * 70; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 40; p.life = 0.8 + r() * 0.7; p.s = 1.2 + r() * 1.8; p.g = 120; break; }
          case 'trail': p.life = 0.45; p.s = 1.6; break;
        }
        p.x += (Math.random() - 0.5) * (k === 'debris' ? 6 : 4);
        this.parts.push(p);
      }
    }
    boom(x, y, col, big) {
      this.fx.push({ k: 'boom', x, y, t: 0, life: big ? 1.4 : 1.0, s: big ? 1.6 : 1, col });
      this.spawn('debris', x, y, [255, 170, 80], big ? 40 : 24);
      this.spawn('smoke', x, y, [60, 60, 70], 10);
      this.shake = Math.max(this.shake, big ? 9 : 5);
    }
    sfx(k, x, y) { if (this.onFx) this.onFx(k, x, y); }
    ring(x, y, col, life, r) { this.fx.push({ k: 'ring', x, y, t: 0, life: life || 1.1, col, r: r || 60 }); }

    // compare consecutive snapshots to trigger one-shot effects
    diffBuildings() {
      const S = this.S, prev = this.prevB, next = new Map();
      for (const b of S.buildings.values()) {
        next.set(b.id, { owner: b.owner, active: b.active, type: b.type, x: b.x, y: b.y });
        const p = prev.get(b.id);
        if (!prev.size) continue;
        const cx = b.x * TS + TS / 2, cy = b.y * TS + TS / 2 - 8;
        const col = S.players[b.owner] ? S.players[b.owner].color : '#ffffff';
        if (!p) { this.ring(cx, cy + 10, col, 0.8, 34); this.sfx('newsite', cx, cy); }
        else if (p.owner !== b.owner) { this.sfx('capture', cx, cy); this.ring(cx, cy, col, 1.4, 110); this.ring(cx, cy, '#ffffff', 0.7, 50); this.spawn('spark', cx, cy, hexRGB(col), 30); }
        else if (!p.active && b.active) { this.ring(cx, cy, '#7dffd8', 1.0, 56); this.spawn('spark', cx, cy - 6, [140, 255, 220], 22); }
      }
      if (prev.size) for (const [id, p] of prev) if (!next.has(id)) this.sfx(p.type === 'hq' || p.type === 'fortress' ? 'bigboom' : 'boom', p.x * TS + TS / 2, p.y * TS + TS / 2), this.boom(p.x * TS + TS / 2, p.y * TS + TS / 2 - 6, null, p.type === 'hq' || p.type === 'fortress');
      this.prevB = next;
    }

    stepParts(dt) {
      const ps = this.parts; let j = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]; p.t += dt; if (p.t >= p.life) continue;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.g) p.vy += p.g * dt;
        if (p.k === 'smoke' || p.k === 'steam') { p.vx += 3 * dt; p.s += dt * 3.2; }
        ps[j++] = p;
      }
      ps.length = j;
      let k = 0; for (const f of this.fx) { f.t += dt; if (f.t < f.life) this.fx[k++] = f; } this.fx.length = k;
      this.shake = Math.max(0, this.shake - dt * 22);
    }

    drawParts(c) {
      for (const p of this.parts) {
        const a = 1 - p.t / p.life, [r, g, b] = p.col;
        switch (p.k) {
          case 'smoke': case 'steam': case 'dust':
            c.fillStyle = `rgba(${r},${g},${b},${(p.k === 'smoke' ? 0.32 : 0.22) * a})`; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 6.29); c.fill(); break;
          case 'bit': c.fillStyle = `rgba(${r},${g},${b},${0.9 * a})`; c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); break;
          default: break;
        }
      }
      c.globalCompositeOperation = 'lighter';
      for (const p of this.parts) {
        const a = 1 - p.t / p.life, [r, g, b] = p.col;
        if (p.k === 'spark' || p.k === 'ember' || p.k === 'spore' || p.k === 'debris' || p.k === 'trail') {
          c.fillStyle = `rgba(${r},${g},${b},${a})`; c.beginPath(); c.arc(p.x, p.y, p.s * (p.k === 'trail' ? a : 1), 0, 6.29); c.fill();
          if (this.hi && p.k !== 'trail') { c.fillStyle = `rgba(${r},${g},${b},${0.18 * a})`; c.beginPath(); c.arc(p.x, p.y, p.s * 3.2, 0, 6.29); c.fill(); }
        } else if (p.k === 'bit' && this.hi) { c.fillStyle = `rgba(${r},${g},${b},${0.25 * a})`; c.fillRect(p.x - p.s * 1.5, p.y - p.s * 1.5, p.s * 3, p.s * 3); }
      }
      for (const f of this.fx) {
        const q = f.t / f.life;
        if (f.k === 'boom') {
          const R = (14 + q * 46) * f.s;
          const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
          g.addColorStop(0, `rgba(255,250,220,${0.95 * (1 - q)})`); g.addColorStop(0.35, `rgba(255,160,60,${0.8 * (1 - q)})`); g.addColorStop(1, 'rgba(255,60,20,0)');
          c.fillStyle = g; c.beginPath(); c.arc(f.x, f.y, R, 0, 6.29); c.fill();
          c.strokeStyle = `rgba(255,200,140,${0.7 * (1 - q)})`; c.lineWidth = 2.5 * (1 - q) + 0.5; c.beginPath(); c.ellipse(f.x, f.y + 6, R * 1.6, R * 0.7, 0, 0, 6.29); c.stroke();
        } else if (f.k === 'ring') {
          const R = 8 + q * f.r; const [r, g, b] = hexRGB(f.col);
          c.strokeStyle = `rgba(${r},${g},${b},${0.9 * (1 - q)})`; c.lineWidth = 3 * (1 - q) + 0.6;
          c.beginPath(); c.ellipse(f.x, f.y, R, R * 0.6, 0, 0, 6.29); c.stroke();
        }
      }
      c.globalCompositeOperation = 'source-over';
    }

    // ---------- frame ----------
    render(now, ui) {
      const tStart = performance.now();
      const S = this.S, c = this.ctx, z = this.cam.z, dpr = this.dpr;
      const dt = Math.min(0.1, Math.max(0, (now - (this.lastNow || now)) / 1000)); this.lastNow = now;
      const w = this.cv.clientWidth, h = this.cv.clientHeight;
      if (S.buildings !== this._lastBMap || S.snapT !== this._lastSnapT) { this._lastSnapT = S.snapT; this._lastBMap = S.buildings; this.diffBuildings(); }
      this.stepParts(dt);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#04060b'; c.fillRect(0, 0, this.cv.width, this.cv.height);
      const sk = this.shake ? [(Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake] : [0, 0];
      c.setTransform(dpr * z, 0, 0, dpr * z, (-this.cam.x * z + sk[0]) * dpr, (-this.cam.y * z + sk[1]) * dpr);
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low';
      c.drawImage(this.terr, 0, 0);
      const x0 = Math.max(0, Math.floor(this.cam.x / TS) - 2), y0 = Math.max(0, Math.floor(this.cam.y / TS) - 1);
      const x1 = Math.min(S.W, Math.ceil((this.cam.x + w / z) / TS) + 2), y1 = Math.min(S.H, Math.ceil((this.cam.y + h / z) / TS) + 3);
      const vis = (tx, ty) => tx >= x0 && tx < x1 && ty >= y0 && ty < y1;

      // animated water
      c.globalCompositeOperation = 'lighter';
      for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
        const t = ty * S.W + tx; if (S.terrain[t] !== T.WATER) continue;
        const px = tx * TS, py = ty * TS, ph = now / 1400 + hash(t) * 6.28;
        const a = 0.05 + 0.05 * Math.sin(ph);
        c.strokeStyle = `rgba(90,220,255,${a + 0.04})`; c.lineWidth = 1;
        c.beginPath();
        for (let k = 0; k < 2; k++) {
          const yy = py + 8 + k * 14 + Math.sin(ph + k) * 3;
          c.moveTo(px + 3, yy); c.quadraticCurveTo(px + 16, yy - 3 + Math.sin(now / 700 + tx) * 2, px + 29, yy);
        }
        c.stroke();
        if (hash(t * 3 + Math.floor(now / 700)) > 0.93) { c.fillStyle = 'rgba(200,250,255,0.35)'; c.fillRect(px + hash(t + 1) * 28, py + hash(t + 2) * 28, 1.5, 1.5); }
      }
      c.globalCompositeOperation = 'source-over';
      c.drawImage(this.own, 0, 0);

      // placement overlay
      if (ui.validTiles) {
        const pa = 0.12 + 0.06 * Math.sin(now / 250);
        for (const t of ui.validTiles) {
          const tx = t % S.W, ty = (t / S.W) | 0; if (!vis(tx, ty)) continue;
          c.fillStyle = `rgba(80,255,170,${pa})`; c.fillRect(tx * TS + 3, ty * TS + 3, TS - 6, TS - 6);
          c.strokeStyle = 'rgba(80,255,170,0.55)'; c.lineWidth = 1; c.strokeRect(tx * TS + 3.5, ty * TS + 3.5, TS - 7, TS - 7);
        }
      }

      // roads
      for (const r of S.roads.values()) this.drawRoad(c, r, now);
      if (ui.roadPreview && ui.roadPreview.length > 1) {
        c.strokeStyle = ui.roadOk ? 'rgba(120,255,200,0.9)' : 'rgba(255,90,90,0.9)'; c.lineWidth = 5; c.setLineDash([6, 4]); c.lineDashOffset = -now / 30;
        c.beginPath();
        ui.roadPreview.forEach((t, i) => { const px = (t % S.W) * TS + TS / 2, py = ((t / S.W) | 0) * TS + TS / 2; i ? c.lineTo(px, py) : c.moveTo(px, py); });
        c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
      }

      // flags
      for (const f of S.flags.values()) {
        const tx = f.t % S.W, ty = (f.t / S.W) | 0; if (!vis(tx, ty)) continue;
        this.drawFlag(c, f, tx, ty, now);
      }

      // y-sorted world: props, buildings, units per row
      const rows = new Map();
      const put = (row, item) => { let a = rows.get(row); if (!a) rows.set(row, (a = [])); a.push(item); };
      for (const b of S.buildings.values()) if (vis(b.x, b.y)) put(b.y, b);
      const f = Math.max(0, Math.min(1.2, (now - S.snapT) / S.snapInt));
      const units = [];
      for (const u of S.units.values()) {
        const ux = u.px + (u.x - u.px) * Math.min(1, f), uy = u.py + (u.y - u.py) * Math.min(1, f);
        if (ux < x0 - 1 || ux > x1 || uy < y0 - 1 || uy > y1) continue;
        const dx = u.x - u.px; if (Math.abs(dx) > 0.01) this.facing.set(u.id, dx < 0 ? -1 : 1);
        units.push([u, ux, uy]);
      }
      units.sort((a, b) => a[2] - b[2]);
      let ui2 = 0;
      for (let ty = y0; ty < y1; ty++) {
        for (let tx = x0; tx < x1; tx++) this.drawProp(c, ty * S.W + tx, now);
        const bl = rows.get(ty);
        if (bl) for (const b of bl) this.drawBuilding(c, b, now, ui.sel && ui.sel.kind === 'b' && ui.sel.id === b.id, dt);
        while (ui2 < units.length && units[ui2][2] < ty + 0.5) { const [u, ux, uy] = units[ui2++]; this.drawUnit(c, u, ux, uy, now, dt); }
      }
      while (ui2 < units.length) { const [u, ux, uy] = units[ui2++]; this.drawUnit(c, u, ux, uy, now, dt); }
      for (const d of S.duels) this.drawDuel(c, d, now);
      this.drawParts(c);

      // hover / selection
      if (ui.hover) {
        const [hx, hy] = ui.hover;
        c.strokeStyle = ui.mode === 'demolish' ? 'rgba(255,80,80,0.95)' : 'rgba(255,255,255,0.75)'; c.lineWidth = 1.5;
        const g = 2 + Math.sin(now / 160) * 1.2;
        c.beginPath();
        for (const [ax, ay, sx, sy] of [[hx * TS + g, hy * TS + g, 1, 1], [hx * TS + TS - g, hy * TS + g, -1, 1], [hx * TS + g, hy * TS + TS - g, 1, -1], [hx * TS + TS - g, hy * TS + TS - g, -1, -1]]) {
          c.moveTo(ax, ay + sy * 8); c.lineTo(ax, ay); c.lineTo(ax + sx * 8, ay);
        }
        c.stroke();
        if (ui.ghost) {
          c.globalAlpha = 0.62;
          this.drawBuilding(c, { type: ui.ghost, owner: S.me, x: hx, y: hy, active: 1, prog: 0, gar: 0, worker: 1, ghost: true }, now, false, 0);
          c.globalAlpha = 1;
          if (ui.ghostRadius) {
            c.strokeStyle = hexA(S.players[S.me].color, 0.6); c.setLineDash([4, 6]); c.lineDashOffset = -now / 40; c.lineWidth = 1.5;
            c.beginPath(); c.arc(hx * TS + TS / 2, hy * TS + TS / 2, ui.ghostRadius * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
          }
        }
      }
      if (ui.sel && ui.sel.kind === 'f') {
        const fl = S.flags.get(ui.sel.id);
        if (fl) { const tx = fl.t % S.W, ty = (fl.t / S.W) | 0; c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([5, 4]); c.lineDashOffset = -now / 50; c.beginPath(); c.arc(tx * TS + TS / 2, ty * TS + TS / 2, 13, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0; }
      }
      if (ui.sel && ui.sel.kind === 'b') {
        const b = S.buildings.get(ui.sel.id);
        if (b && B[b.type].radius && b.owner === S.me) {
          c.strokeStyle = hexA(S.players[b.owner].color, 0.5); c.setLineDash([4, 6]); c.lineDashOffset = -now / 60; c.lineWidth = 1.5;
          c.beginPath(); c.arc(b.x * TS + TS / 2, b.y * TS + TS / 2, B[b.type].radius * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        }
        if (b && b.owner !== S.me && B[b.type].mil) {
          c.strokeStyle = 'rgba(255,60,60,0.35)'; c.setLineDash([3, 5]); c.lineWidth = 1.5;
          c.beginPath(); c.arc(b.x * TS + TS / 2, b.y * TS + TS / 2, window.DEFS.CFG.ATTACK_RANGE * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        }
        c.lineDashOffset = 0;
      }
      if (ui.roadStart != null) {
        const tx = ui.roadStart % S.W, ty = (ui.roadStart / S.W) | 0;
        c.strokeStyle = 'rgba(120,255,200,0.95)'; c.lineWidth = 2; c.beginPath(); c.arc(tx * TS + TS / 2, ty * TS + TS / 2, 12 + Math.sin(now / 150) * 2, 0, Math.PI * 2); c.stroke();
      }
      for (const p of ui.pings) {
        const age = (now - p.t) / 1000; if (age > 2.5) continue;
        c.strokeStyle = hexA(p.color || '#ff4d4d', 1 - age / 2.5); c.lineWidth = 3;
        c.beginPath(); c.arc(p.x * TS + TS / 2, p.y * TS + TS / 2, 10 + age * 40, 0, Math.PI * 2); c.stroke();
      }

      // screen-space atmosphere: drifting spores + vignette + colour grade
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.hi) {
        c.globalCompositeOperation = 'lighter';
        for (const d of this.dust) {
          d.y -= d.v * dt; d.x += Math.sin(now / 3000 + d.p) * 0.0004; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
          const a = 0.18 + 0.14 * Math.sin(now / 900 + d.p);
          c.fillStyle = `rgba(150,230,255,${a})`; c.beginPath(); c.arc(d.x * w, d.y * h, d.s, 0, 6.29); c.fill();
        }
        c.globalCompositeOperation = 'source-over';
      }
      if (!this.vignette || this.vignette.w !== w || this.vignette.h !== h) {
        const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,4,12,0.55)');
        this.vignette = { g, w, h };
      }
      c.fillStyle = this.vignette.g; c.fillRect(0, 0, w, h);

      if (now - this.miniT > 500) { this.miniT = now; this.drawMini(); }
      this.drawMiniCam();
      // adaptive quality: sustained slow frames switch off sway, glow halos and ambient particles
      const ft = performance.now() - tStart;
      this.ftAvg = this.ftAvg === undefined ? ft : this.ftAvg * 0.97 + ft * 0.03;
      if (this.hi && QUALITY !== 'high!' && this.ftAvg > 20 && ++this.slowN > 150) { this.hi = false; this.slowN = 0; }
      else if (this.ftAvg <= 20) this.slowN = 0;
    }

    drawRoad(c, r, now) {
      const S = this.S;
      c.lineCap = 'round'; c.lineJoin = 'round';
      const path = () => { c.beginPath(); r.path.forEach((t, i) => { const px = (t % S.W) * TS + TS / 2, py = ((t / S.W) | 0) * TS + TS / 2; i ? c.lineTo(px, py) : c.moveTo(px, py); }); };
      c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 11; path(); c.stroke();
      c.strokeStyle = '#1d2738'; c.lineWidth = 8; path(); c.stroke();
      c.strokeStyle = '#3a4a64'; c.lineWidth = 8; c.setLineDash([2, 6]); path(); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#111827'; c.lineWidth = 3.5; path(); c.stroke();
      const col = S.players[r.owner] ? S.players[r.owner].color : '#888';
      if (r.hasCarrier) {
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = hexA(col, 0.22); c.lineWidth = 4; path(); c.stroke();
        c.strokeStyle = hexA(col, 0.9); c.lineWidth = 1.4; c.setLineDash([4, 10]); c.lineDashOffset = -now / 35; path(); c.stroke();
        c.setLineDash([]); c.lineDashOffset = 0; c.globalCompositeOperation = 'source-over';
      } else { c.strokeStyle = hexA(col, 0.3); c.lineWidth = 1.2; c.setLineDash([3, 4]); path(); c.stroke(); c.setLineDash([]); }
    }

    drawFlag(c, f, tx, ty, now) {
      const S = this.S;
      const col = S.players[f.owner] ? S.players[f.owner].color : '#fff';
      const cx = tx * TS + TS / 2, cy = ty * TS + TS / 2;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(cx, cy + 6, 7, 3, 0, 0, Math.PI * 2); c.fill();
      // beacon pylon
      c.fillStyle = '#2a364a'; c.beginPath(); c.ellipse(cx, cy + 5, 5, 2.2, 0, 0, 6.29); c.fill();
      const pg = c.createLinearGradient(cx - 1.5, 0, cx + 1.5, 0); pg.addColorStop(0, '#6f7f99'); pg.addColorStop(1, '#c6d2e4');
      c.fillStyle = pg; c.fillRect(cx - 1.2, cy - 12, 2.4, 17);
      const pulse = 0.55 + 0.45 * Math.sin(now / 300 + f.id);
      const wave = Math.sin(now / 220 + f.id) * 1.5;
      c.fillStyle = col; c.beginPath(); c.moveTo(cx + 1.2, cy - 12); c.quadraticCurveTo(cx + 6, cy - 11 + wave, cx + 10, cy - 8.5); c.quadraticCurveTo(cx + 6, cy - 6 + wave, cx + 1.2, cy - 5.5); c.fill();
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(cx, cy - 13, 0, cx, cy - 13, 7); g.addColorStop(0, hexA(col, 0.8 * pulse)); g.addColorStop(1, hexA(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy - 13, 7, 0, 6.29); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy - 13, 1.4, 0, 6.29); c.fill();
      f.goods.forEach((gi, i) => {
        const ang = (i / 8) * Math.PI * 2 + 0.4;
        const gx = cx + Math.cos(ang) * 11, gy = cy + 3 + Math.sin(ang) * 6;
        this.cargo(c, gx, gy, GOODS[GOOD_LIST[gi]].color, 5);
      });
    }

    cargo(c, x, y, color, s) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x - s / 2 + 0.6, y - s / 2 + 1, s, s);
      c.fillStyle = color; c.fillRect(x - s / 2, y - s / 2, s, s);
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x - s / 2, y - s / 2, s, s * 0.28);
      c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 0.7; c.strokeRect(x - s / 2, y - s / 2, s, s);
    }

    drawBuilding(c, b, now, selected, dt) {
      const S = this.S;
      const def = B[b.type];
      const col = S.players[b.owner] ? S.players[b.owner].color : '#aaa';
      const img = SPRITES[b.type];
      if (!img) return this.drawBuildingVector(c, b, now, selected);
      const W = bw(b.type), H = W * img.height / img.width;
      const cx = b.x * TS + TS / 2, base = b.y * TS + TS - 1;
      const x = cx - W / 2, y = base - H;
      const pulse = 0.55 + 0.45 * Math.sin(now / 420 + (b.id || 0));
      // contact shadow + team light pad
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(cx + 4, base - 3, W * 0.48, W * 0.17, 0, 0, 6.29); c.fill();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = hexA(col, selected ? 0.95 : 0.35 + 0.25 * pulse); c.lineWidth = selected ? 2.2 : 1.4;
      c.beginPath(); c.ellipse(cx, base - 4, W * 0.46, W * 0.15, 0, 0, 6.29); c.stroke();
      c.globalCompositeOperation = 'source-over';
      if (!b.active && !b.ghost) {
        const p = Math.max(0.04, (b.prog || 0) / 100);
        // hologram ghost of the full building
        c.save(); c.globalAlpha *= 0.16; this.dimg(c, b.type, x, y, W, H); c.restore();
        // built part
        const cut = y + H * (1 - p);
        c.save(); c.beginPath(); c.rect(x - 4, cut, W + 8, H * p + 4); c.clip(); this.dimg(c, b.type, x, y, W, H); c.restore();
        // scan line
        c.globalCompositeOperation = 'lighter';
        const sg = c.createLinearGradient(0, cut - 6, 0, cut + 3); sg.addColorStop(0, 'rgba(90,255,220,0)'); sg.addColorStop(0.7, 'rgba(90,255,220,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0.9)');
        c.fillStyle = sg; c.fillRect(x + W * 0.08, cut - 6, W * 0.84, 7);
        c.strokeStyle = hexA(col, 0.7); c.setLineDash([3, 3]); c.lineDashOffset = -now / 50; c.lineWidth = 1;
        c.strokeRect(x + W * 0.1, y + H * 0.15, W * 0.8, H * 0.83); c.setLineDash([]); c.lineDashOffset = 0;
        c.globalCompositeOperation = 'source-over';
        if (this.hi && dt && Math.random() < dt * 8) this.spawn('spark', x + W * (0.2 + Math.random() * 0.6), cut, [120, 255, 220], 2);
        if (b.owner === S.me && S.priv && S.priv.own[b.id] && S.priv.own[b.id].conn === 0) this.noConn(c, x + W - 6, y + H * 0.2, now);
        c.fillStyle = 'rgba(6,10,18,0.85)'; this.rr(c, cx - 15, base + 1, 30, 4, 2); c.fill();
        c.fillStyle = '#ffd34d'; this.rr(c, cx - 15, base + 1, 30 * p, 4, 2); c.fill();
        return;
      }
      // idle "breathing" when producing
      const working = def.kind === 'eco' && b.prog > 0 && !b.paused;
      const sq = working ? 1 + Math.sin(now / 180 + b.id) * 0.008 : 1;
      this.dimg(c, b.type, cx - W * sq / 2, base - H * sq, W * sq, H * sq);
      // emissive glow
      const gl = GLOW[b.type] || (def.mil ? [...hexRGB(col), 0.28] : null);
      if (gl && !b.ghost) {
        c.globalCompositeOperation = 'lighter';
        const a = gl[3] * (working || def.mil || b.type === 'hq' ? 0.6 + 0.4 * pulse : 0.35);
        const gx = cx, gy = y + H * 0.45, R = W * 0.5;
        const g = c.createRadialGradient(gx, gy, 0, gx, gy, R); g.addColorStop(0, `rgba(${gl[0]},${gl[1]},${gl[2]},${a})`); g.addColorStop(1, `rgba(${gl[0]},${gl[1]},${gl[2]},0)`);
        c.fillStyle = g; c.beginPath(); c.arc(gx, gy, R, 0, 6.29); c.fill();
        c.globalCompositeOperation = 'source-over';
      }
      if (b.ghost) return;
      // emitters
      if (dt && (working || b.type === 'hq')) {
        for (const e of EMIT[b.type] || []) if (Math.random() < e.rate * dt * (this.hi ? 1 : 0.35)) this.spawn(e.k, x + W * e.ox, y + H * e.oy, e.col);
      }
      // HQ beacon + military radar
      if (b.type === 'hq') {
        const q = (now / 2600 + b.id * 0.13) % 1;
        c.strokeStyle = hexA(col, 0.5 * (1 - q)); c.lineWidth = 1.5; c.beginPath(); c.ellipse(cx, base - 4, 20 + q * 70, (20 + q * 70) * 0.35, 0, 0, 6.29); c.stroke();
      }
      if (def.mil) {
        const a = now / 900 + b.id;
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = hexA(col, 0.14);
        c.beginPath(); c.moveTo(cx, base - 4); c.ellipse(cx, base - 4, W * 0.62, W * 0.22, 0, a, a + 0.6); c.closePath(); c.fill();
        c.globalCompositeOperation = 'source-over';
        // garrison pips
        const n = Math.min(b.gar || 0, 12);
        for (let i = 0; i < n; i++) { c.fillStyle = col; c.fillRect(cx - n * 2 + i * 4, y + H * 0.06, 3, 3); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(cx - n * 2 + i * 4, y + H * 0.06 + 3, 3, 0.8); }
      }
      // team banner light on the roof
      c.fillStyle = col; c.beginPath(); c.arc(x + W * 0.18, y + H * 0.22, 1.8, 0, 6.29); c.fill();
      if (selected) {
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.setLineDash([6, 5]); c.lineDashOffset = -now / 40;
        c.beginPath(); c.ellipse(cx, base - 4, W * 0.55, W * 0.19, 0, 0, 6.29); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
      }
      if (def.kind !== 'mil' && def.kind !== 'store' && !b.worker && b.owner === S.me) {
        c.fillStyle = '#ffb020'; c.beginPath(); c.arc(x + W - 8, y + H * 0.2, 6, 0, 6.29); c.fill();
        c.fillStyle = '#1a1000'; c.font = 'bold 10px system-ui'; c.textAlign = 'center'; c.fillText('!', x + W - 8, y + H * 0.2 + 3.5);
      }
      if (b.owner === S.me && S.priv && S.priv.own[b.id] && S.priv.own[b.id].conn === 0) this.noConn(c, x + W - 8, y + H * 0.2 + (def.kind === 'eco' && !b.worker ? 14 : 0), now);
      if (b.paused) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(cx, y + H * 0.5, 9, 0, 6.29); c.fill(); c.fillStyle = '#ff6060'; c.fillRect(cx - 4, y + H * 0.5 - 5, 3, 10); c.fillRect(cx + 1, y + H * 0.5 - 5, 3, 10); }
      if (def.time && b.owner === S.me && b.prog > 0) {
        c.fillStyle = 'rgba(0,0,0,0.65)'; this.rr(c, cx - 14, base + 1, 28, 3.5, 1.7); c.fill();
        c.fillStyle = '#4dffb5'; this.rr(c, cx - 14, base + 1, 28 * b.prog / 100, 3.5, 1.7); c.fill();
      }
    }

    // original vector building (fallback when sprites are missing)
    drawBuildingVector(c, b, now, selected) {
      const S = this.S;
      const def = B[b.type];
      const col = S.players[b.owner] ? S.players[b.owner].color : '#aaa';
      const big = b.type === 'hq' || b.type === 'fortress';
      const s = big ? TS * 1.25 : TS * 0.92;
      const cx = b.x * TS + TS / 2, cy = b.y * TS + TS / 2 - (big ? 4 : 1);
      const x = cx - s / 2, y = cy - s / 2;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(cx + 3, cy + s * 0.42, s * 0.55, s * 0.18, 0, 0, Math.PI * 2); c.fill();
      if (!b.active) {
        const p = (b.prog || 0) / 100;
        c.save(); c.beginPath(); c.rect(x, y + s * (1 - p), s, s * p); c.clip();
        this.glyph(c, b, cx, cy, s, col, now, true); c.restore();
        c.fillStyle = '#ffd34d'; c.fillRect(x, y + s + 1, s * p, 4);
        return;
      }
      const g = c.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, '#2b3a52'); g.addColorStop(1, '#141c2a');
      c.fillStyle = g; this.rr(c, x + 1, y + 1, s - 2, s - 2, 5); c.fill();
      c.strokeStyle = selected ? '#ffffff' : hexA(col, 0.95); c.lineWidth = selected ? 2.5 : 1.5;
      this.rr(c, x + 1, y + 1, s - 2, s - 2, 5); c.stroke();
      this.glyph(c, b, cx, cy, s, col, now, true);
    }

    noConn(c, x, y, now) {
      const a = 0.6 + 0.4 * Math.sin(now / 200);
      c.fillStyle = `rgba(255,70,70,${a})`; c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 2.5, y - 2.5); c.lineTo(x + 2.5, y + 2.5); c.stroke();
    }

    rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

    // build-menu icon / fallback glyph. With sprites loaded it paints the real building.
    glyph(c, b, cx, cy, s, col, now, vectorOnly) {
      const img = !vectorOnly && SPRITES[b.type];
      if (img) {
        const W = s * 1.18, H = W * img.height / img.width, sc = Math.min(1, (s * 1.18) / H);
        c.drawImage(img, cx - W * sc / 2, cy - H * sc / 2, W * sc, H * sc);
        return;
      }
      const k = s / 32;
      const pulse = 0.55 + 0.45 * Math.sin(now / 400 + (b.id || 0));
      c.save(); c.translate(cx, cy); c.scale(k, k);
      const glow = (color, r) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); };
      c.lineWidth = 1.6;
      switch (b.type) {
        case 'hq': {
          c.fillStyle = '#1a2335'; c.strokeStyle = col;
          c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; c.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); } c.closePath(); c.fill(); c.stroke();
          glow(hexA(col, 0.9 * pulse), 9);
          c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2.5, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#9fb3d1'; c.beginPath(); c.moveTo(8, -9); c.lineTo(8, -15); c.stroke();
          c.fillStyle = hexA(col, pulse); c.beginPath(); c.arc(8, -15, 1.6, 0, Math.PI * 2); c.fill();
          break;
        }
        case 'depot':
          c.fillStyle = '#3a4a63'; c.fillRect(-9, -7, 18, 14); c.strokeStyle = col; c.strokeRect(-9, -7, 18, 14);
          c.strokeStyle = '#7f92b0'; for (let i = -5; i <= 5; i += 5) { c.beginPath(); c.moveTo(i, -7); c.lineTo(i, 7); c.stroke(); }
          break;
        case 'harvester':
          c.fillStyle = '#2d4a3a'; c.beginPath(); c.arc(0, 3, 9, Math.PI, 0); c.fill();
          c.fillStyle = '#6fdc6f'; c.beginPath(); c.ellipse(0, -3, 4, 7, 0.5, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#9aa7bd'; c.fillRect(-9, 3, 18, 3);
          break;
        case 'seeder':
          c.strokeStyle = '#6fdc6f'; c.beginPath(); c.moveTo(0, 8); c.lineTo(0, -4); c.stroke();
          c.fillStyle = '#6fdc6f'; c.beginPath(); c.ellipse(-4, -4, 4, 2, -0.6, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(4, -6, 4, 2, 0.6, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#5a4630'; c.fillRect(-7, 7, 14, 3);
          break;
        case 'quarry':
          c.fillStyle = '#c8b48f'; c.beginPath(); c.moveTo(-9, 7); c.lineTo(-4, -5); c.lineTo(3, -2); c.lineTo(9, 7); c.fill();
          c.strokeStyle = '#ffd34d'; c.lineWidth = 2; c.beginPath(); c.moveTo(-2, 4); c.lineTo(6, -8); c.stroke();
          break;
        case 'refinery':
          c.fillStyle = '#21506a'; c.fillRect(-9, -6, 8, 13); c.fillRect(2, -2, 7, 9);
          c.fillStyle = '#4fd1ff'; c.fillRect(-7, -4, 4, 9 * pulse);
          c.strokeStyle = '#7f92b0'; c.beginPath(); c.moveTo(-1, 0); c.lineTo(2, 0); c.stroke();
          break;
        case 'solar':
          c.fillStyle = '#163a7a';
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) c.fillRect(-9 + i * 9.5, -8 + j * 8.5, 8.5, 7.5);
          c.strokeStyle = `rgba(120,190,255,${0.4 + 0.5 * pulse})`; c.lineWidth = 0.8;
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) c.strokeRect(-9 + i * 9.5, -8 + j * 8.5, 8.5, 7.5);
          break;
        case 'pump':
          c.fillStyle = '#3b82f6'; c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(8, 2, 0, 8); c.quadraticCurveTo(-8, 2, 0, -9); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(-2, 1, 2, 0, Math.PI * 2); c.fill();
          break;
        case 'fusion':
          glow(`rgba(255,225,77,${0.8 * pulse})`, 10);
          c.strokeStyle = '#ffe14d'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 9, 4, 0.5, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.ellipse(0, 0, 9, 4, -0.5, 0, Math.PI * 2); c.stroke();
          c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2.2, 0, Math.PI * 2); c.fill();
          break;
        case 'oremine': case 'crystalmine': {
          const mc = b.type === 'oremine' ? '#e07a3a' : '#c77dff';
          c.fillStyle = '#3b3358'; c.beginPath(); c.moveTo(-10, 8); c.lineTo(0, -9); c.lineTo(10, 8); c.fill();
          c.fillStyle = '#0a0a12'; c.beginPath(); c.arc(0, 8, 4.5, Math.PI, 0); c.fill();
          c.fillStyle = mc; c.beginPath(); c.moveTo(0, -4); c.lineTo(2.5, -1); c.lineTo(0, 2); c.lineTo(-2.5, -1); c.fill();
          break;
        }
        case 'smelter':
          c.fillStyle = '#3a4a63'; c.fillRect(-9, -2, 18, 10); c.fillRect(3, -10, 4, 9);
          glow(`rgba(255,120,40,${0.9 * pulse})`, 7);
          c.fillStyle = '#ff8a3d'; c.fillRect(-6, 1, 8, 4);
          break;
        case 'chipfab':
          c.fillStyle = '#0f3a2e'; c.fillRect(-7, -7, 14, 14); c.strokeStyle = '#22e3a5'; c.strokeRect(-7, -7, 14, 14);
          c.strokeStyle = '#22e3a5'; c.lineWidth = 1;
          for (let i = -4; i <= 4; i += 4) { c.beginPath(); c.moveTo(i, -7); c.lineTo(i, -10); c.moveTo(i, 7); c.lineTo(i, 10); c.moveTo(-7, i); c.lineTo(-10, i); c.moveTo(7, i); c.lineTo(10, i); c.stroke(); }
          c.fillStyle = `rgba(34,227,165,${pulse})`; c.fillRect(-3, -3, 6, 6);
          break;
        case 'dronefab':
          c.strokeStyle = '#cfd8e3'; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(-7, -7); c.lineTo(7, 7); c.moveTo(7, -7); c.lineTo(-7, 7); c.stroke();
          c.fillStyle = '#cfd8e3'; for (const [a, d] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { c.beginPath(); c.arc(a, d, 3, 0, Math.PI * 2); c.fill(); }
          c.fillStyle = col; c.beginPath(); c.arc(0, 0, 3.5, 0, Math.PI * 2); c.fill();
          break;
        case 'robotfab':
          c.fillStyle = '#5a6880'; this.rr(c, -8, -8, 16, 14, 3); c.fill();
          c.fillStyle = `rgba(255,60,60,${0.6 + 0.4 * pulse})`; c.fillRect(-6, -4, 12, 3.5);
          c.fillStyle = '#5a6880'; c.fillRect(-2, 6, 4, 4); c.fillRect(-1, -12, 2, 4);
          break;
        case 'datacenter':
          for (let i = 0; i < 3; i++) {
            c.fillStyle = '#1c2436'; c.fillRect(-9 + i * 6.5, -9, 5.5, 18);
            for (let j = 0; j < 4; j++) { c.fillStyle = (j + i + Math.floor(now / 300)) % 3 === 0 ? '#ff5fa2' : '#3a1f33'; c.fillRect(-8 + i * 6.5, -7 + j * 4, 3.5, 1.6); }
          }
          break;
        case 'outpost': case 'bastion': case 'fortress': {
          const sc = b.type === 'outpost' ? 0.8 : b.type === 'bastion' ? 1 : 1.1;
          c.scale(sc, sc);
          c.fillStyle = '#1f2a3d'; c.strokeStyle = col; c.lineWidth = 2;
          c.beginPath(); c.moveTo(0, -11); c.lineTo(10, -6); c.lineTo(8, 6); c.lineTo(0, 11); c.lineTo(-8, 6); c.lineTo(-10, -6); c.closePath(); c.fill(); c.stroke();
          if (b.type !== 'outpost') { c.strokeStyle = hexA(col, 0.6); c.beginPath(); c.moveTo(0, -6); c.lineTo(5, -3); c.lineTo(4, 3); c.lineTo(0, 6); c.lineTo(-4, 3); c.lineTo(-5, -3); c.closePath(); c.stroke(); }
          glow(hexA(col, 0.7 * pulse), b.type === 'fortress' ? 7 : 4);
          break;
        }
      }
      c.restore();
    }

    drawUnit(c, u, ux, uy, now, dt) {
      const S = this.S;
      const col = S.players[u.owner] ? S.players[u.owner].color : '#fff';
      let x = ux * TS + TS / 2, y = uy * TS + TS / 2;
      const face = this.facing.get(u.id) || 1;
      const moving = Math.hypot(u.x - u.px, u.y - u.py) > 0.01;
      if (u.k === 's' || u.k === 'a') {
        const img = SPRITES.u_robot;
        if (u.fight) x += Math.sin(now / 50 + u.id) * 1.5;
        const step = moving ? Math.abs(Math.sin(now / 110 + u.id)) * 1.6 : 0;
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x, y + 7, 7, 2.6, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = hexA(col, 0.85); c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y + 7, 7.5, 2.8, 0, 0, 6.29); c.stroke();
        if (img) {
          const W = 22 + u.level, H = W * img.height / img.width;
          c.save(); c.translate(x, y + 7 - step); c.scale(face, 1); this.dimg(c, 'u_robot', -W / 2, -H, W, H); c.restore();
        } else {
          c.fillStyle = '#5a6880'; this.rr(c, x - 4.5, y - 7, 9, 11, 2); c.fill();
          c.strokeStyle = col; c.lineWidth = 1.4; this.rr(c, x - 4.5, y - 7, 9, 11, 2); c.stroke();
          c.fillStyle = '#ff3b3b'; c.fillRect(x - 3, y - 5, 6, 2);
        }
        for (let i = 0; i < u.level; i++) { c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(x - 4 + i * 2.8, y + 11, 1.1, 0, 6.29); c.fill(); }
        return;
      }
      const bob = Math.sin(now / 160 + u.id) * 1.4;
      const hy = y - 7 + bob;
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y + 6, 5.5 - bob * 0.3, 2, 0, 0, Math.PI * 2); c.fill();
      const name = u.k === 'c' ? 'u_carrier' : u.k === 'b' ? 'u_builder' : 'u_worker';
      const img = SPRITES[name];
      // thruster glow in team colour
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(x, hy + 5, 0, x, hy + 5, 7); g.addColorStop(0, hexA(col, 0.7)); g.addColorStop(1, hexA(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, hy + 5, 7, 0, 6.29); c.fill();
      c.globalCompositeOperation = 'source-over';
      if (this.hi && moving && dt && Math.random() < dt * 14) this.spawn('trail', x, hy + 5, hexRGB(col));
      if (img) {
        const W = u.k === 'c' ? 20 : 17, H = W * img.height / img.width;
        c.save(); c.translate(x, hy + H * 0.45); c.scale(face, 1); c.rotate(moving ? 0.12 : Math.sin(now / 500 + u.id) * 0.04); this.dimg(c, name, -W / 2, -H, W, H); c.restore();
      } else if (u.k === 'c') {
        c.fillStyle = '#cfd8e3'; c.beginPath(); c.arc(x, hy, 3.8, 0, Math.PI * 2); c.fill();
        c.strokeStyle = col; c.lineWidth = 1.4; c.beginPath(); c.arc(x, hy, 5, 0, Math.PI * 2); c.stroke();
      } else {
        c.fillStyle = col; c.beginPath(); c.arc(x, hy, 3.6, 0, Math.PI * 2); c.fill();
        c.fillStyle = u.k === 'b' ? '#ffd34d' : '#e6edf7'; c.beginPath(); c.arc(x, hy - 1, 1.6, 0, Math.PI * 2); c.fill();
      }
      if (u.k === 'b' && dt && !moving && this.hi && Math.random() < dt * 6) this.spawn('spark', x + face * 5, hy + 4, [255, 220, 120], 1);
      if (u.carry >= 0) {
        const cc = GOODS[GOOD_LIST[u.carry]].color;
        c.strokeStyle = 'rgba(180,220,255,0.5)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, hy + 3); c.lineTo(x, hy + 7); c.stroke();
        this.cargo(c, x, hy + 9, cc, 5.5);
        c.globalCompositeOperation = 'lighter'; c.fillStyle = hexA(cc, 0.25); c.beginPath(); c.arc(x, hy + 9, 5.5, 0, 6.29); c.fill(); c.globalCompositeOperation = 'source-over';
      }
    }

    drawDuel(c, d, now) {
      const S = this.S;
      const x = d.x * TS + TS / 2, y = d.y * TS + TS / 2;
      const dc = S.players[d.def] ? S.players[d.def].color : '#fff';
      const ac = S.players[d.att] ? S.players[d.att].color : '#fff';
      const img = SPRITES.u_robot;
      const L = x - 9, R = x + 9;
      const fire = (Math.floor(now / 140) + (d.x * 7 + d.y)) % 3;
      for (const [px, colr, face, hp] of [[L, dc, 1, d.dhp], [R, ac, -1, d.ahp]]) {
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(px, y + 7, 7, 2.6, 0, 0, 6.29); c.fill();
        c.strokeStyle = hexA(colr, 0.9); c.lineWidth = 1.2; c.beginPath(); c.ellipse(px, y + 7, 7.5, 2.8, 0, 0, 6.29); c.stroke();
        const jit = Math.sin(now / 60 + px) * 1.2;
        if (img) { const W = 23, H = W * img.height / img.width; c.save(); c.translate(px + jit, y + 7); c.scale(face, 1); this.dimg(c, 'u_robot', -W / 2, -H, W, H); c.restore(); }
        else { c.fillStyle = '#5a6880'; this.rr(c, px - 4.5 + jit, y - 7, 9, 11, 2); c.fill(); }
        if (hp !== undefined) { c.fillStyle = 'rgba(40,0,0,0.85)'; c.fillRect(px - 8, y - 22, 16, 2.6); c.fillStyle = colr; c.fillRect(px - 8, y - 22, 16 * Math.max(0, hp), 2.6); }
      }
      const dk = d.x * 1000 + d.y; this.shots = this.shots || new Map();
      if (this.shots.get(dk) !== fire) { this.shots.set(dk, fire); if (fire !== 2) this.sfx('laser', x, y); if (this.shots.size > 200) this.shots.clear(); }
      if (fire !== 2) {
        const fromL = fire === 0;
        const sx = fromL ? L + 6 : R - 6, ex = fromL ? R - 2 : L + 2, sy = y - 8, ey = y - 6 + Math.sin(now / 37) * 2;
        const colr = fromL ? dc : ac;
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = hexA(colr, 0.35); c.lineWidth = 4; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
        const g = c.createRadialGradient(ex, ey, 0, ex, ey, 8); g.addColorStop(0, 'rgba(255,240,200,0.9)'); g.addColorStop(1, 'rgba(255,120,60,0)');
        c.fillStyle = g; c.beginPath(); c.arc(ex, ey, 8, 0, 6.29); c.fill();
        c.globalCompositeOperation = 'source-over';
        if (Math.random() < 0.3) this.spawn('spark', ex, ey, [255, 200, 120], 3);
      }
    }

    // ---------- minimap ----------
    drawMini() {
      const S = this.S, m = this.mctx, W = this.mini.width, H = this.mini.height;
      if (!this.miniImg || this.miniImg.width !== S.W) { this.miniImg = m.createImageData(S.W, S.H); }
      const img = this.miniImg.data;
      const cols = { 0: [30, 40, 58], 1: [6, 42, 58], 2: [52, 44, 76], 3: [150, 135, 108], 4: [22, 98, 74] };
      for (let t = 0; t < S.W * S.H; t++) {
        let [r, g, b] = cols[S.terrain[t]] || [0, 0, 0];
        const o = S.owner ? S.owner[t] : -1;
        if (o >= 0 && S.players[o]) {
          const n = parseInt(S.players[o].color.slice(1), 16);
          r = r * 0.55 + ((n >> 16) & 255) * 0.45; g = g * 0.55 + ((n >> 8) & 255) * 0.45; b = b * 0.55 + (n & 255) * 0.45;
        }
        img[t * 4] = r; img[t * 4 + 1] = g; img[t * 4 + 2] = b; img[t * 4 + 3] = 255;
      }
      if (!this.miniOff) { this.miniOff = document.createElement('canvas'); }
      this.miniOff.width = S.W; this.miniOff.height = S.H;
      this.miniOff.getContext('2d').putImageData(this.miniImg, 0, 0);
      this.miniBase = true;
    }
    drawMiniCam() {
      const S = this.S, m = this.mctx, W = this.mini.width, H = this.mini.height;
      if (!this.miniOff) return;
      m.imageSmoothingEnabled = false;
      m.clearRect(0, 0, W, H);
      m.drawImage(this.miniOff, 0, 0, W, H);
      const sx = W / S.W, sy = H / S.H;
      const now = performance.now();
      for (const b of S.buildings.values()) {
        const col = S.players[b.owner] ? S.players[b.owner].color : '#fff';
        m.fillStyle = B[b.type].mil ? '#ffffff' : col;
        const r = b.type === 'hq' ? 3.4 + Math.sin(now / 300) * 0.6 : B[b.type].mil ? 2 : 1.4;
        m.fillRect(b.x * sx - r / 2 + sx / 2, b.y * sy - r / 2 + sy / 2, r, r);
      }
      for (const d of S.duels) { m.fillStyle = (Math.floor(now / 250) % 2) ? '#ff4d4d' : '#ffd34d'; m.fillRect(d.x * sx - 1.5, d.y * sy - 1.5, 3, 3); }
      const z = this.cam.z;
      m.strokeStyle = '#fff'; m.lineWidth = 1;
      m.strokeRect(this.cam.x / TS * sx, this.cam.y / TS * sy, this.cv.clientWidth / z / TS * sx, this.cv.clientHeight / z / TS * sy);
    }
  }

  Renderer.sprites = SPRITES;
  window.Renderer = Renderer;
  window.TS = TS;
  window.hexA = hexA;
})();
