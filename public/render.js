// NEXARA renderer - canvas 2D, top-down sci-fi style
'use strict';
(function () {
  const { T, MINERAL, GOODS, GOOD_LIST, BUILDINGS: B } = window.DEFS;
  const TS = 32;

  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

  class Renderer {
    constructor(canvas, mini, S) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.mini = mini; this.mctx = mini.getContext('2d');
      this.S = S;
      this.cam = { x: 0, y: 0, z: 1 };
      this.terr = null; this.terrCtx = null; this.own = null; this.ownCtx = null;
      this.miniT = 0;
      this.dpr = 1;
    }

    init() {
      const S = this.S;
      this.terr = document.createElement('canvas');
      this.terr.width = S.W * TS; this.terr.height = S.H * TS;
      this.terrCtx = this.terr.getContext('2d');
      this.own = document.createElement('canvas');
      this.own.width = S.W * TS; this.own.height = S.H * TS;
      this.ownCtx = this.own.getContext('2d');
      for (let t = 0; t < S.W * S.H; t++) this.drawTile(t);
      this.drawOwner();
    }

    resize() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = this.cv.clientWidth, h = this.cv.clientHeight;
      this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    }

    // ---------- terrain layer ----------
    drawTile(t) {
      const S = this.S, c = this.terrCtx;
      const x = (t % S.W) * TS, y = ((t / S.W) | 0) * TS;
      const ter = S.terrain[t], h = hash(t * 7 + 3), h2 = hash(t * 13 + 1);
      // base regolith
      const shade = 22 + ((h * 8) | 0);
      c.fillStyle = `rgb(${shade - 4},${shade + 4},${shade + 18})`;
      c.fillRect(x, y, TS, TS);
      c.fillStyle = 'rgba(120,170,220,0.06)';
      for (let i = 0; i < 3; i++) c.fillRect(x + hash(t * 31 + i) * TS, y + hash(t * 17 + i) * TS, 1.5, 1.5);
      c.strokeStyle = 'rgba(90,140,200,0.06)'; c.lineWidth = 1;
      c.strokeRect(x + 0.5, y + 0.5, TS - 1, TS - 1);
      if (ter === T.WATER) {
        const g = c.createLinearGradient(x, y, x, y + TS);
        g.addColorStop(0, '#05303f'); g.addColorStop(1, '#03202c');
        c.fillStyle = g; c.fillRect(x, y, TS, TS);
        c.strokeStyle = 'rgba(40,200,230,0.18)'; c.lineWidth = 1;
        c.beginPath();
        const o = h * TS;
        c.moveTo(x + 2, y + (o % 20) + 6); c.quadraticCurveTo(x + 10, y + (o % 20) + 2, x + 18, y + (o % 20) + 6);
        c.moveTo(x + 12, y + ((o + 11) % 24) + 4); c.quadraticCurveTo(x + 20, y + ((o + 11) % 24), x + 29, y + ((o + 11) % 24) + 4);
        c.stroke();
      } else if (ter === T.MOUNT) {
        c.fillStyle = '#2b2540'; c.fillRect(x, y, TS, TS);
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
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.beginPath(); c.ellipse(x + 17, y + 24, 12, 5, 0, 0, Math.PI * 2); c.fill();
        const cols = ['#c8b48f', '#a99474', '#ddd0b2'];
        for (let i = 0; i < 3; i++) {
          const cx = x + 8 + hash(t + i * 9) * 16, cy = y + 9 + hash(t * 2 + i * 5) * 12, r = 4 + hash(t * 3 + i) * 4;
          c.fillStyle = cols[i];
          c.beginPath();
          for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + h; const rr = r * (0.75 + hash(t * 11 + k + i) * 0.4); c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8); }
          c.closePath(); c.fill();
        }
      } else if (ter === T.TREE) {
        const st = S.tree[t];
        const r = st === 2 ? 10 : st === 1 ? 7 : 3.5;
        const cx = x + 16 + (h - 0.5) * 6, cy = y + 15 + (h2 - 0.5) * 6;
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.beginPath(); c.ellipse(cx + 2, cy + r * 0.8, r, r * 0.45, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0d3b2a'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#16624a'; c.beginPath(); c.arc(cx - r * 0.25, cy - r * 0.25, r * 0.7, 0, Math.PI * 2); c.fill();
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 0.6);
        g.addColorStop(0, 'rgba(160,255,160,0.95)'); g.addColorStop(1, 'rgba(60,220,120,0)');
        c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 0.6, 0, Math.PI * 2); c.fill();
      }
    }

    drawOwner() {
      const S = this.S, c = this.ownCtx;
      c.clearRect(0, 0, this.own.width, this.own.height);
      if (!S.owner) return;
      for (let t = 0; t < S.W * S.H; t++) {
        const o = S.owner[t]; if (o < 0) continue;
        const col = S.players[o] ? S.players[o].color : '#fff';
        const x = (t % S.W) * TS, y = ((t / S.W) | 0) * TS;
        c.fillStyle = hexA(col, 0.07); c.fillRect(x, y, TS, TS);
        const tx = t % S.W, ty = (t / S.W) | 0;
        const nb = (dx, dy) => { const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) return -2; return S.owner[ny * S.W + nx]; };
        c.strokeStyle = hexA(col, 0.85); c.lineWidth = 2;
        c.setLineDash([5, 4]);
        c.beginPath();
        if (nb(0, -1) !== o) { c.moveTo(x, y + 1); c.lineTo(x + TS, y + 1); }
        if (nb(0, 1) !== o) { c.moveTo(x, y + TS - 1); c.lineTo(x + TS, y + TS - 1); }
        if (nb(-1, 0) !== o) { c.moveTo(x + 1, y); c.lineTo(x + 1, y + TS); }
        if (nb(1, 0) !== o) { c.moveTo(x + TS - 1, y); c.lineTo(x + TS - 1, y + TS); }
        c.stroke();
        c.setLineDash([]);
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

    // ---------- frame ----------
    render(now, ui) {
      const S = this.S, c = this.ctx, z = this.cam.z, dpr = this.dpr;
      const w = this.cv.clientWidth, h = this.cv.clientHeight;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#05070c'; c.fillRect(0, 0, this.cv.width, this.cv.height);
      c.setTransform(dpr * z, 0, 0, dpr * z, -this.cam.x * z * dpr, -this.cam.y * z * dpr);
      c.imageSmoothingEnabled = z < 1;
      c.drawImage(this.terr, 0, 0);
      c.drawImage(this.own, 0, 0);
      const x0 = Math.max(0, Math.floor(this.cam.x / TS) - 1), y0 = Math.max(0, Math.floor(this.cam.y / TS) - 1);
      const x1 = Math.min(S.W, Math.ceil((this.cam.x + w / z) / TS) + 1), y1 = Math.min(S.H, Math.ceil((this.cam.y + h / z) / TS) + 1);
      const vis = (tx, ty) => tx >= x0 && tx < x1 && ty >= y0 && ty < y1;

      // placement overlay
      if (ui.validTiles) {
        for (const t of ui.validTiles) {
          const tx = t % S.W, ty = (t / S.W) | 0; if (!vis(tx, ty)) continue;
          c.fillStyle = 'rgba(80,255,160,0.16)'; c.fillRect(tx * TS + 3, ty * TS + 3, TS - 6, TS - 6);
          c.strokeStyle = 'rgba(80,255,160,0.55)'; c.lineWidth = 1; c.strokeRect(tx * TS + 3.5, ty * TS + 3.5, TS - 7, TS - 7);
        }
      }

      // roads
      for (const r of S.roads.values()) this.drawRoad(c, r, r.owner === S.me);
      if (ui.roadPreview && ui.roadPreview.length > 1) {
        c.strokeStyle = ui.roadOk ? 'rgba(120,255,200,0.9)' : 'rgba(255,90,90,0.9)'; c.lineWidth = 5; c.setLineDash([6, 4]);
        c.beginPath();
        ui.roadPreview.forEach((t, i) => { const px = (t % S.W) * TS + TS / 2, py = ((t / S.W) | 0) * TS + TS / 2; i ? c.lineTo(px, py) : c.moveTo(px, py); });
        c.stroke(); c.setLineDash([]);
      }

      // flags
      for (const f of S.flags.values()) {
        const tx = f.t % S.W, ty = (f.t / S.W) | 0; if (!vis(tx, ty)) continue;
        this.drawFlag(c, f, tx, ty, now);
      }

      // buildings (sorted by y for overlap)
      const bl = [...S.buildings.values()].filter((b) => vis(b.x, b.y)).sort((a, b) => a.y - b.y);
      for (const b of bl) this.drawBuilding(c, b, now, ui.sel && ui.sel.kind === 'b' && ui.sel.id === b.id);

      // units
      const f = Math.max(0, Math.min(1.2, (now - S.snapT) / S.snapInt));
      for (const u of S.units.values()) {
        const ux = u.px + (u.x - u.px) * Math.min(1, f), uy = u.py + (u.y - u.py) * Math.min(1, f);
        if (ux < x0 - 1 || ux > x1 || uy < y0 - 1 || uy > y1) continue;
        this.drawUnit(c, u, ux, uy, now);
      }
      // duels
      for (const d of S.duels) this.drawDuel(c, d, now);

      // hover / selection
      if (ui.hover) {
        const [hx, hy] = ui.hover;
        c.strokeStyle = ui.mode === 'demolish' ? 'rgba(255,80,80,0.95)' : 'rgba(255,255,255,0.7)'; c.lineWidth = 1.5;
        c.strokeRect(hx * TS + 1, hy * TS + 1, TS - 2, TS - 2);
        if (ui.ghost) {
          c.globalAlpha = 0.6;
          this.drawBuilding(c, { type: ui.ghost, owner: S.me, x: hx, y: hy, active: 1, prog: 0, gar: 0, worker: 1, ghost: true }, now, false);
          c.globalAlpha = 1;
          if (ui.ghostRadius) {
            c.strokeStyle = hexA(S.players[S.me].color, 0.6); c.setLineDash([4, 6]); c.lineWidth = 1.5;
            c.beginPath(); c.arc(hx * TS + TS / 2, hy * TS + TS / 2, ui.ghostRadius * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
          }
        }
      }
      if (ui.sel && ui.sel.kind === 'f') {
        const fl = S.flags.get(ui.sel.id);
        if (fl) { const tx = fl.t % S.W, ty = (fl.t / S.W) | 0; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(tx * TS + TS / 2, ty * TS + TS / 2, 13, 0, Math.PI * 2); c.stroke(); }
      }
      if (ui.sel && ui.sel.kind === 'b') {
        const b = S.buildings.get(ui.sel.id);
        if (b && B[b.type].radius && b.owner === S.me) {
          c.strokeStyle = hexA(S.players[b.owner].color, 0.5); c.setLineDash([4, 6]); c.lineWidth = 1.5;
          c.beginPath(); c.arc(b.x * TS + TS / 2, b.y * TS + TS / 2, B[b.type].radius * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        }
        if (b && b.owner !== S.me && B[b.type].mil) {
          c.strokeStyle = 'rgba(255,60,60,0.35)'; c.setLineDash([3, 5]); c.lineWidth = 1.5;
          c.beginPath(); c.arc(b.x * TS + TS / 2, b.y * TS + TS / 2, window.DEFS.CFG.ATTACK_RANGE * TS, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        }
      }
      if (ui.roadStart != null) {
        const tx = ui.roadStart % S.W, ty = (ui.roadStart / S.W) | 0;
        c.strokeStyle = 'rgba(120,255,200,0.95)'; c.lineWidth = 2; c.beginPath(); c.arc(tx * TS + TS / 2, ty * TS + TS / 2, 12 + Math.sin(now / 150) * 2, 0, Math.PI * 2); c.stroke();
      }
      // pings
      for (const p of ui.pings) {
        const age = (now - p.t) / 1000; if (age > 2.5) continue;
        c.strokeStyle = hexA(p.color || '#ff4d4d', 1 - age / 2.5); c.lineWidth = 3;
        c.beginPath(); c.arc(p.x * TS + TS / 2, p.y * TS + TS / 2, 10 + age * 40, 0, Math.PI * 2); c.stroke();
      }

      if (now - this.miniT > 500) { this.miniT = now; this.drawMini(); }
      this.drawMiniCam();
    }

    drawRoad(c, r, mine) {
      const S = this.S;
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 9;
      const path = () => { c.beginPath(); r.path.forEach((t, i) => { const px = (t % S.W) * TS + TS / 2, py = ((t / S.W) | 0) * TS + TS / 2; i ? c.lineTo(px, py) : c.moveTo(px, py); }); };
      path(); c.stroke();
      c.strokeStyle = '#33415a'; c.lineWidth = 6; path(); c.stroke();
      const col = S.players[r.owner] ? S.players[r.owner].color : '#888';
      c.strokeStyle = hexA(col, r.hasCarrier ? 0.55 : 0.2); c.lineWidth = 1.5; c.setLineDash(r.hasCarrier ? [] : [3, 4]); path(); c.stroke(); c.setLineDash([]);
    }

    drawFlag(c, f, tx, ty, now) {
      const S = this.S;
      const col = S.players[f.owner] ? S.players[f.owner].color : '#fff';
      const cx = tx * TS + TS / 2, cy = ty * TS + TS / 2;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(cx, cy + 6, 6, 2.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9aa7bd'; c.fillRect(cx - 1, cy - 10, 2, 16);
      const pulse = 0.6 + 0.4 * Math.sin(now / 300 + f.id);
      c.fillStyle = col; c.beginPath(); c.moveTo(cx + 1, cy - 10); c.lineTo(cx + 9, cy - 7); c.lineTo(cx + 1, cy - 4); c.fill();
      c.fillStyle = hexA(col, pulse); c.beginPath(); c.arc(cx, cy - 11, 2, 0, Math.PI * 2); c.fill();
      // goods
      f.goods.forEach((gi, i) => {
        const ang = (i / 8) * Math.PI * 2 + 0.4;
        const gx = cx + Math.cos(ang) * 10, gy = cy + 3 + Math.sin(ang) * 6;
        c.fillStyle = GOODS[GOOD_LIST[gi]].color; c.fillRect(gx - 2.5, gy - 2.5, 5, 5);
        c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 0.8; c.strokeRect(gx - 2.5, gy - 2.5, 5, 5);
      });
    }

    drawBuilding(c, b, now, selected) {
      const S = this.S;
      const def = B[b.type];
      const col = S.players[b.owner] ? S.players[b.owner].color : '#aaa';
      const big = b.type === 'hq' || b.type === 'fortress';
      const s = big ? TS * 1.25 : TS * 0.92;
      const cx = b.x * TS + TS / 2, cy = b.y * TS + TS / 2 - (big ? 4 : 1);
      const x = cx - s / 2, y = cy - s / 2;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(cx + 3, cy + s * 0.42, s * 0.55, s * 0.18, 0, 0, Math.PI * 2); c.fill();
      if (!b.active) {
        // construction site
        c.strokeStyle = hexA(col, 0.9); c.setLineDash([3, 3]); c.lineWidth = 1.5;
        c.strokeRect(x + 2, y + 2, s - 4, s - 4); c.setLineDash([]);
        c.strokeStyle = '#7a8aa3'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x + 4, y + s - 4); c.lineTo(x + s - 4, y + 4); c.moveTo(x + 4, y + 4); c.lineTo(x + s - 4, y + s - 4); c.stroke();
        const p = (b.prog || 0) / 100;
        c.save(); c.beginPath(); c.rect(x, y + s * (1 - p), s, s * p); c.clip();
        c.globalAlpha *= 0.85; this.glyph(c, b, cx, cy, s, col, now); c.restore();
        if (b.owner === S.me && S.priv && S.priv.own[b.id] && S.priv.own[b.id].conn === 0) this.noConn(c, x + s - 2, y + 2, now);
        c.fillStyle = '#0a0f18'; c.fillRect(x, y + s + 1, s, 4);
        c.fillStyle = '#ffd34d'; c.fillRect(x, y + s + 1, s * p, 4);
        return;
      }
      // base plate
      const g = c.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, '#2b3a52'); g.addColorStop(1, '#141c2a');
      c.fillStyle = g;
      this.rr(c, x + 1, y + 1, s - 2, s - 2, 5); c.fill();
      c.strokeStyle = selected ? '#ffffff' : hexA(col, 0.95); c.lineWidth = selected ? 2.5 : 1.5;
      this.rr(c, x + 1, y + 1, s - 2, s - 2, 5); c.stroke();
      this.glyph(c, b, cx, cy, s, col, now);
      if (def.mil) {
        // garrison pips
        const n = Math.min(b.gar || 0, 12);
        for (let i = 0; i < n; i++) { c.fillStyle = col; c.fillRect(x + 3 + i * 4, y - 4, 3, 3); }
      }
      if (!b.ghost && def.kind !== 'mil' && def.kind !== 'store' && !b.worker && b.owner === S.me) {
        c.fillStyle = '#ffb020'; c.font = 'bold 11px system-ui'; c.textAlign = 'center'; c.fillText('!', x + s - 4, y + 10);
      }
      if (!b.ghost && b.owner === S.me && S.priv && S.priv.own[b.id] && S.priv.own[b.id].conn === 0) this.noConn(c, x + s - 2, y + 2, now);
      if (b.paused) { c.fillStyle = '#ff6060'; c.fillRect(cx - 5, cy - 6, 3, 12); c.fillRect(cx + 2, cy - 6, 3, 12); }
      if (def.time && b.owner === S.me && b.prog > 0) {
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x + 3, y + s - 5, s - 6, 2.5);
        c.fillStyle = '#4dffb5'; c.fillRect(x + 3, y + s - 5, (s - 6) * b.prog / 100, 2.5);
      }
    }

    noConn(c, x, y, now) {
      const a = 0.6 + 0.4 * Math.sin(now / 200);
      c.fillStyle = `rgba(255,70,70,${a})`; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 2.5, y - 2.5); c.lineTo(x + 2.5, y + 2.5); c.stroke();
    }

    rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

    glyph(c, b, cx, cy, s, col, now) {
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

    drawUnit(c, u, ux, uy, now) {
      const S = this.S;
      const col = S.players[u.owner] ? S.players[u.owner].color : '#fff';
      let x = ux * TS + TS / 2, y = uy * TS + TS / 2;
      const bob = Math.sin(now / 160 + u.id) * 1.2;
      if (u.k === 's' || u.k === 'a') {
        if (u.fight) x += Math.sin(now / 50 + u.id) * 1.5;
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x, y + 6, 5, 2, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#5a6880'; this.rr(c, x - 4.5, y - 7, 9, 11, 2); c.fill();
        c.strokeStyle = col; c.lineWidth = 1.4; this.rr(c, x - 4.5, y - 7, 9, 11, 2); c.stroke();
        c.fillStyle = '#ff3b3b'; c.fillRect(x - 3, y - 5, 6, 2);
        for (let i = 0; i < u.level; i++) { c.fillStyle = '#ffd34d'; c.fillRect(x - 4 + i * 2.4, y + 5.5, 1.6, 1.6); }
        return;
      }
      y += bob - 3;
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x, y + 8, 4, 1.6, 0, 0, Math.PI * 2); c.fill();
      if (u.k === 'c') {
        c.fillStyle = '#cfd8e3'; c.beginPath(); c.arc(x, y, 3.8, 0, Math.PI * 2); c.fill();
        c.strokeStyle = col; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = 'rgba(200,220,255,0.6)'; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(x - 7, y - 3); c.lineTo(x + 7, y - 3); c.stroke();
      } else {
        c.fillStyle = col; c.beginPath(); c.arc(x, y, 3.6, 0, Math.PI * 2); c.fill();
        c.fillStyle = u.k === 'b' ? '#ffd34d' : '#e6edf7'; c.beginPath(); c.arc(x, y - 1, 1.6, 0, Math.PI * 2); c.fill();
      }
      if (u.carry >= 0) {
        c.fillStyle = GOODS[GOOD_LIST[u.carry]].color; c.fillRect(x - 3, y - 11, 6, 6);
        c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 0.8; c.strokeRect(x - 3, y - 11, 6, 6);
      }
    }

    drawDuel(c, d, now) {
      const S = this.S;
      const x = d.x * TS + TS / 2, y = d.y * TS + TS / 2;
      // defender robot
      const dc = S.players[d.def] ? S.players[d.def].color : '#fff';
      c.fillStyle = '#5a6880'; this.rr(c, x - 4.5 + Math.sin(now / 60) * 1.5, y - 7, 9, 11, 2); c.fill();
      c.strokeStyle = dc; c.lineWidth = 1.4; this.rr(c, x - 4.5, y - 7, 9, 11, 2); c.stroke();
      // hp bars
      c.fillStyle = '#300'; c.fillRect(x - 8, y - 14, 16, 2.5); c.fillStyle = '#ff4d4d'; c.fillRect(x - 8, y - 14, 16 * d.dhp, 2.5);
      // lasers
      if (Math.floor(now / 120) % 3 === 0) {
        c.strokeStyle = 'rgba(255,80,80,0.9)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x + (Math.random() - 0.5) * 20, y + 12 + Math.random() * 6); c.stroke();
        c.fillStyle = 'rgba(255,230,120,0.9)';
        for (let i = 0; i < 4; i++) c.fillRect(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16, 1.5, 1.5);
      }
    }

    // ---------- minimap ----------
    drawMini() {
      const S = this.S, m = this.mctx, W = this.mini.width, H = this.mini.height;
      const sx = W / S.W, sy = H / S.H;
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
      for (const b of S.buildings.values()) {
        const col = S.players[b.owner] ? S.players[b.owner].color : '#fff';
        m.fillStyle = B[b.type].mil ? '#ffffff' : col;
        const r = b.type === 'hq' ? 3 : B[b.type].mil ? 2 : 1.4;
        m.fillRect(b.x * sx - r / 2 + sx / 2, b.y * sy - r / 2 + sy / 2, r, r);
      }
      const z = this.cam.z;
      m.strokeStyle = '#fff'; m.lineWidth = 1;
      m.strokeRect(this.cam.x / TS * sx, this.cam.y / TS * sy, this.cv.clientWidth / z / TS * sx, this.cv.clientHeight / z / TS * sy);
    }
  }

  window.Renderer = Renderer;
  window.TS = TS;
  window.hexA = hexA;
})();
