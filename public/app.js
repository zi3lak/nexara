// NEXARA client - lobby, networking, input, HUD
'use strict';
(function () {
  const D = window.DEFS;
  const { T, MINERAL, GOODS, GOOD_LIST, BUILDINGS: B, CFG } = D;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------- i18n ----------------
  const I18N = {
    pl: {
      subtitle: 'Kolonie Maszyn', tagline: 'Rok 2207. Zbuduj autonomiczną kolonię na obcej planecie: sieć dróg, drony transportowe, łańcuchy produkcji i fabryki AI. Rozszerzaj terytorium, szkol roboty bojowe i przejmij kontrolę nad sektorem.',
      nick: 'Twój pseudonim', quick: 'Szybka gra z AI', opponents: 'Przeciwnicy', difficulty: 'Poziom', easy: 'Łatwy', normal: 'Normalny', hard: 'Trudny', play: 'Graj',
      multi: 'Gra online', multiDesc: 'Twórz pokoje, zapraszaj znajomych linkiem, dodawaj boty AI i walcz o sektor w czasie rzeczywistym.', enterLobby: 'Wejdź do lobby',
      howto: 'Jak grać', leaderboard: 'Ranking', back: 'Wróć', rooms: 'Lobby online', openRooms: 'Otwarte pokoje', create: 'Utwórz pokój', roomName: 'Nazwa pokoju', maxPlayers: 'Maks. graczy',
      chat: 'Czat', send: 'Wyślij', join: 'Dołącz', watch: 'Oglądaj', noRooms: 'Brak otwartych pokoi. Utwórz własny i zaproś znajomych.', leave: 'Opuść', invite: 'Kopiuj zaproszenie',
      players: 'Gracze', addAI: 'Dodaj AI', speed: 'Prędkość', start: 'Rozpocznij', waiting: 'Czekam aż host rozpocznie grę…', host: 'host', you: 'ty', kick: 'Usuń', ai: 'AI',
      lobbyState: 'lobby', playingState: 'w grze', overState: 'zakończona', copied: 'Link skopiowany do schowka', connecting: 'Łączenie z serwerem…', connected: 'Połączono z serwerem', disconnected: 'Rozłączono, ponawiam…',
      road: 'Droga', flag: 'Flaga', demolish: 'Burz', basic: 'Podstawy', prod: 'Przemysł', mil: 'Wojsko', autoroad: 'Automatyczne drogi do nowych budynków',
      paused: 'PAUZA', pop: 'Drony', robots: 'Roboty', land: 'Teren', time: 'Czas',
      hintBuild: 'Kliknij zielone pole, aby postawić: {0}. PPM/Esc anuluje.', hintRoad: 'Kliknij flagę początkową, potem cel drogi. Esc kończy.', hintRoad2: 'Kliknij cel: flagę, drogę lub wolne pole. Esc kończy.', hintFlag: 'Kliknij drogę lub wolne pole, aby postawić flagę.', hintDemolish: 'Kliknij budynek, flagę lub drogę, aby zburzyć.',
      site: 'Plac budowy', active: 'Aktywny', builder: 'Budowniczy', worker: 'Pracownik', present: 'na miejscu', coming: 'w drodze', missing: 'brak (potrzebny dron)', progress: 'Postęp', needs: 'Materiały',
      inputs: 'Wejście', output: 'Produkcja', status: 'Status', working: 'Pracuje', waitIn: 'Czeka na surowce', depleted: 'Złoża wyczerpane', pausedS: 'Wstrzymany', flagFull: 'Flaga pełna',
      garrison: 'Garnizon', incoming: 'w drodze', data: 'Dane', radius: 'Promień', stock: 'Magazyn', freeBots: 'Wolne drony', robotsLv: 'Roboty (poziomy)',
      pause: 'Wstrzymaj', resume: 'Wznów', destroy: 'Zburz', attack: 'Atakuj', attackers: 'Dostępni atakujący', attackSend: 'Wyślij {0} robotów', noAttackers: 'Brak robotów w zasięgu (16 pól). Zbuduj bliżej budynki wojskowe.',
      owner: 'Właściciel', enemy: 'Wróg', goodsHere: 'Towary na fladze', none: 'brak', roadFrom: 'Droga stąd', delFlag: 'Usuń flagę', delRoad: 'Usuń drogę', length: 'Długość', carrier: 'Dron transportowy', yes: 'tak', no: 'nie',
      menu: 'Menu', resumeG: 'Wróć do gry', pauseG: 'Pauza / wznów', sound: 'Dźwięk', music: 'Muzyka', effects: 'Efekty', volume: 'Głośność', surrender: 'Poddaj się', leaveG: 'Opuść grę', confirmSurrender: 'Na pewno się poddać?',
      over: 'Koniec gry', winner: 'Zwycięzca: {0}', youWin: 'ZWYCIĘSTWO!', youLose: 'Porażka', draw: 'Remis', backLobby: 'Wróć do menu', spectate: 'Oglądaj dalej',
      thName: 'Gracz', thLand: 'Max teren', thBuilt: 'Budynki', thProd: 'Produkcja', thKills: 'Zniszczone', thLoss: 'Straty', thConq: 'Podboje', thGames: 'Gry', thWins: 'Wygrane',
      ev_occupied: 'Garnizon zajął budynek', ev_built: 'Ukończono: {0}', ev_underattack: 'Jesteś atakowany!', ev_lost: 'Utracono budynek wojskowy!', ev_conquered: 'Zdobyto budynek wroga!', ev_hqlost: 'Twoja kwatera główna została zniszczona!', ev_hqdestroyed: 'Zniszczyłeś kwaterę główną wroga!', ev_eliminated: '{0} został wyeliminowany',
      err_territory: 'Poza twoim terytorium', err_occupied: 'Miejsce zajęte', err_terrain: 'Nieodpowiedni teren', err_needmineral: 'Wymaga góry z właściwym złożem', err_flagspace: 'Brak miejsca na flagę (flagi nie mogą się stykać)', err_crowded: 'Za blisko innego budynku', err_needwater: 'Wymaga wody w promieniu 2 pól', err_bounds: 'Poza mapą', err_path: 'Nieprawidłowa trasa', err_start: 'Droga musi zaczynać się na twojej fladze', err_end: 'Nieprawidłowy koniec drogi', err_blocked: 'Droga zablokowana', err_target: 'Nieprawidłowy cel', err_nosoldiers: 'Brak robotów w zasięgu', err_dead: 'Jesteś wyeliminowany', err_full: 'Pokój jest pełny', err_noroom: 'Pokój nie istnieje', err_busy: 'Serwer jest pełny, spróbuj za chwilę',
      kicked: 'Zostałeś usunięty z pokoju', spectator: 'Tryb obserwatora', solo: 'Gra solo', reconnected: 'Połączenie przywrócone',
      noBoard: 'Brak wyników. Zagraj pierwszą grę online!',
      goals: 'Cele', g1: 'Zbuduj Kombajn biomasy', g2: 'Zbuduj Kamieniołom krzemianu', g3: 'Zbuduj Rafinerię polimerów', g4: 'Poszerz teren Posterunkiem', g5: 'Kopalnia rudy + Huta stopów', g6: 'Kopalnia kryształów + Fabryka chipów', g7: 'Uruchom Odlewnię robotów AI', g8: 'Zdobądź budynek wroga', g9: 'Wyeliminuj wszystkich rywali',
      noRoadAuto: 'Nie udało się automatycznie poprowadzić drogi. Połącz budynek ręcznie (R).', notConn: 'Brak połączenia drogowego z magazynem!', connectBtn: 'Połącz drogą',
    },
    en: {
      subtitle: 'Machine Colonies', tagline: 'Year 2207. Build an autonomous colony on an alien world: road networks, transport drones, production chains and AI factories. Expand your territory, train combat robots and take control of the sector.',
      nick: 'Your nickname', quick: 'Quick game vs AI', opponents: 'Opponents', difficulty: 'Difficulty', easy: 'Easy', normal: 'Normal', hard: 'Hard', play: 'Play',
      multi: 'Online game', multiDesc: 'Create rooms, invite friends with a link, add AI bots and fight for the sector in real time.', enterLobby: 'Enter lobby',
      howto: 'How to play', leaderboard: 'Leaderboard', back: 'Back', rooms: 'Online lobby', openRooms: 'Open rooms', create: 'Create room', roomName: 'Room name', maxPlayers: 'Max players',
      chat: 'Chat', send: 'Send', join: 'Join', watch: 'Watch', noRooms: 'No open rooms. Create one and invite friends.', leave: 'Leave', invite: 'Copy invite',
      players: 'Players', addAI: 'Add AI', speed: 'Speed', start: 'Start game', waiting: 'Waiting for the host to start…', host: 'host', you: 'you', kick: 'Remove', ai: 'AI',
      lobbyState: 'lobby', playingState: 'playing', overState: 'finished', copied: 'Invite link copied', connecting: 'Connecting to server…', connected: 'Connected to server', disconnected: 'Disconnected, retrying…',
      road: 'Road', flag: 'Flag', demolish: 'Demolish', basic: 'Basic', prod: 'Industry', mil: 'Military', autoroad: 'Auto-connect new buildings with roads',
      paused: 'PAUSED', pop: 'Drones', robots: 'Robots', land: 'Land', time: 'Time',
      hintBuild: 'Click a green tile to place: {0}. Right click/Esc cancels.', hintRoad: 'Click the start flag, then the road target. Esc to finish.', hintRoad2: 'Click target: flag, road or free tile. Esc to finish.', hintFlag: 'Click a road or free tile to place a flag.', hintDemolish: 'Click a building, flag or road to demolish.',
      site: 'Construction site', active: 'Active', builder: 'Builder', worker: 'Worker', present: 'present', coming: 'on the way', missing: 'missing (needs a drone)', progress: 'Progress', needs: 'Materials',
      inputs: 'Input', output: 'Output', status: 'Status', working: 'Working', waitIn: 'Waiting for input', depleted: 'Resources depleted', pausedS: 'Paused', flagFull: 'Flag full',
      garrison: 'Garrison', incoming: 'incoming', data: 'Data', radius: 'Radius', stock: 'Stock', freeBots: 'Free drones', robotsLv: 'Robots (levels)',
      pause: 'Pause', resume: 'Resume', destroy: 'Demolish', attack: 'Attack', attackers: 'Available attackers', attackSend: 'Send {0} robots', noAttackers: 'No robots in range (16 tiles). Build military buildings closer.',
      owner: 'Owner', enemy: 'Enemy', goodsHere: 'Goods on flag', none: 'none', roadFrom: 'Road from here', delFlag: 'Remove flag', delRoad: 'Remove road', length: 'Length', carrier: 'Transport drone', yes: 'yes', no: 'no',
      menu: 'Menu', resumeG: 'Back to game', pauseG: 'Pause / resume', sound: 'Sound', music: 'Music', effects: 'Effects', volume: 'Volume', surrender: 'Surrender', leaveG: 'Leave game', confirmSurrender: 'Really surrender?',
      over: 'Game over', winner: 'Winner: {0}', youWin: 'VICTORY!', youLose: 'Defeat', draw: 'Draw', backLobby: 'Back to menu', spectate: 'Keep watching',
      thName: 'Player', thLand: 'Max land', thBuilt: 'Buildings', thProd: 'Produced', thKills: 'Kills', thLoss: 'Losses', thConq: 'Conquests', thGames: 'Games', thWins: 'Wins',
      ev_occupied: 'Garrison occupied a building', ev_built: 'Completed: {0}', ev_underattack: 'You are under attack!', ev_lost: 'Military building lost!', ev_conquered: 'Enemy building captured!', ev_hqlost: 'Your headquarters was destroyed!', ev_hqdestroyed: 'You destroyed an enemy headquarters!', ev_eliminated: '{0} has been eliminated',
      err_territory: 'Outside your territory', err_occupied: 'Tile occupied', err_terrain: 'Unsuitable terrain', err_needmineral: 'Needs a mountain with the right deposit', err_flagspace: 'No room for a flag (flags cannot touch)', err_crowded: 'Too close to another building', err_needwater: 'Needs water within 2 tiles', err_bounds: 'Outside the map', err_path: 'Invalid route', err_start: 'Roads must start at your flag', err_end: 'Invalid road end', err_blocked: 'Road blocked', err_target: 'Invalid target', err_nosoldiers: 'No robots in range', err_dead: 'You have been eliminated', err_full: 'Room is full', err_noroom: 'Room does not exist', err_busy: 'Server is full, try again shortly',
      kicked: 'You were removed from the room', spectator: 'Spectator mode', solo: 'Solo game', reconnected: 'Connection restored',
      noBoard: 'No results yet. Play your first online game!',
      goals: 'Objectives', g1: 'Build a Biomass harvester', g2: 'Build a Silicate quarry', g3: 'Build a Polymer refinery', g4: 'Expand with an Outpost', g5: 'Ore mine + Alloy smelter', g6: 'Crystal mine + AI chip fab', g7: 'Run an AI robot foundry', g8: 'Capture an enemy building', g9: 'Eliminate all rivals',
      noRoadAuto: 'Could not auto-route a road. Connect the building manually (R).', notConn: 'Not connected to a warehouse by road!', connectBtn: 'Connect by road',
    },
  };
  let LANG = localStorage.getItem('nx_lang') || ((navigator.language || 'pl').startsWith('pl') ? 'pl' : 'en');
  { const ql = new URLSearchParams(location.search).get('lang'); if (ql === 'pl' || ql === 'en') { LANG = ql; localStorage.setItem('nx_lang', ql); } }
  const t = (k, ...a) => { let s = (I18N[LANG][k] ?? I18N.en[k] ?? k); a.forEach((v, i) => { s = s.replace('{' + i + '}', v); }); return s; };
  const bname = (type) => B[type][LANG] || B[type].en;
  const gname = (g) => GOODS[g][LANG] || GOODS[g].en;
  function applyLang() {
    document.documentElement.lang = LANG;
    $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    $('#btn-lang').textContent = LANG === 'pl' ? 'English' : 'Polski';
    syncMusicBtns();
  // every button gets a soft click; specialised sounds above play on top (rate limited, so no doubling)
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button.btn, .gtab, .tab')) A.fx('click'); }, true);
    document.title = 'NEXARA: ' + t('subtitle');
    $('#game-chat-in').placeholder = LANG === 'pl' ? 'Enter = czat' : 'Enter = chat';
    if (S.W) { renderBuildList(); updateHUD(); }
  }

  // ---------------- state ----------------
  const S = {
    W: 0, H: 0, terrain: null, mineral: null, tree: null, owner: null, players: [], me: -1,
    buildings: new Map(), flags: new Map(), roads: new Map(), units: new Map(), duels: [],
    bAt: null, fAt: null, rAt: null, priv: null, pl: [], tick: 0, snapT: 0, snapInt: 200, solo: false,
  };
  const ui = { mode: null, buildType: null, roadStart: null, roadPreview: null, roadOk: false, hover: null, sel: null, validTiles: null, pings: [], cat: 'basic', attackN: 0, ghost: null };
  let renderer = null;
  let room = null;
  let myId = null;
  let token = localStorage.getItem('nx_token');
  let ws = null, wsReady = false, reconnectTimer = null;
  let inGame = false, gameOverShown = false;
  let qseq = 1; const pending = new Map();

  // ---------------- audio (engine in audio.js) ----------------
  const A = window.NXAudio;
  const TSZ = 32;
  const wpos = (tx, ty) => (tx === undefined ? [] : [tx * TSZ + TSZ / 2, ty * TSZ + TSZ / 2]);
  const sfx = {
    click: () => A.fx('click'), hover: () => A.fx('hover'), select: () => A.fx('select'), err: () => A.fx('err'),
    place: (x, y) => A.fx('place', ...wpos(x, y)), road: (x, y) => A.fx('road', ...wpos(x, y)), flag: (x, y) => A.fx('flag', ...wpos(x, y)),
    demolish: (x, y) => A.fx('demolish', ...wpos(x, y)), build: (x, y) => A.fx('chime', ...wpos(x, y)),
    alarm: (x, y) => { A.fx('alarm', ...wpos(x, y)); A.combat(); }, chat: () => A.fx('chat'), win: () => A.fx('win'),
  };
  A.onTrack((tr) => {
    const el = document.getElementById('nowplaying'); if (!el || !inGame) return;
    el.textContent = '♪ ' + tr.title; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  });
  function musicLabel() { return '♪ ' + t('music') + ': ' + (window.NXAudio.state.music ? 'ON' : 'OFF'); }
  function toggleMusic() { A.setMusic(!A.state.music); syncMusicBtns(); }
  function syncMusicBtns() {
    const hb = $('#btn-music'); if (hb) { hb.classList.toggle('off', !window.NXAudio.state.music); hb.title = musicLabel() + ' (M)'; }
    const mb = $('#btn-music-menu'); if (mb) mb.textContent = musicLabel();
  }

  // ---------------- toasts & screens ----------------
  function toast(msg, cls) {
    const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3200);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  }
  function show(id) { $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id)); if (id !== 'scr-game') { A.setMood('menu'); A.muffle(false); } }
  function modal(html) { $('#modal-body').innerHTML = html; $('#modal').classList.remove('hidden'); if (inGame) A.muffle(true); }
  function closeModal() { $('#modal').classList.add('hidden'); A.muffle(!$('#pausedbanner').classList.contains('hidden') && inGame); }
  $('#modal-x').onclick = closeModal;
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

  // ---------------- networking ----------------
  function connect() {
    $('#conn-state').textContent = t('connecting');
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    ws.onopen = () => {
      wsReady = true;
      $('#conn-state').textContent = t('connected');
      send({ t: 'hello', name: getNick(), token });
    };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onMsg(m); };
    ws.onclose = () => {
      wsReady = false;
      $('#conn-state').textContent = t('disconnected');
      if (inGame) toast(t('disconnected'), 'bad');
      clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connect, 2000);
    };
  }
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  function cmd(c, cb) { const q = qseq++; if (cb) pending.set(q, cb); send({ t: 'cmd', c, q }); }
  function getNick() { const n = ($('#nick').value || '').trim(); return n || 'Kolonista' + Math.floor(Math.random() * 900 + 100); }

  let wasConnected = false;
  function onMsg(m) {
    switch (m.t) {
      case 'welcome':
        myId = m.id; token = m.token; localStorage.setItem('nx_token', token);
        if (wasConnected && inGame) toast(t('reconnected'), 'good');
        wasConnected = true;
        { const q = new URLSearchParams(location.search).get('room'); if (q && !room) { send({ t: 'join', id: q }); history.replaceState(null, '', location.pathname); } }
        break;
      case 'rooms': renderRooms(m.rooms); break;
      case 'room':
        room = m.room;
        if (room.state === 'lobby') { inGame = false; show('scr-room'); renderRoom(); }
        else if (inGame) renderPlayers();
        break;
      case 'start': startGame(m); break;
      case 'snap': applySnap(m); break;
      case 'over': showOver(m); break;
      case 'chat': addChat(m.msg, inGame ? 'game' : 'room'); if (m.msg && m.msg.from !== getNick()) sfx.chat(); break;
      case 'gchat': if (!m.add) $('#gchat').innerHTML = ''; m.list.forEach((x) => addChat(x, 'global')); break;
      case 'res': {
        const cb = pending.get(m.q); pending.delete(m.q);
        if (m.res && !m.res.ok && m.res.err && !(cb && cb.silent)) { toast(t('err_' + m.res.err), 'bad'); sfx.err(); }
        if (cb && typeof cb === 'function') cb(m.res);
        break;
      }
      case 'paused': $('#pausedbanner').classList.toggle('hidden', !m.v); A.muffle(!!m.v); break;
      case 'kicked': toast(t('kicked'), 'bad'); room = null; show('scr-lobby'); break;
      case 'error': toast(t('err_' + m.m), 'bad'); break;
    }
  }

  // ---------------- menu / lobby ----------------
  $('#nick').value = localStorage.getItem('nx_nick') || '';
  $('#nick').addEventListener('change', () => { localStorage.setItem('nx_nick', $('#nick').value.trim()); send({ t: 'hello', name: getNick(), token }); });
  $('#btn-lang').onclick = () => { LANG = LANG === 'pl' ? 'en' : 'pl'; localStorage.setItem('nx_lang', LANG); applyLang(); };
  $('#btn-quick').onclick = () => { saveNick(); send({ t: 'quick', ais: +$('#q-ais').value, difficulty: $('#q-diff').value }); };
  $('#btn-online').onclick = () => { saveNick(); show('scr-lobby'); $('#lobby-me').textContent = getNick(); send({ t: 'rooms' }); };
  $('#lobby-back').onclick = () => show('scr-menu');
  $('#btn-create').onclick = () => send({ t: 'create', name: $('#c-name').value, max: +$('#c-max').value });
  $('#room-leave').onclick = () => { send({ t: 'leave' }); room = null; show('scr-lobby'); };
  $('#btn-addai').onclick = () => send({ t: 'addai', difficulty: $('#ai-diff').value });
  $('#btn-start').onclick = () => send({ t: 'start' });
  $('#room-speed').onchange = () => send({ t: 'settings', speed: +$('#room-speed').value });
  $('#room-invite').onclick = () => {
    const url = location.origin + location.pathname + '?room=' + (room ? room.id : '');
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast(t('copied'), 'good')).catch(() => prompt('URL', url));
  };
  $('#btn-help').onclick = showHelp;
  $('#btn-board').onclick = showBoard;
  $('#gchat-form').onsubmit = (e) => { e.preventDefault(); const v = $('#gchat-in').value.trim(); if (v) send({ t: 'chat', text: v }); $('#gchat-in').value = ''; };
  $('#rchat-form').onsubmit = (e) => { e.preventDefault(); const v = $('#rchat-in').value.trim(); if (v) send({ t: 'chat', text: v }); $('#rchat-in').value = ''; };
  function saveNick() { localStorage.setItem('nx_nick', $('#nick').value.trim()); send({ t: 'hello', name: getNick(), token }); }

  function renderRooms(list) {
    const el = $('#room-list');
    if (!list.length) { el.innerHTML = `<p class="muted">${esc(t('noRooms'))}</p>`; return; }
    el.innerHTML = list.map((r) => `<div class="room"><div><div class="name">${esc(r.name)}</div><div class="meta">${r.slots.length}/${r.max} · ${esc(t(r.state + 'State'))} · ${r.speed}× · ${r.slots.map((s) => esc(s.name)).join(', ')}</div></div><span class="spacer"></span>
      <button class="btn" data-join="${esc(r.id)}">${esc(r.state === 'lobby' && r.slots.length < r.max ? t('join') : t('watch'))}</button></div>`).join('');
    el.querySelectorAll('[data-join]').forEach((b) => { b.onclick = () => send({ t: 'join', id: b.dataset.join }); });
  }

  function renderRoom() {
    if (!room) return;
    $('#room-title').textContent = room.name;
    const isHost = room.host === myId;
    $('#slots').innerHTML = room.slots.map((s, i) => `<div class="slot"><span class="dot" style="background:${s.color};color:${s.color}"></span>
      <b>${esc(s.name)}</b>${s.type === 'ai' ? `<span class="tag">${esc(t('ai'))} · ${esc(t(s.difficulty))}</span>` : ''}${s.cid === room.host ? `<span class="tag">${esc(t('host'))}</span>` : ''}${s.cid === myId ? `<span class="tag">${esc(t('you'))}</span>` : ''}
      ${s.type === 'human' && !s.online ? '<span class="tag">offline</span>' : ''}<span class="spacer"></span>
      ${isHost && s.cid !== myId ? `<button class="btn small danger" data-kick="${i}">${esc(t('kick'))}</button>` : ''}</div>`).join('');
    $$('[data-kick]').forEach((b) => { b.onclick = () => send({ t: 'kick', i: +b.dataset.kick }); });
    $('#host-tools').classList.toggle('hidden', !isHost);
    $('#room-wait').classList.toggle('hidden', isHost);
    $('#btn-start').disabled = room.slots.length < 2;
    $('#btn-addai').disabled = room.slots.length >= room.max;
    $('#room-speed').value = String(room.speed);
    const mine = room.slots.find((s) => s.cid === myId);
    $('#colors').innerHTML = D.PLAYER_COLORS.map((c) => `<button style="background:${c}" class="${mine && mine.color === c ? 'sel' : ''}" data-col="${c}" aria-label="${c}"></button>`).join('');
    $$('[data-col]').forEach((b) => { b.onclick = () => send({ t: 'color', color: b.dataset.col }); });
  }

  function addChat(msg, where) {
    const line = `<div class="m"><b style="color:${esc(msg.color || '#9fd8ff')}">${esc(msg.from)}:</b>${esc(msg.text)}</div>`;
    if (where === 'global') { $('#gchat').insertAdjacentHTML('beforeend', line); $('#gchat').scrollTop = 1e6; }
    else if (where === 'room') { $('#rchat').insertAdjacentHTML('beforeend', line); $('#rchat').scrollTop = 1e6; }
    else { logEvent(`${msg.from}: ${msg.text}`, 'chat'); }
  }

  function showHelp() {
    const chain = (arr) => `<div class="chain">${arr.map((x) => (x === '→' || x === '+' ? `<span>${x}</span>` : `<span class="n">${esc(x)}</span>`)).join('')}</div>`;
    const pl = LANG === 'pl';
    modal(`<h2>${esc(t('howto'))}</h2><div class="help">
      <p>${pl ? 'NEXARA to ekonomiczna strategia czasu rzeczywistego w duchu klasycznych The Settlers. Nie sterujesz jednostkami bezpośrednio: budujesz sieć dróg, a autonomiczne drony same transportują towary między budynkami.' : 'NEXARA is a real-time economic strategy game in the spirit of classic The Settlers. You do not steer units directly: you build a road network and autonomous drones move goods between buildings on their own.'}</p>
      <h4>${pl ? '1. Drogi i flagi' : '1. Roads and flags'}</h4>
      <p>${pl ? 'Każdy budynek ma flagę przed wejściem. Połącz ją drogą z kwaterą główną (narzędzie Droga lub automatyczne drogi). Na każdym odcinku między flagami pracuje jeden dron transportowy. Więcej flag = więcej dronów = większa przepustowość.' : 'Every building has a flag at its entrance. Connect it to your headquarters with a road (Road tool or auto-roads). Each segment between two flags gets one transport drone. More flags = more drones = more throughput.'}</p>
      <h4>${pl ? '2. Łańcuchy produkcji' : '2. Production chains'}</h4>
      ${chain([bname('harvester'), '→', gname('biomass'), '→', bname('refinery'), '→', gname('polymer')])}
      ${chain([bname('quarry'), '→', gname('silicate')])}
      ${chain([bname('solar'), '→', gname('energy')])}${chain([bname('pump'), '→', gname('water'), '→', bname('fusion'), '→', '2× ' + gname('energy')])}
      ${chain([bname('oremine'), '+', gname('energy'), '→', gname('ore'), '→', bname('smelter'), '→', gname('alloy')])}
      ${chain([bname('crystalmine'), '+', gname('energy'), '→', gname('crystal'), '→', bname('chipfab'), '→', gname('chip')])}
      ${chain([gname('alloy'), '+', gname('chip'), '→', bname('robotfab'), '→', gname('robot')])}
      ${chain([gname('alloy'), '+', gname('polymer'), '→', bname('dronefab'), '→', gname('bot')])}
      ${chain([gname('chip'), '+', gname('energy'), '→', bname('datacenter'), '→', gname('data'), '→', pl ? 'awans robotów' : 'robot upgrades'])}
      <p>${pl ? 'Polimer i krzemian to materiały budowlane. Kopalnie stawiasz tylko na górach z odpowiednim złożem (pomarańczowe = ruda, fioletowe = kryształ). Siewnik sadzi nowe drzewa biomasy, a kamieniołom po wyczerpaniu skał wydobywa krzemian z gór.' : 'Polymer and silicate are construction materials. Mines go only on mountains with the right deposit (orange = ore, violet = crystal). The seeder replants biomass trees; when rocks run out the quarry cuts silicate from mountains.'}</p>
      <h4>${pl ? '3. Drony robocze' : '3. Worker drones'}</h4>
      <p>${pl ? 'Każdy budynek produkcyjny, budowa i odcinek drogi potrzebuje drona roboczego z magazynu. Kwatera główna powoli klonuje nowe drony, Fabryka dronów produkuje je szybko.' : 'Every production building, construction site and road segment needs a worker drone from a warehouse. The headquarters slowly clones new drones; the Drone factory produces them quickly.'}</p>
      <h4>${pl ? '4. Terytorium i walka' : '4. Territory and combat'}</h4>
      <p>${pl ? 'Budynki wojskowe (Posterunek, Bastion, Twierdza) po obsadzeniu przez roboty bojowe poszerzają terytorium. Zaznacz wrogi budynek wojskowy i kliknij Atakuj: roboty z twoich budynków w promieniu 16 pól ruszą do szturmu. Pojedynki rozstrzyga poziom robotów (0-4), podnoszony przez Pakiety danych. Zdobyty budynek przejmuje teren, a wrogie budynki na nim płoną. Zniszczenie kwatery głównej i wszystkich budynków wojskowych eliminuje gracza.' : 'Military buildings (Outpost, Bastion, Fortress) expand territory once garrisoned by combat robots. Select an enemy military building and click Attack: robots from your buildings within 16 tiles will storm it. Duels depend on robot level (0-4), raised with Data packs. A captured building takes over the land and enemy buildings on it burn. Losing your headquarters and all military buildings eliminates you.'}</p>
      <h4>${pl ? 'Sterowanie' : 'Controls'}</h4>
      <ul><li>${pl ? 'Przeciągnij mapę myszą lub WASD/strzałki, kółko = zoom, Spacja = kwatera główna' : 'Drag the map or use WASD/arrows, wheel = zoom, Space = headquarters'}</li>
      <li>R = ${esc(t('road'))}, F = ${esc(t('flag'))}, X = ${esc(t('demolish'))}, Esc = ${pl ? 'anuluj' : 'cancel'}, Enter = ${esc(t('chat'))}</li>
      <li>${pl ? 'Shift + klik przy budowie = stawiaj kilka budynków tego samego typu' : 'Shift + click while building = place several of the same type'}</li></ul>
    </div>`);
  }

  function showBoard() {
    fetch('/api/leaderboard').then((r) => r.json()).then((list) => {
      modal(`<h2>${esc(t('leaderboard'))}</h2>` + (list.length ? `<table><tr><th>#</th><th>${esc(t('thName'))}</th><th>${esc(t('thWins'))}</th><th>${esc(t('thGames'))}</th><th>${esc(t('thKills'))}</th><th>${esc(t('thConq'))}</th></tr>
      ${list.map((e, i) => `<tr><td>${i + 1}</td><td>${esc(e.display || e.name)}</td><td>${e.wins}</td><td>${e.games}</td><td>${e.kills}</td><td>${e.conquered}</td></tr>`).join('')}</table>` : `<p class="muted">${esc(t('noBoard'))}</p>`));
    }).catch(() => toast('Error', 'bad'));
  }

  // ---------------- game init ----------------
  function startGame(m) {
    const st = m.static;
    S.W = st.W; S.H = st.H; S.me = m.me; S.solo = m.solo;
    S.terrain = Uint8Array.from(st.terrain, (c) => +c);
    S.mineral = Uint8Array.from(st.mineral, (c) => +c);
    S.tree = Uint8Array.from(st.tree, (c) => +c);
    S.owner = new Int8Array(S.W * S.H).fill(-1);
    S.players = st.players;
    S.buildings.clear(); S.flags.clear(); S.roads.clear(); S.units.clear(); S.duels = []; S.priv = null;
    S.bAt = new Int32Array(S.W * S.H); S.fAt = new Int32Array(S.W * S.H); S.rAt = new Int32Array(S.W * S.H);
    room = m.room;
    inGame = true; gameOverShown = false;
    show('scr-game');
    closeModal();
    $('#log').innerHTML = '';
    $('#pausedbanner').classList.add('hidden');
    if (!renderer) renderer = new window.Renderer($('#view'), $('#minimap'), S);
    renderer.resize();
    renderer.init();
    renderer.onFx = (k, x, y) => A.fx(k, x, y);
    A.setView(() => ({ x: renderer.cam.x, y: renderer.cam.y, z: renderer.cam.z, w: renderer.cv.clientWidth, h: renderer.cv.clientHeight }));
    A.setMood('calm');
    renderer.cam.z = window.innerWidth < 700 ? 0.8 : 1.1;
    S.firstSnap = true;
    setMode(null); ui.sel = null; renderSel();
    renderBuildList(); renderPlayers();
    $('#buildpanel').classList.toggle('hidden', S.me < 0);
    $('#bp-toggle').classList.toggle('hidden', S.me < 0);
    collapseBP();
    if (S.me < 0) toast(t('spectator'));
  }

  function applySnap(m) {
    if (!inGame) return;
    const now = performance.now();
    if (S.snapT) S.snapInt = Math.max(60, Math.min(500, S.snapInt * 0.7 + (now - S.snapT) * 0.3));
    S.snapT = now; S.tick = m.tick;
    S.buildings.clear(); S.bAt.fill(0);
    for (const a of m.b) { const b = { id: a[0], type: a[1], owner: a[2], x: a[3], y: a[4], active: a[5], prog: a[6], gar: a[7], worker: a[8], paused: a[9] }; S.buildings.set(b.id, b); S.bAt[b.y * S.W + b.x] = b.id; }
    S.flags.clear(); S.fAt.fill(0);
    for (const a of m.f) { S.flags.set(a[0], { id: a[0], owner: a[1], t: a[2], goods: a[3] }); S.fAt[a[2]] = a[0]; }
    const nu = new Map();
    for (const a of m.u) {
      const prev = S.units.get(a[0]);
      const x = a[3] / 20, y = a[4] / 20;
      const u = { id: a[0], k: a[1], owner: a[2], x, y, px: prev ? prev.x : x, py: prev ? prev.y : y, carry: a[5], level: a[6], fight: a[7] };
      if (prev && Math.hypot(prev.x - x, prev.y - y) > 3) { u.px = x; u.py = y; }
      nu.set(u.id, u);
    }
    S.units = nu;
    S.duels = m.d.map((a) => ({ x: a[0], y: a[1], def: a[2], att: a[3], hit: a[4], dhp: a[5], ahp: a[6] }));
    if (S.me >= 0 && S.duels.some((d) => d.def === S.me || d.att === S.me)) A.combat();
    S.pl = m.pl;
    if (m.r) {
      S.roads.clear(); S.rAt.fill(0);
      for (const a of m.r) { const r = { id: a[0], owner: a[1], a: a[2], b: a[3], path: a[4], hasCarrier: a[5] }; S.roads.set(r.id, r); for (let i = 1; i < r.path.length - 1; i++) S.rAt[r.path[i]] = r.id; }
    }
    if (m.own) { for (let i = 0; i < m.own.length; i++) S.owner[i] = m.own[i] === '.' ? -1 : +m.own[i]; renderer.drawOwner(); }
    if (m.td) for (const [tt, ter, st] of m.td) { S.terrain[tt] = ter; S.tree[tt] = ter === T.TREE ? st : 0; renderer.drawTile(tt); }
    if (m.priv) {
      S.priv = m.priv;
      for (const e of m.priv.ev) handleEvent(e);
    }
    if (S.firstSnap) {
      S.firstSnap = false;
      const hq = [...S.buildings.values()].find((b) => b.type === 'hq' && b.owner === S.me) || [...S.buildings.values()].find((b) => b.type === 'hq');
      if (hq) renderer.centerOn(hq.x, hq.y);
    }
    if (ui.mode === 'build') computeValid();
    updateHUD();
    if (ui.sel) renderSel();
  }

  function handleEvent(e) {
    const [kind, arg] = e.m.split(':');
    let msg = '', cls = '';
    switch (kind) {
      case 'built': msg = t('ev_built', bname(arg)); cls = 'good'; sfx.build(e.x, e.y); break;
      case 'occupied': msg = t('ev_occupied'); cls = 'good'; break;
      case 'underattack': msg = t('ev_underattack'); cls = 'bad'; sfx.alarm(e.x, e.y); toast(msg, 'bad'); ui.pings.push({ x: e.x, y: e.y, t: performance.now(), color: '#ff4d4d' }); break;
      case 'lost': msg = t('ev_lost'); cls = 'bad'; sfx.alarm(e.x, e.y); toast(msg, 'bad'); break;
      case 'conquered': msg = t('ev_conquered'); cls = 'good'; A.combat(); toast(msg, 'good'); break;
      case 'hqlost': msg = t('ev_hqlost'); cls = 'bad'; sfx.alarm(e.x, e.y); toast(msg, 'bad'); break;
      case 'hqdestroyed': msg = t('ev_hqdestroyed'); cls = 'good'; sfx.win(); A.combat(); toast(msg, 'good'); break;
      case 'eliminated': { const p = S.players[+arg]; msg = t('ev_eliminated', p ? p.name : '?'); cls = +arg === S.me ? 'bad' : 'good'; toast(msg, cls); break; }
      default: return;
    }
    logEvent(msg, cls, e.x, e.y);
  }

  function logEvent(msg, cls, x, y) {
    const el = document.createElement('div');
    el.className = 'e ' + (cls || '');
    const mm = Math.floor(S.tick / 600), ss = Math.floor((S.tick % 600) / 10);
    el.textContent = `[${mm}:${String(ss).padStart(2, '0')}] ${msg}`;
    if (x !== undefined && (x || y)) el.onclick = () => renderer.centerOn(x, y);
    const log = $('#log'); log.appendChild(el);
    while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = 1e6;
  }

  // ---------------- client-side rule mirror ----------------
  const inb = (x, y) => x >= 0 && y >= 0 && x < S.W && y < S.H;
  function canFlag(tt, allowRoad) {
    if (S.owner[tt] !== S.me) return false;
    const ter = S.terrain[tt];
    if (ter === T.WATER || ter === T.TREE || ter === T.ROCK) return false;
    if (S.bAt[tt] || S.fAt[tt]) return false;
    if (S.rAt[tt] && !allowRoad) return false;
    if (S.rAt[tt]) { const r = S.roads.get(S.rAt[tt]); if (!r || r.owner !== S.me) return false; }
    const x = tt % S.W, y = (tt / S.W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if ((dx || dy) && inb(x + dx, y + dy) && S.fAt[(y + dy) * S.W + x + dx]) return false; }
    return true;
  }
  function roadFree(tt) {
    if (S.owner[tt] !== S.me) return false;
    const ter = S.terrain[tt];
    if (ter === T.WATER || ter === T.TREE || ter === T.ROCK) return false;
    return !S.bAt[tt] && !S.fAt[tt] && !S.rAt[tt];
  }
  function canBuild(type, x, y) {
    const def = B[type];
    if (!inb(x, y) || !inb(x, y + 1) || y + 1 >= S.H - 1) return false;
    const tt = y * S.W + x, ft = (y + 1) * S.W + x;
    if (S.owner[tt] !== S.me || S.owner[ft] !== S.me) return false;
    if (S.bAt[tt] || S.fAt[tt] || S.rAt[tt]) return false;
    const ter = S.terrain[tt];
    if (def.mine) { if (ter !== T.MOUNT || S.mineral[tt] !== def.mine) return false; } else if (ter !== T.GRASS) return false;
    if (S.bAt[ft]) return false;
    const fter = S.terrain[ft];
    if (fter === T.WATER || fter === T.TREE || fter === T.ROCK) return false;
    if (S.fAt[ft]) { const f = S.flags.get(S.fAt[ft]); if (!f || f.owner !== S.me) return false; }
    else if (!canFlag(ft, true)) return false;
    for (const dx of [-1, 1]) if (inb(x + dx, y) && S.bAt[y * S.W + x + dx]) return false;
    if (def.near === 'water') {
      let ok = false;
      for (let dy = -2; dy <= 2 && !ok; dy++) for (let dx = -2; dx <= 2; dx++) if (inb(x + dx, y + dy) && S.terrain[(y + dy) * S.W + x + dx] === T.WATER) { ok = true; break; }
      if (!ok) return false;
    }
    return true;
  }
  function flagHasBuilding(f) { const x = f.t % S.W, y = ((f.t / S.W) | 0) - 1; return y >= 0 && S.bAt[y * S.W + x] !== 0; }
  function computeValid() {
    if (ui.mode !== 'build' || S.me < 0) { ui.validTiles = null; return; }
    const out = [];
    for (let y = 1; y < S.H - 2; y++) for (let x = 1; x < S.W - 1; x++) if (S.owner[y * S.W + x] === S.me && canBuild(ui.buildType, x, y)) out.push(y * S.W + x);
    ui.validTiles = out;
  }
  function bfsRoad(start, isGoal, maxLen) {
    const N = S.W * S.H, prev = new Int32Array(N).fill(-1);
    const q = [start]; prev[start] = start;
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi]; const x = c % S.W, y = (c / S.W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
        const n = ny * S.W + nx; if (prev[n] !== -1) continue;
        if (isGoal(n)) { prev[n] = c; const path = [n]; let k = n; while (k !== start) { k = prev[k]; path.push(k); } path.reverse(); return path.length <= (maxLen || 120) ? path : null; }
        if (!roadFree(n)) continue;
        prev[n] = c; q.push(n);
      }
    }
    return null;
  }
  function connectedFlag(fid) { const f = S.flags.get(fid); if (!f || f.owner !== S.me) return false; if (flagHasBuilding(f)) { const b = S.buildings.get(S.bAt[f.t - S.W]); if (b && b.type === 'hq') return true; } return S.roads.size && [...S.roads.values()].some((r) => r.a === fid || r.b === fid); }

  // ---------------- modes ----------------
  function setMode(mode, type) {
    ui.mode = mode; ui.buildType = type || null; ui.roadStart = null; ui.roadPreview = null; ui.ghost = mode === 'build' ? type : null;
    ui.ghostRadius = mode === 'build' && B[type].radius ? B[type].radius : 0;
    $$('.tool').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $$('.bbtn').forEach((b) => b.classList.toggle('active', mode === 'build' && b.dataset.type === type));
    computeValid();
    const hint = $('#modehint');
    if (!mode) hint.classList.add('hidden');
    else {
      hint.classList.remove('hidden');
      hint.textContent = mode === 'build' ? t('hintBuild', bname(type)) : mode === 'road' ? t('hintRoad') : mode === 'flag' ? t('hintFlag') : t('hintDemolish');
    }
  }
  const narrow = () => window.innerWidth <= 900;
  const collapseBP = () => { if (narrow()) $('#buildpanel').classList.add('collapsed'); };
  $('#bp-toggle').onclick = () => $('#buildpanel').classList.toggle('collapsed');
  $$('.tool').forEach((b) => { b.onclick = () => { sfx.click(); setMode(ui.mode === b.dataset.mode ? null : b.dataset.mode); if (ui.mode) collapseBP(); }; });
  $$('.tab').forEach((b) => { b.onclick = () => { ui.cat = b.dataset.cat; $$('.tab').forEach((x) => x.classList.toggle('active', x === b)); renderBuildList(); }; });

  function iconSVG(type) {
    if (!renderer) return '';
    const c = document.createElement('canvas'); c.width = 60; c.height = 60;
    const ctx = c.getContext('2d');
    ctx.scale(1.5, 1.5);
    renderer.glyph(ctx, { type, id: 1 }, 20, 20, 34, S.players[S.me] ? S.players[S.me].color : '#00e5ff', 0);
    return c.toDataURL();
  }
  const iconCache = {};
  window.addEventListener('nx-sprites', () => { for (const k in iconCache) delete iconCache[k]; if (renderer && S.W) renderBuildList(); });
  function renderBuildList() {
    const el = $('#blist');
    const tot = S.priv ? S.priv.tot.stock : {};
    el.innerHTML = Object.entries(B).filter(([k, d]) => d.buildable !== false && d.cat === ui.cat).map(([k, d]) => {
      if (!iconCache[k]) iconCache[k] = iconSVG(k);
      let afford = true;
      const cost = Object.entries(d.cost).map(([g, n]) => { const ok = (tot[g] || 0) >= n; if (!ok) afford = false; return `<span class="${ok ? '' : 'no'}"><span class="gd"><i style="background:${GOODS[g].color}"></i>${n}</span></span>`; }).join('');
      return `<button class="bbtn ${afford ? '' : 'cant'} ${ui.mode === 'build' && ui.buildType === k ? 'active' : ''}" data-type="${k}" title="${esc(d.desc ? d.desc[LANG] : '')}">
        <img class="ic" src="${iconCache[k]}" alt=""><span><div class="nm">${esc(bname(k))}</div><div class="cost">${cost}</div></span></button>`;
    }).join('');
    el.querySelectorAll('.bbtn').forEach((b) => { b.onmouseenter = () => sfx.hover(); });
    el.querySelectorAll('.bbtn').forEach((b) => { b.onclick = () => { sfx.click(); setMode(ui.mode === 'build' && ui.buildType === b.dataset.type ? null : 'build', b.dataset.type); if (ui.mode) collapseBP(); }; });
  }

  // ---------------- HUD ----------------
  let lastBL = 0;
  function updateHUD() {
    if (!S.priv) { renderPlayers(); return; }
    const tot = S.priv.tot;
    const keys = ['polymer', 'silicate', 'biomass', 'energy', 'water', 'ore', 'crystal', 'alloy', 'chip', 'data'];
    $('#res').innerHTML = keys.map((g) => `<span class="r ${tot.stock[g] < 3 && (g === 'polymer' || g === 'silicate') ? 'low' : ''}" title="${esc(gname(g))}"><i style="background:${GOODS[g].color};color:${GOODS[g].color}"></i>${tot.stock[g]}</span>`).join('');
    const mm = Math.floor(S.tick / 600), ss = Math.floor((S.tick % 600) / 10);
    const land = S.pl[S.me] ? S.pl[S.me][1] : 0;
    $('#stats').innerHTML = `<span class="r" title="${esc(t('pop'))}">🛸 ${tot.stock.bot}/${tot.population}</span><span class="r" title="${esc(t('robots'))}">🤖 ${tot.robots}</span><span class="r" title="${esc(t('land'))}">⬢ ${land}</span><span class="r" title="${esc(t('time'))}">⏱ ${mm}:${String(ss).padStart(2, '0')}</span>`;
    renderPlayers();
    if (performance.now() - lastBL > 1000) { lastBL = performance.now(); renderBuildList(); renderGoals(); }
  }
  function renderGoals() {
    const el = $('#goals');
    if (S.me < 0 || !S.priv) { el.classList.add('hidden'); return; }
    const have = (tp) => [...S.buildings.values()].some((b) => b.owner === S.me && b.type === tp && b.active);
    const mil = [...S.buildings.values()].some((b) => b.owner === S.me && b.active && (b.type === 'outpost' || b.type === 'bastion' || b.type === 'fortress'));
    const conq = S.pl[S.me] && S.pl[S.me][4] > 0;
    const alive = S.pl.filter((p) => p[0]).length;
    const g = [have('harvester'), have('quarry'), have('refinery'), mil, have('oremine') && have('smelter'), have('crystalmine') && have('chipfab'), have('robotfab'), conq, alive === 1 && S.pl[S.me][0]];
    const items = g.map((d, i) => ({ d, k: 'g' + (i + 1) }));
    const open = items.filter((x) => !x.d);
    if (!open.length) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.style.top = Math.round($('#players').getBoundingClientRect().bottom + 8) + 'px';
    const firstOpen = items.findIndex((x) => !x.d);
    const show = items.slice(Math.max(0, firstOpen - 1), firstOpen + 3);
    el.innerHTML = `<h5>${esc(t('goals'))} ${items.length - open.length}/${items.length}</h5>` + show.map((x) => `<div class="g ${x.d ? 'done' : ''}">${x.d ? '✓' : '○'} ${esc(t(x.k))}</div>`).join('');
  }
  function renderPlayers() {
    if (!S.players.length) return;
    $('#players').innerHTML = S.players.map((p, i) => {
      const st = S.pl[i] || [1, 0];
      const slot = room && room.slots[i];
      const off = slot && slot.type === 'human' && !slot.online;
      return `<div class="p ${st[0] ? '' : 'dead'}"><i style="background:${p.color};box-shadow:0 0 8px ${p.color}"></i><span>${esc(p.name)}${p.ai ? ' <small class="muted">AI</small>' : ''}${i === S.me ? ' <small class="muted">(' + esc(t('you')) + ')</small>' : ''}${off ? ' <small class="muted">offline</small>' : ''}</span><span class="spacer"></span><small class="muted">⬢${st[1]}</small></div>`;
    }).join('');
  }

  function goodsList(obj) { return Object.entries(obj).map(([g, n]) => `<span class="gd"><i style="background:${GOODS[g].color}"></i>${esc(gname(g))}: ${n}</span>`).join('<br>'); }
  function lvlHTML(l) { let s = '<span class="lvl">'; for (let i = 0; i < D.MAX_LEVEL; i++) s += `<i class="${i < l ? 'on' : ''}"></i>`; return s + '</span>'; }

  function attackAvail(target) {
    let n = 0;
    for (const b of S.buildings.values()) {
      if (b.owner !== S.me || !B[b.type].mil || !b.active) continue;
      if (Math.hypot(b.x - target.x, b.y - target.y) > CFG.ATTACK_RANGE) continue;
      n += Math.max(0, b.gar - (b.type === 'hq' ? CFG.HQ_KEEP : 1));
    }
    return n;
  }

  function renderSel() {
    const el = $('#selpanel');
    const sel = ui.sel;
    if (!sel) { el.classList.add('hidden'); return; }
    let h = '';
    if (sel.kind === 'b') {
      const b = S.buildings.get(sel.id);
      if (!b) { ui.sel = null; el.classList.add('hidden'); return; }
      const def = B[b.type];
      const own = b.owner === S.me;
      const p = S.players[b.owner];
      h += `<h4>${esc(bname(b.type))}</h4><div class="sub" style="color:${p.color}">${esc(p.name)} · ${esc(b.active ? t('active') : t('site'))}</div>`;
      if (def.desc) h += `<div class="sub">${esc(def.desc[LANG])}</div>`;
      const o = own && S.priv ? S.priv.own[b.id] : null;
      if (!b.active) {
        h += `<div class="bar-prog"><div style="width:${b.prog}%"></div></div>`;
        if (o) {
          h += `<div class="kv"><span>${esc(t('builder'))}</span><span>${esc(o.builder === 1 ? t('present') : o.builder === 2 ? t('coming') : t('missing'))}</span></div>`;
          h += `<div class="kv"><span>${esc(t('needs'))}</span><span>${Object.entries(o.need).map(([g, n]) => `<span class="gd"><i style="background:${GOODS[g].color}"></i>${o.del[g]}/${n}</span>`).join(' ')}</span></div>`;
        }
      } else if (o) {
        if (def.kind === 'eco' || def.kind === 'field') {
          h += `<div class="kv"><span>${esc(t('worker'))}</span><span>${esc(o.wk === 1 ? t('present') : o.wk === 2 ? t('coming') : t('missing'))}</span></div>`;
          if (o.in && Object.keys(o.in).length) h += `<div class="kv"><span>${esc(t('inputs'))}</span><span>${Object.entries(o.in).map(([g, n]) => `<span class="gd"><i style="background:${GOODS[g].color}"></i>${n}/${CFG.INPUT_CAP}</span>`).join(' ')}</span></div>`;
          if (def.out) h += `<div class="kv"><span>${esc(t('output'))}</span><span class="gd"><i style="background:${GOODS[def.out].color}"></i>${def.outN || 1}× ${esc(gname(def.out))}</span></div>`;
          const status = b.paused ? t('pausedS') : o.dep ? t('depleted') : o.wait ? t('waitIn') : t('working');
          h += `<div class="kv"><span>${esc(t('status'))}</span><span>${esc(status)}</span></div>`;
          if (def.time) h += `<div class="bar-prog"><div style="width:${b.prog}%"></div></div>`;
        }
        if (def.kind === 'mil') {
          h += `<div class="kv"><span>${esc(t('garrison'))}</span><span>${o.sold.length}/${def.cap}${o.coming ? ` (+${o.coming} ${esc(t('incoming'))})` : ''}</span></div>`;
          h += `<div>${o.sold.map(lvlHTML).join('')}</div>`;
          h += `<div class="kv"><span>${esc(t('radius'))}</span><span>${def.radius}</span></div>`;
        }
        if (def.kind === 'store') {
          h += `<div class="kv"><span>${esc(t('freeBots'))}</span><span>${o.stock.bot}</span></div>`;
          h += `<div class="kv"><span>${esc(t('robotsLv'))}</span><span>${o.rob.length}</span></div><div>${o.rob.slice(0, 30).map(lvlHTML).join('')}</div>`;
          h += `<div class="grid" style="margin-top:6px">${GOOD_LIST.filter((g) => g !== 'bot' && g !== 'robot').map((g) => `<span class="gd"><i style="background:${GOODS[g].color}"></i>${esc(gname(g))}: ${o.stock[g]}</span>`).join('')}</div>`;
        }
      }
      if (!own && def.mil) {
        h += `<div class="kv"><span>${esc(t('garrison'))}</span><span>${b.gar}</span></div>`;
        if (S.me >= 0 && S.pl[S.me] && S.pl[S.me][0] && b.active) {
          const av = attackAvail(b);
          if (av > 0) {
            if (!ui.attackN || ui.attackN > av) ui.attackN = Math.min(av, Math.max(1, b.gar + 2));
            h += `<div class="kv"><span>${esc(t('attackers'))}</span><span>${av}</span></div>
              <input type="range" id="att-n" min="1" max="${av}" value="${ui.attackN}" style="width:100%">
              <div class="btns"><button class="btn danger" id="att-go">⚔ ${esc(t('attackSend', ui.attackN))}</button></div>`;
          } else h += `<p class="muted">${esc(t('noAttackers'))}</p>`;
        }
      }
      if (o && o.conn === 0) h += `<p style="color:var(--bad)">⚠ ${esc(t('notConn'))}</p>`;
      if (own) {
        h += '<div class="btns">';
        if (o && o.conn === 0) h += `<button class="btn small primary" id="sel-conn">${esc(t('connectBtn'))}</button>`;
        if (b.active && (def.kind === 'eco' || def.kind === 'field')) h += `<button class="btn small" id="sel-pause">${esc(b.paused ? t('resume') : t('pause'))}</button>`;
        if (b.type !== 'hq') h += `<button class="btn small danger" id="sel-del">${esc(t('destroy'))}</button>`;
        h += '</div>';
      }
    } else if (sel.kind === 'f') {
      const f = S.flags.get(sel.id);
      if (!f) { ui.sel = null; el.classList.add('hidden'); return; }
      const cnt = {}; for (const gi of f.goods) cnt[GOOD_LIST[gi]] = (cnt[GOOD_LIST[gi]] || 0) + 1;
      h += `<h4>⚑ ${esc(t('flag'))}</h4><div class="sub" style="color:${S.players[f.owner].color}">${esc(S.players[f.owner].name)}</div>`;
      h += `<div class="kv"><span>${esc(t('goodsHere'))}</span><span>${f.goods.length}/${CFG.FLAG_CAP}</span></div><div>${Object.keys(cnt).length ? goodsList(cnt) : esc(t('none'))}</div>`;
      if (f.owner === S.me) h += `<div class="btns"><button class="btn small" id="sel-road">${esc(t('roadFrom'))}</button>${flagHasBuilding(f) && S.buildings.get(S.bAt[f.t - S.W]).type === 'hq' ? '' : `<button class="btn small danger" id="sel-delf">${esc(t('delFlag'))}</button>`}</div>`;
    } else if (sel.kind === 'r') {
      const r = S.roads.get(sel.id);
      if (!r) { ui.sel = null; el.classList.add('hidden'); return; }
      h += `<h4>⟿ ${esc(t('road'))}</h4><div class="kv"><span>${esc(t('length'))}</span><span>${r.path.length - 1}</span></div><div class="kv"><span>${esc(t('carrier'))}</span><span>${esc(r.hasCarrier ? t('yes') : t('no'))}</span></div>`;
      if (r.owner === S.me) h += `<div class="btns"><button class="btn small danger" id="sel-delr">${esc(t('delRoad'))}</button></div>`;
    }
    // preserve slider interaction: skip rebuild while dragging
    if (el.dataset.dragging === '1') return;
    el.innerHTML = h; el.classList.remove('hidden');
    const q = (id) => el.querySelector(id);
    if (q('#att-n')) {
      q('#att-n').oninput = (e) => { ui.attackN = +e.target.value; q('#att-go').textContent = '⚔ ' + t('attackSend', ui.attackN); };
      q('#att-n').onpointerdown = () => { el.dataset.dragging = '1'; };
      q('#att-n').onpointerup = () => { el.dataset.dragging = '0'; };
      q('#att-go').onclick = () => { cmd({ t: 'attack', target: sel.id, n: ui.attackN }, (res) => { if (res.ok) { toast('⚔ ' + res.sent, 'good'); A.fx('capture'); A.combat(); } }); };
    }
    if (q('#sel-conn')) q('#sel-conn').onclick = () => { const b = S.buildings.get(sel.id); const fid = b && S.fAt[(b.y + 1) * S.W + b.x]; if (fid) cmd({ t: 'connect', flag: fid }, (res) => { if (res.ok) sfx.click(); }); };
    if (q('#sel-pause')) q('#sel-pause').onclick = () => cmd({ t: 'pause', id: sel.id });
    if (q('#sel-del')) q('#sel-del').onclick = () => { const b = S.buildings.get(sel.id); if (b) cmd({ t: 'demolish', tile: b.y * S.W + b.x }); ui.sel = null; renderSel(); };
    if (q('#sel-road')) q('#sel-road').onclick = () => { const f = S.flags.get(sel.id); setMode('road'); ui.roadStart = f.t; $('#modehint').textContent = t('hintRoad2'); };
    if (q('#sel-delf')) q('#sel-delf').onclick = () => { const f = S.flags.get(sel.id); cmd({ t: 'demolish', tile: f.t }); ui.sel = null; renderSel(); };
    if (q('#sel-delr')) q('#sel-delr').onclick = () => { const r = S.roads.get(sel.id); cmd({ t: 'demolish', tile: r.path[1] }); ui.sel = null; renderSel(); };
  }
  document.addEventListener('pointerup', () => { const el = $('#selpanel'); if (el.dataset.dragging === '1') { el.dataset.dragging = '0'; } });

  // ---------------- input ----------------
  const cv = $('#view');
  let drag = null; const keys = new Set();
  const pointers = new Map(); let pinch = null;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: renderer.cam.z }; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, cx: renderer.cam.x, cy: renderer.cam.y, moved: false, button: e.button };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!renderer || !inGame) return;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(0.4, Math.min(2.5, pinch.z * d / pinch.d)));
      return;
    }
    const rect = cv.getBoundingClientRect();
    const [tx, ty] = renderer.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) { renderer.cam.x = drag.cx - dx / renderer.cam.z; renderer.cam.y = drag.cy - dy / renderer.cam.z; renderer.clampCam(); }
    }
    if (!ui.hover || ui.hover[0] !== tx || ui.hover[1] !== ty) { ui.hover = inb(tx, ty) ? [tx, ty] : null; onHoverChange(); }
  });
  cv.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) return;
    const rect = cv.getBoundingClientRect();
    const [tx, ty] = renderer.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
    if (d.button === 2) { if (ui.mode) setMode(null); else { ui.sel = null; renderSel(); } return; }
    if (inb(tx, ty)) onClick(tx, ty, e.shiftKey);
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.max(0.4, Math.min(2.5, renderer.cam.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))));
  }, { passive: false });
  function zoomAt(sx, sy, nz) {
    const c = renderer.cam;
    const wx = c.x + sx / c.z, wy = c.y + sy / c.z;
    c.z = nz; c.x = wx - sx / nz; c.y = wy - sy / nz; renderer.clampCam();
  }
  $('#minimap').addEventListener('pointerdown', (e) => {
    const r = e.target.getBoundingClientRect();
    const mv = (ev) => { renderer.centerOn(((ev.clientX - r.left) / r.width) * S.W, ((ev.clientY - r.top) / r.height) * S.H); };
    mv(e);
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });

  function onHoverChange() {
    if (ui.mode === 'road' && ui.roadStart != null && ui.hover) {
      const target = ui.hover[1] * S.W + ui.hover[0];
      if (target === ui.roadStart) { ui.roadPreview = null; return; }
      const goalOk = (n) => n === target && ((S.fAt[n] && S.flags.get(S.fAt[n]).owner === S.me) || canFlag(n, true));
      const path = bfsRoad(ui.roadStart, goalOk, 120);
      ui.roadPreview = path; ui.roadOk = !!path;
      if (!path) ui.roadPreview = [ui.roadStart, target];
    }
  }

  function onClick(tx, ty, shift) {
    if (S.me < 0 || !inGame) { selectAt(tx, ty); return; }
    const tt = ty * S.W + tx;
    if (ui.mode === 'build') {
      const type = ui.buildType;
      if (!canBuild(type, tx, ty)) { sfx.err(); }
      cmd({ t: 'build', type, x: tx, y: ty, auto: $('#autoroad').checked }, (res) => {
        if (res.ok) { sfx.place(tx, ty); if (res.road === false) toast(t('noRoadAuto'), 'bad'); }
      });
      if (!shift) setMode(null);
      return;
    }
    if (ui.mode === 'road') {
      if (ui.roadStart == null) {
        let ft = -1;
        if (S.fAt[tt] && S.flags.get(S.fAt[tt]).owner === S.me) ft = tt;
        else if (S.bAt[tt]) { const b = S.buildings.get(S.bAt[tt]); if (b.owner === S.me) ft = tt + S.W; }
        if (ft >= 0) { ui.roadStart = ft; $('#modehint').textContent = t('hintRoad2'); sfx.flag(tx, ty); }
        else if (S.rAt[tt] || canFlag(tt, true)) {
          // start a road from a new flag
          cmd({ t: 'flag', tile: tt }, (res) => { if (res.ok) { ui.roadStart = tt; $('#modehint').textContent = t('hintRoad2'); } });
        }
        return;
      }
      if (tt === ui.roadStart) return;
      onHoverChange();
      if (ui.roadPreview && ui.roadOk) {
        const path = ui.roadPreview.slice();
        cmd({ t: 'road', path }, (res) => { if (res.ok) { sfx.road(tx, ty); ui.roadStart = path[path.length - 1]; ui.roadPreview = null; } });
      } else { toast(t('err_blocked'), 'bad'); sfx.err(); }
      return;
    }
    if (ui.mode === 'flag') { cmd({ t: 'flag', tile: tt }, (res) => { if (res.ok) sfx.flag(tx, ty); }); return; }
    if (ui.mode === 'demolish') { cmd({ t: 'demolish', tile: tt }, (res) => { if (res.ok) sfx.demolish(tx, ty); }); return; }
    selectAt(tx, ty);
  }
  function selectAt(tx, ty) {
    const tt = ty * S.W + tx;
    ui.attackN = 0;
    if (S.bAt[tt]) ui.sel = { kind: 'b', id: S.bAt[tt] };
    else if (S.fAt[tt]) ui.sel = { kind: 'f', id: S.fAt[tt] };
    else if (S.rAt[tt]) ui.sel = { kind: 'r', id: S.rAt[tt] };
    else ui.sel = null;
    if (ui.sel) sfx.select();
    renderSel();
  }

  document.addEventListener('keydown', (e) => {
    if (!inGame) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'enter') { e.preventDefault(); $('#game-chat-in').focus(); return; }
    if (k === 'escape') { if (!$('#modal').classList.contains('hidden')) closeModal(); else if (ui.mode) setMode(null); else if (ui.sel) { ui.sel = null; renderSel(); } else showMenu(); return; }
    if (S.me >= 0) {
      if (k === 'r') setMode(ui.mode === 'road' ? null : 'road');
      if (k === 'f') setMode(ui.mode === 'flag' ? null : 'flag');
      if (k === 'x' || k === 'delete') setMode(ui.mode === 'demolish' ? null : 'demolish');
    }
    if (k === ' ') { e.preventDefault(); const hq = [...S.buildings.values()].find((b) => b.type === 'hq' && b.owner === S.me); if (hq) renderer.centerOn(hq.x, hq.y); }
    if (k === 'p' && S.solo) send({ t: 'pause' });
    if (k === 'm') toggleMusic();
    keys.add(k);
  });
  document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  $('#gchat-game').onsubmit = (e) => { e.preventDefault(); const v = $('#game-chat-in').value.trim(); if (v) send({ t: 'chat', text: v }); $('#game-chat-in').value = ''; $('#game-chat-in').blur(); };
  window.addEventListener('resize', () => { if (renderer) { renderer.resize(); renderer.clampCam(); } });

  // ---------------- menus ----------------
  $('#btn-menu').onclick = showMenu;
  $('#btn-music').onclick = () => { toggleMusic(); A.fx('click'); };
  $('#btn-music-menu').onclick = () => { toggleMusic(); A.fx('click'); };
  syncMusicBtns();
  function showMenu() {
    modal(`<h2>${esc(t('menu'))}</h2><div class="menu-actions">
      <button class="btn primary" id="m-resume">${esc(t('resumeG'))}</button>
      ${S.solo ? `<button class="btn" id="m-pause">${esc(t('pauseG'))} (P)</button>` : ''}
      <button class="btn" id="m-help">${esc(t('howto'))}</button>
      <div class="audio-row"><button class="btn" id="m-music">${esc(musicLabel())}</button><input type="range" id="m-mvol" min="0" max="1" step="0.05" value="${A.state.mvol}" aria-label="${esc(t('music'))} ${esc(t('volume'))}"></div>
      <div class="audio-row"><button class="btn" id="m-sound">${esc(t('effects'))}: ${A.state.sfx ? 'ON' : 'OFF'}</button><input type="range" id="m-svol" min="0" max="1" step="0.05" value="${A.state.svol}" aria-label="${esc(t('effects'))} ${esc(t('volume'))}"></div>
      <button class="btn" id="m-lang">${LANG === 'pl' ? 'English' : 'Polski'}</button>
      ${S.me >= 0 && S.pl[S.me] && S.pl[S.me][0] ? `<button class="btn danger" id="m-surr">${esc(t('surrender'))}</button>` : ''}
      <button class="btn danger" id="m-leave">${esc(t('leaveG'))}</button></div>`);
    $('#m-resume').onclick = closeModal;
    if ($('#m-pause')) $('#m-pause').onclick = () => { send({ t: 'pause' }); closeModal(); };
    $('#m-help').onclick = showHelp;
    $('#m-sound').onclick = () => { A.setSfx(!A.state.sfx); A.fx('click'); showMenu(); };
    $('#m-music').onclick = () => { toggleMusic(); showMenu(); };
    $('#m-mvol').oninput = (e) => A.setMusicVol(+e.target.value);
    $('#m-svol').oninput = (e) => { A.setSfxVol(+e.target.value); A.fx('click'); };
    $('#m-lang').onclick = () => { LANG = LANG === 'pl' ? 'en' : 'pl'; localStorage.setItem('nx_lang', LANG); applyLang(); showMenu(); };
    if ($('#m-surr')) $('#m-surr').onclick = () => { if (confirm(t('confirmSurrender'))) { cmd({ t: 'surrender' }); closeModal(); } };
    $('#m-leave').onclick = () => { leaveGame(); };
  }
  function leaveGame() {
    send({ t: 'leave' });
    inGame = false; room = null; closeModal();
    show('scr-menu');
  }

  function showOver(m) {
    if (gameOverShown) return;
    gameOverShown = true;
    const w = m.winner >= 0 ? m.stats[m.winner] : null;
    const me = S.me;
    const title = me < 0 ? (w ? t('winner', w.name) : t('draw')) : (m.winner === me ? t('youWin') : t('youLose'));
    A.playSting(m.winner === me || (me < 0 && m.winner >= 0) ? 'victory' : 'defeat');
    const mins = Math.floor(m.ticks / 600);
    modal(`<h2>${esc(t('over'))} · ${mins} min</h2><div class="winner" style="color:${w ? w.color : '#fff'}">${esc(title)}</div>
      ${w ? `<p style="text-align:center">${esc(t('winner', w.name))}</p>` : ''}
      <table><tr><th>${esc(t('thName'))}</th><th>${esc(t('thLand'))}</th><th>${esc(t('thBuilt'))}</th><th>${esc(t('thProd'))}</th><th>${esc(t('thKills'))}</th><th>${esc(t('thLoss'))}</th><th>${esc(t('thConq'))}</th></tr>
      ${m.stats.map((s) => `<tr><td style="color:${s.color}">${esc(s.name)}${s.ai ? ' (AI)' : ''}</td><td>${s.maxLand}</td><td>${s.built}</td><td>${s.produced}</td><td>${s.kills}</td><td>${s.losses}</td><td>${s.conquered}</td></tr>`).join('')}</table>
      <div class="menu-actions" style="margin-top:18px"><button class="btn primary" id="o-back">${esc(t('backLobby'))}</button><button class="btn" id="o-stay">${esc(t('spectate'))}</button></div>`);
    $('#o-back').onclick = leaveGame;
    $('#o-stay').onclick = closeModal;
  }

  // ---------------- main loop ----------------
  let lastF = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastF) / 1000); lastF = now;
    if (inGame && renderer) {
      const sp = 700 * dt / renderer.cam.z;
      if (keys.has('w') || keys.has('arrowup')) renderer.cam.y -= sp;
      if (keys.has('s') || keys.has('arrowdown')) renderer.cam.y += sp;
      if (keys.has('a') || keys.has('arrowleft')) renderer.cam.x -= sp;
      if (keys.has('d') || keys.has('arrowright')) renderer.cam.x += sp;
      if (keys.size) renderer.clampCam();
      ui.pings = ui.pings.filter((p) => now - p.t < 2500);
      renderer.render(now, ui);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // debug/test hook (read-only state access)
  window.__NX = {
    S, ui, cmd: (c) => new Promise((res) => cmd(c, res)), canBuild, send,
    tileToScreen: (tx, ty) => { const c = renderer.cam; return [(tx * window.TS + window.TS / 2 - c.x) * c.z, (ty * window.TS + window.TS / 2 - c.y) * c.z]; },
    center: (tx, ty) => renderer.centerOn(tx, ty),
    renderMs: (n) => { const t0 = performance.now(); for (let i = 0; i < (n || 10); i++) renderer.render(performance.now(), ui); return (performance.now() - t0) / (n || 10); },
  };

  applyLang();
  connect();
})();
