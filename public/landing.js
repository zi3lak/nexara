// NEXARA landing: i18n EN/PL, live server stats, production chain, sprite gallery, particles, tilt
'use strict';
(function () {
  const D = window.DEFS, B = D.BUILDINGS, G = D.GOODS;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const T = {
    en: {
      navTrailer: 'Trailer', navWorld: 'World', navEconomy: 'Economy', navArmy: 'Buildings', navOnline: 'Online', navDocs: 'Docs', play: 'Play',
      kicker: 'Online strategy · Year 2207', subtitle: 'Machine Colonies',
      lead: 'Land on the planet Kessaria IV and grow an autonomous robot colony. Lay roads, run drone logistics and production chains, train combat robots and take the sector from rival colonies, live with friends or against AI.',
      playFree: 'Play free in the browser', watch: 'Watch the trailer',
      stOnline: 'online now', stRooms: 'open rooms', stPlayers: 'players per map', stPrice: 'no install, no account',
      trEyebrow: 'Trailer', trTitle: 'One colony. One sector. No humans on the ground.', sound: 'Sound on',
      wEyebrow: 'The world', wTitle: 'Kessaria IV, 2207',
      w1: 'Humanity never landed here. Seed ships dropped autonomous construction cores onto the dark regolith of Kessaria IV, a cold world under a ringed gas giant, rich in ore veins and violet crystal. Every core wakes up as a colony AI with one directive: grow.',
      w2: 'Several cores came down in the same sector. Their territories touch, their drones compete for the same mountains, and only one network can control the region. You are one of those minds.',
      wMore: 'Read the full world guide',
      fEyebrow: 'Why NEXARA', fTitle: 'A settlers economy rebuilt for the machine age',
      f1t: 'Living logistics', f1: 'Every road segment between two flags gets its own transport drone. Cargo is routed automatically along the shortest path to whoever needs it.',
      f2t: 'Deep production chains', f2: 'Biomass becomes polymer, water feeds fusion, ore and energy become alloy, crystal becomes AI chips. Twelve goods, eighteen buildings.',
      f3t: 'Territory and conquest', f3: 'Military buildings push your borders. Attack enemy outposts with robots, win duels by level and burn what stands on captured land.',
      f4t: 'AI rivals', f4: 'Computer opponents on three difficulty levels play through exactly the same command interface as human players. No cheats, no hidden resources.',
      eEyebrow: 'Economy', eTitle: 'From biomass to battle robots', eSub: 'Hover a building to see what it consumes and what it produces. Flowing lines show the main supply paths.',
      tierRaw: 'Extraction', tierRefine: 'Processing', tierAdv: 'Advanced industry',
      gEyebrow: 'Colony', gTitle: 'Every building, painted in detail', gSub: 'Buildings, drones and robots exactly as they appear on the map.',
      catBasic: 'Basic', catProd: 'Production', catMil: 'Military and AI', catUnits: 'Units',
      hEyebrow: 'How to play', hTitle: 'Four moves to rule the sector',
      s1t: 'Connect', s1: 'Place buildings inside your border and link their flags with roads. A drone takes over each segment.',
      s2t: 'Produce', s2: 'Feed factories with the right inputs. Watch stock levels and fix bottlenecks before they stall the chain.',
      s3t: 'Expand', s3: 'Build outposts, bastions and fortresses. Once garrisoned, they widen your territory and claim new mountains.',
      s4t: 'Conquer', s4: 'Forge robots, upgrade them with data packs and send them against enemy buildings within range.',
      oEyebrow: 'Online', oTitle: 'Play with friends in real time',
      o1: 'Rooms for up to six players, joined with one invite link', o2: 'Fill free slots with AI bots on easy, normal or hard', o3: 'Room chat, global lobby chat and spectator mode', o4: 'Refresh or lose connection and you return to the same match', o5: 'Authoritative server at 10 ticks per second, game speed up to 3x',
      board: 'Leaderboard', boardEmpty: 'No finished games yet. Be the first.', wins: 'wins', games: 'games',
      finalTitle: 'The sector is waiting', finalSub: 'Open the game, pick a nickname and start a match against AI in under ten seconds.',
      in: 'consumes', out: 'produces', cost: 'cost', none: 'nothing',
      u_carrier: 'Transport drone', u_carrierD: 'Carries one cargo crate along a single road segment.',
      u_worker: 'Worker drone', u_workerD: 'Staffs buildings and fields. Your population.',
      u_builder: 'Builder drone', u_builderD: 'Welds construction sites into finished buildings.',
      u_robot: 'Combat robot', u_robotD: 'Garrisons military buildings and attacks. Levels 0 to 4.',
    },
    pl: {
      navTrailer: 'Zwiastun', navWorld: 'Świat', navEconomy: 'Ekonomia', navArmy: 'Budynki', navOnline: 'Online', navDocs: 'Dokumentacja', play: 'Graj',
      kicker: 'Strategia online · Rok 2207', subtitle: 'Kolonie Maszyn',
      lead: 'Wyląduj na planecie Kessaria IV i rozbuduj autonomiczną kolonię robotów. Buduj drogi, prowadź logistykę dronów i łańcuchy produkcji, szkol roboty bojowe i odbierz sektor rywalom. Na żywo ze znajomymi albo przeciwko AI.',
      playFree: 'Graj za darmo w przeglądarce', watch: 'Obejrzyj zwiastun',
      stOnline: 'graczy teraz', stRooms: 'otwartych pokoi', stPlayers: 'graczy na mapie', stPrice: 'bez instalacji i konta',
      trEyebrow: 'Zwiastun', trTitle: 'Jedna kolonia. Jeden sektor. Żadnego człowieka na powierzchni.', sound: 'Włącz dźwięk',
      wEyebrow: 'Świat', wTitle: 'Kessaria IV, rok 2207',
      w1: 'Ludzie nigdy tu nie wylądowali. Statki zasiewowe zrzuciły autonomiczne rdzenie budowlane na ciemny regolit Kessarii IV, zimnego świata pod gazowym olbrzymem z pierścieniami, bogatego w żyły rudy i fioletowe kryształy. Każdy rdzeń budzi się jako SI kolonii z jednym rozkazem: rośnij.',
      w2: 'W tym samym sektorze spadło kilka rdzeni. Ich terytoria się stykają, drony walczą o te same góry, a region może kontrolować tylko jedna sieć. Ty jesteś jednym z tych umysłów.',
      wMore: 'Przeczytaj pełny przewodnik po świecie',
      fEyebrow: 'Dlaczego NEXARA', fTitle: 'Ekonomia w duchu The Settlers, zbudowana od nowa dla ery maszyn',
      f1t: 'Żywa logistyka', f1: 'Każdy odcinek drogi między dwiema flagami dostaje własnego drona transportowego. Towary same jadą najkrótszą trasą tam, gdzie są potrzebne.',
      f2t: 'Głębokie łańcuchy produkcji', f2: 'Biomasa staje się polimerem, woda zasila fuzję, ruda z energią daje stop, kryształ zamienia się w chipy AI. Dwanaście towarów, osiemnaście budynków.',
      f3t: 'Terytorium i podbój', f3: 'Budynki wojskowe przesuwają granice. Atakuj wrogie posterunki robotami, wygrywaj pojedynki poziomem i pal to, co stoi na zdobytej ziemi.',
      f4t: 'Rywale AI', f4: 'Przeciwnicy komputerowi na trzech poziomach trudności grają dokładnie tym samym zestawem komend co ludzie. Bez oszustw i ukrytych zasobów.',
      eEyebrow: 'Ekonomia', eTitle: 'Od biomasy do robotów bojowych', eSub: 'Najedź na budynek, aby zobaczyć, co zużywa i co produkuje. Płynące linie pokazują główne szlaki dostaw.',
      tierRaw: 'Wydobycie', tierRefine: 'Przetwórstwo', tierAdv: 'Przemysł zaawansowany',
      gEyebrow: 'Kolonia', gTitle: 'Każdy budynek wymalowany w detalach', gSub: 'Budynki, drony i roboty dokładnie takie, jak na mapie.',
      catBasic: 'Podstawowe', catProd: 'Produkcja', catMil: 'Wojsko i AI', catUnits: 'Jednostki',
      hEyebrow: 'Jak grać', hTitle: 'Cztery ruchy do władzy nad sektorem',
      s1t: 'Połącz', s1: 'Stawiaj budynki w swoich granicach i łącz ich flagi drogami. Każdy odcinek obsłuży dron.',
      s2t: 'Produkuj', s2: 'Dostarczaj fabrykom właściwe surowce. Pilnuj zapasów i usuwaj wąskie gardła, zanim zatrzymają łańcuch.',
      s3t: 'Rozszerzaj', s3: 'Buduj posterunki, bastiony i twierdze. Po obsadzeniu poszerzają terytorium i zajmują nowe góry.',
      s4t: 'Zdobywaj', s4: 'Odlewaj roboty, ulepszaj je pakietami danych i wysyłaj na wrogie budynki w zasięgu.',
      oEyebrow: 'Online', oTitle: 'Graj ze znajomymi w czasie rzeczywistym',
      o1: 'Pokoje do sześciu graczy, dołączanie jednym linkiem', o2: 'Wolne miejsca zajmą boty AI: łatwe, normalne lub trudne', o3: 'Czat pokoju, czat lobby i tryb obserwatora', o4: 'Po odświeżeniu strony lub zerwaniu połączenia wracasz do tej samej rozgrywki', o5: 'Autorytatywny serwer 10 ticków na sekundę, prędkość gry do 3x',
      board: 'Ranking', boardEmpty: 'Brak zakończonych gier. Bądź pierwszy.', wins: 'wygrane', games: 'gry',
      finalTitle: 'Sektor czeka', finalSub: 'Otwórz grę, wpisz pseudonim i zacznij mecz z AI w mniej niż dziesięć sekund.',
      in: 'zużywa', out: 'produkuje', cost: 'koszt', none: 'nic',
      u_carrier: 'Dron transportowy', u_carrierD: 'Przewozi jedną skrzynię po jednym odcinku drogi.',
      u_worker: 'Dron roboczy', u_workerD: 'Obsadza budynki i pola. To Twoja populacja.',
      u_builder: 'Dron budowlany', u_builderD: 'Spawa place budowy w gotowe budynki.',
      u_robot: 'Robot bojowy', u_robotD: 'Obsadza budynki wojskowe i atakuje. Poziomy od 0 do 4.',
    },
  };
  let LANG = localStorage.getItem('nx_lang') || ((navigator.language || 'en').toLowerCase().startsWith('pl') ? 'pl' : 'en');
  const q = new URLSearchParams(location.search);
  if (q.get('lang') === 'pl' || q.get('lang') === 'en') { LANG = q.get('lang'); localStorage.setItem('nx_lang', LANG); }
  // legacy invite links pointed at the root: forward them into the game
  if (q.get('room')) location.replace('/play?room=' + encodeURIComponent(q.get('room')));
  const t = (k) => (T[LANG][k] !== undefined ? T[LANG][k] : T.en[k] || k);
  const gname = (g) => (G[g] ? G[g][LANG] : g);
  const bname = (b) => (B[b] ? B[b][LANG] : t(b));

  function applyLang() {
    document.documentElement.lang = LANG;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $('#lang').textContent = LANG === 'pl' ? 'EN' : 'PL';
    document.title = 'NEXARA: ' + t('subtitle') + ' · ' + (LANG === 'pl' ? 'strategia sci-fi online' : 'online sci-fi strategy');
    renderChain(); renderGallery(); loadBoard();
  }
  $('#lang').onclick = () => {
    const go = () => { LANG = LANG === 'pl' ? 'en' : 'pl'; localStorage.setItem('nx_lang', LANG); applyLang(); };
    if (document.startViewTransition) document.startViewTransition(go); else go();
  };

  // ---------- live stats ----------
  async function stats() {
    try {
      const r = await fetch('/api/health', { cache: 'no-store' }); const j = await r.json();
      count($('#st-online'), j.clients | 0); count($('#st-rooms'), j.rooms | 0);
    } catch (e) { /* offline: keep placeholders */ }
  }
  function count(el, to) {
    if (document.hidden) { el.textContent = to; return; }
    const from = parseInt(el.textContent, 10) || 0, t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 900); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  stats(); setInterval(stats, 15000);

  async function loadBoard() {
    try {
      const r = await fetch('/api/leaderboard', { cache: 'no-store' }); const list = await r.json();
      if (!list.length) return;
      $('#board').innerHTML = list.slice(0, 5).map((p) => `<li><b>${esc(p.display || p.name)}</b><span>${p.wins | 0} ${esc(t('wins'))} · ${p.games | 0} ${esc(t('games'))}</span></li>`).join('');
    } catch (e) { /* ignore */ }
  }

  // ---------- production chain ----------
  const TIERS = [['tierRaw', ['harvester', 'quarry', 'pump', 'solar', 'oremine', 'crystalmine']], ['tierRefine', ['refinery', 'fusion', 'smelter', 'chipfab']], ['tierAdv', ['dronefab', 'robotfab', 'datacenter']]];
  const chip = (g) => `<span style="--gc:${G[g].color}">${esc(gname(g))}</span>`;
  function renderChain() {
    const el = $('#chain');
    el.style.display = 'block';
    el.innerHTML = TIERS.map(([tk, list]) => `<div class="tier reveal"><p class="tier-h">${esc(t(tk))}</p><div class="tier-row">${list.map((k) => {
      const d = B[k], ins = Object.keys(d.in || {}), out = d.out;
      const col = out && G[out] ? G[out].color : '#00e5ff';
      return `<div class="node" data-b="${k}" style="--c:${col}"><img src="/assets/sprites/${k}.webp" alt="${esc(bname(k))}" loading="lazy"><b>${esc(bname(k))}</b>
        <div class="io">${ins.length ? ins.map(chip).join('') : `<span style="--gc:#555">${esc(t('none'))}</span>`}</div>
        <small>↓ ${esc(t('out'))}</small><div class="io">${out ? chip(out) + (d.outN > 1 ? ` <span style="--gc:${col}">×${d.outN}</span>` : '') : ''}</div></div>`;
    }).join('')}</div></div>`).join('') + '<svg aria-hidden="true"><defs><linearGradient id="flow" x1="0" x2="1"><stop offset="0" stop-color="#00e5ff"/><stop offset="1" stop-color="#ff3d7f"/></linearGradient></defs></svg>';
    if (!CSS.supports('animation-timeline: view()')) $$('.tier', el).forEach((x) => x.classList.add('in'));
    setTimeout(drawLinks, 60);
  }
  window.addEventListener('load', () => setTimeout(renderChain, 100));
  function drawLinks() {
    const el = $('#chain'), svg = $('svg', el); if (!svg) return;
    $$('path', svg).forEach((x) => x.remove());
    const R = el.getBoundingClientRect();
    const pos = {};
    $$('.node', el).forEach((n) => { const r = n.getBoundingClientRect(); pos[n.dataset.b] = { x: r.left - R.left + r.width / 2, top: r.top - R.top, bot: r.bottom - R.top }; });
    const prod = {};
    for (const k in pos) { const o = B[k].out; if (o && o !== 'energy') (prod[o] = prod[o] || []).push(k); }
    let p = '';
    for (const k in pos) for (const g of Object.keys(B[k].in || {})) for (const s of prod[g] || []) {
      const a = pos[s], b = pos[k]; if (a.bot >= b.top) continue;
      const my = (a.bot + b.top) / 2;
      p += `<path d="M${a.x},${a.bot} C${a.x},${my} ${b.x},${my} ${b.x},${b.top}"/>`;
    }
    svg.insertAdjacentHTML('beforeend', p);
  }
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(renderChain, 200); });

  // ---------- gallery ----------
  let gcat = 'basic';
  $$('.gtab').forEach((b) => b.onclick = () => { gcat = b.dataset.cat; $$('.gtab').forEach((x) => x.classList.toggle('active', x === b)); renderGallery(); });
  function renderGallery() {
    const el = $('#gallery');
    let items;
    if (gcat === 'units') items = ['u_carrier', 'u_worker', 'u_builder', 'u_robot'].map((k) => ({ k, n: t(k), d: t(k + 'D'), cost: '' }));
    else {
      items = Object.entries(B).filter(([k, d]) => (gcat === 'basic' ? (d.cat === 'basic' || k === 'hq') : d.cat === gcat)).map(([k, d]) => ({
        k, n: d[LANG], d: d.desc ? d.desc[LANG] : (LANG === 'pl' ? 'Serce kolonii: magazyn, klonowanie dronów i centrum dowodzenia.' : 'Heart of the colony: storage, drone cloning and command centre.'),
        cost: Object.entries(d.cost || {}).map(([g, n]) => `<span>${n}× ${esc(gname(g))}</span>`).join(''),
      }));
    }
    el.innerHTML = items.map((it, i) => `<div class="gi tilt" style="--i:${i}"><img src="/assets/sprites/${it.k}.webp" alt="${esc(it.n)}" loading="lazy"><b>${esc(it.n)}</b><p>${esc(it.d)}</p>${it.cost ? `<div class="cost">${it.cost}</div>` : ''}</div>`).join('');
    bindTilt();
  }

  // ---------- 3D tilt ----------
  const fine = matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function bindTilt() {
    if (!fine) return;
    $$('.tilt').forEach((el) => {
      if (el._tilt) return; el._tilt = 1;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateZ(0)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transition = 'transform .6s cubic-bezier(.2,.8,.2,1)'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 600); });
    });
  }

  // ---------- reveal fallback + nav ----------
  if (!CSS.supports('animation-timeline: view()')) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$('.reveal').forEach((el) => io.observe(el));
    const nav = $('#nav'); const onS = () => nav.classList.toggle('solid', scrollY > 40); addEventListener('scroll', onS, { passive: true }); onS();
  }
  // hero parallax
  const hb = $('#hero-bg');
  addEventListener('scroll', () => { if (scrollY < innerHeight * 1.2) hb.style.transform = `translate3d(0,${scrollY * 0.28}px,0)`; }, { passive: true });

  // ---------- trailer ----------
  const v = $('#trailer-video');
  const vio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.35 });
  vio.observe(v);
  $('#unmute').onclick = () => { v.muted = !v.muted; if (!v.muted) { v.currentTime = 0; v.play(); } $('#unmute').textContent = v.muted ? t('sound') : '🔊'; };
  const dlg = $('#trailer-dlg'), dv = $('#dlg-video');
  $('#open-trailer').onclick = () => { dlg.showModal(); dv.currentTime = 0; dv.play().catch(() => {}); };
  const closeD = () => { dv.pause(); dlg.close(); };
  $('#dlg-x').onclick = closeD; dlg.addEventListener('click', (e) => { if (e.target === dlg) closeD(); }); dlg.addEventListener('close', () => dv.pause());

  // ---------- particle field: drifting spores + drone light trails ----------
  const cv = $('#fx'), c = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, ps = [], drones = [];
  function size() { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); }
  size(); addEventListener('resize', size);
  const N = innerWidth < 700 ? 40 : 90;
  for (let i = 0; i < N; i++) ps.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + 0.3, v: Math.random() * 0.25 + 0.05, p: Math.random() * 6.28, h: Math.random() < 0.7 ? '150,235,255' : '200,170,255' });
  for (let i = 0; i < 3; i++) drones.push({ t: Math.random(), s: 0.00006 + Math.random() * 0.00006, y: 0.15 + Math.random() * 0.5, a: 30 + Math.random() * 60, col: ['0,229,255', '255,61,127', '255,211,77'][i] });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      p.y -= p.v * dt * 0.06; p.x += Math.sin(now / 2400 + p.p) * 0.15;
      if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      const a = 0.25 + 0.25 * Math.sin(now / 800 + p.p);
      c.fillStyle = `rgba(${p.h},${a})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.29); c.fill();
    }
    if (scrollY < H) for (const d of drones) {
      d.t += d.s * dt; if (d.t > 1.15) { d.t = -0.15; d.y = 0.12 + Math.random() * 0.5; }
      const x = d.t * W, y = d.y * H + Math.sin(d.t * 9) * d.a * 0.3 - scrollY * 0.5;
      for (let k = 0; k < 18; k++) { const tx = x - k * 7, ty = y + Math.sin((d.t - k * 0.002) * 9) * 2; c.fillStyle = `rgba(${d.col},${0.5 * (1 - k / 18)})`; c.beginPath(); c.arc(tx, ty, 2.2 * (1 - k / 22), 0, 6.29); c.fill(); }
      const g = c.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, `rgba(${d.col},.9)`); g.addColorStop(1, `rgba(${d.col},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 14, 0, 6.29); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    if (!document.hidden) requestAnimationFrame(frame); else setTimeout(() => requestAnimationFrame(frame), 500);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(frame);

  applyLang();
  bindTilt();
})();
