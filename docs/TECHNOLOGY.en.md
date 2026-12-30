# NEXARA technology

This document describes how NEXARA: Machine Colonies is built: the server simulation, the network protocol, the browser client and renderer, the landing page, the art and video pipelines, testing and hosting. Statements about code refer to the files in this repository. Facts about the art and video pipeline that do not live in this repository (tool versions, models, the trailer workflow) come from the production notes of the project.

## 1. Stack at a glance

| Layer | Technology |
|---|---|
| Server runtime | Node.js 18 or newer (`engines` in `package.json`), tested on Node 26 |
| Server libraries | Node core modules `http`, `fs`, `path`, `crypto`; one dependency: `ws` ^8.23.4 |
| Transport | WebSocket on `/ws` with permessage-deflate, JSON messages |
| Client | plain JavaScript in IIFE modules, no framework, no bundler, no build step |
| Graphics | Canvas 2D, painted sprites in WebP with alpha |
| Audio | Web Audio API engine (`public/audio.js`), soundtrack from Sonilo Music, effects from Seed Audio and synthesis, FFmpeg processing |
| Shared rules | `shared/defs.js`, loaded by Node with `require` and by the browser as `window.DEFS` |
| Landing page | HTML, CSS (scroll-driven animations, `@property`, View Transitions, `<dialog>`), vanilla JS |
| Fonts | Oxanium and Exo 2 (SIL Open Font License), self-hosted WOFF2 |
| Art | Higgsfield CLI 1.2.2 with GPT Image 2.6, Pillow for post-processing |
| Trailer | own C++ previz renderer, FFmpeg, Nano Banana 3, Seedance 2.6 |
| Hosting | nginx, systemd, Cloudflare DNS, Let's Encrypt certificates via certbot dns-cloudflare |

## 2. Architecture

```
 Browser (one tab)                                   Node.js process (server/index.js)
+-------------------------------+                  +------------------------------------------+
| /           landing page      |   HTTP GET       |  http.createServer                       |
|  landing.js  /api/health      | ---------------> |   static files from public/              |
|              /api/leaderboard |                  |   /shared/defs.js, /api/health,          |
+-------------------------------+                  |   /api/leaderboard, MP4 range requests   |
| /play       game client       |                  |                                          |
|  app.js   lobby, HUD, input   |   WebSocket /ws  |  WebSocketServer (ws)                    |
|  render.js Canvas renderer    | <==============> |   clients, tokens, lobby, rooms, chat    |
|  defs.js  shared rules        |   JSON messages  |                                          |
+-------------------------------+                  |  per room: setInterval(100 ms / speed)   |
                                                   |    AI.tick()  (server/ai.js)             |
                                                   |    Game.tick() (server/game.js)          |
                                                   |    every 2nd tick: snapshot per client   |
                                                   |                                          |
                                                   |  data/leaderboard.json                   |
                                                   +------------------------------------------+

 Production:  client --HTTPS/WSS--> nginx :443 --/ws, /--> 127.0.0.1:8130 (systemd: nexara)
                                         \--/assets/--> /opt/nexara/public/assets (from disk)
```

The server is authoritative. Clients send intent (commands) and receive state (snapshots). The client keeps a copy of the placement rules only to show valid tiles and road previews; the server validates every command again.

## 3. Repository map

| Path | Role |
|---|---|
| `shared/defs.js` | terrain and mineral codes, goods, buildings, start stock, player colours, `CFG` constants |
| `server/game.js` | the `Game` class: map generation, entities, commands, routing, economy, units, territory, combat, serialisation |
| `server/ai.js` | the `AI` class with the three difficulty presets |
| `server/index.js` | HTTP server, WebSocket server, lobby, rooms, game loop, snapshots, reconnect, leaderboard |
| `public/play.html` | game page markup (menu, lobby, room, game screens) |
| `public/app.js` | game client: i18n, networking, lobby UI, input, HUD, sounds, objectives |
| `public/render.js` | renderer v2 |
| `public/audio.js` | audio engine: adaptive soundtrack, ambience, sampled and synthesized effects |
| `audio/` | soundtrack and effects pipeline (`gen.py` generation, `process.py` loudness and encoding) |
| `public/style.css` | game UI styles |
| `public/index.html`, `landing.css`, `landing.js` | landing page |
| `public/assets/` | sprites, key art, fonts, trailer video |
| `public/docs/index.html` | this documentation as a web page, generated |
| `docs/` | Markdown sources and `build.py` |
| `art/gen.py`, `art/process.py` | sprite and key art generation and processing |
| `test/` | `sim.js`, `combat.js`, `e2e.js`, `smoke.js`, `spectate-host.js` |
| `deploy/` | `nginx.conf`, `nexara.service`, `publish.sh`, `cf_dns.py` |
| `data/` | runtime data (`leaderboard.json`), not in git |

## 4. Simulation (server/game.js)

### 4.1 Data layout

Per tile state lives in typed arrays of size W × H:

| Array | Type | Content |
|---|---|---|
| `terrain` | Uint8Array | terrain code 0 to 4 |
| `res` | Int16Array | tree growth points or rock loads |
| `mineral` | Uint8Array | 0 none, 1 ore, 2 crystal |
| `mineAmt` | Int16Array | loads left on a mountain tile |
| `owner` | Int8Array | player index or −1 |
| `bAt`, `fAt`, `rAt` | Int32Array | id of the building, flag or road on the tile |

Entities live in `Map`s keyed by a sequential integer id: `buildings`, `flags`, `roads`, `units`, `goods`. A flag stores its tile, its goods (array of ids), its roads and its building. A road stores its end flags `a` and `b`, the full tile path and its carrier. Duels are kept in an array.

### 4.2 Randomness and determinism

All game randomness uses one seeded generator, mulberry32, created from the room seed: map generation, the seeder's target choice, combat rolls and the AI's random choices. The seed comes from `crypto.randomInt(1, 2^31)` when a room starts. Given the same seed and the same commands on the same ticks, the simulation produces the same result. The headless tests rely on this by passing fixed seeds.

### 4.3 Map generation

`noise(scale, rnd)` fills a coarse grid of random values (one per `scale` tiles, plus a margin) and interpolates it bilinearly with smoothstep weights `t² (3 − 2t)`. Five layers are generated with scales 11, 5, 6, 4 and 3. The thresholds, the water border, the six start positions and the mirrored starting kit are described in the gameplay reference. Each HQ is created directly in the active state with its flag on the tile below, then territory is computed once.

### 4.4 Tick pipeline

`Game.tick()` runs, in this order:

1. every 5th tick: `economy()` (requests, goods assignment, unit dispatch)
2. `flagTick` for every flag (route lookup for waiting goods, delivery at destination)
3. `unitTick` for every unit
4. `buildingTick` for every building (construction, production, field jobs, cloning, data upgrades)
5. `combatTick()` (duels and captures)
6. every 10th tick: `growTick()` (trees)
7. every 20th tick: `checkElimination()`

Units and buildings are iterated over copies of their collections, so entities created or removed during a tick do not break the loop.

### 4.5 Routing and pathfinding

| Function | Graph | Algorithm | Used for |
|---|---|---|---|
| `route(destFlag)` | flags and road segments | Dijkstra from the destination, array based priority queue, edge cost = steps + 1 | goods routing, warehouse choice, connectivity |
| `tilePath(from, to)` | same | expands the route into tiles | walking paths for builders, workers, carriers, soldiers |
| `walkPath(from, to)` | all non-water tiles | breadth-first search | field workers, attackers, returning robots |
| `autoConnect(flag)` | free road tiles | breadth-first search to the nearest connected flag or road | automatic roads, AI |

`route()` results are cached per destination flag in `routeCache`. Any road change calls `roadsChanged()`, which increments `roadVersion` and clears the cache.

### 4.6 Economy matching

`economy()` builds a request list per player (construction, production inputs, data packs for military buildings), sorts it by priority and a rotating key, and serves up to 40 units per player per pass. For each unit it compares loose goods on flags with warehouse stock by route distance (warehouse distance plus 2). A good from stock is created on the warehouse flag with its destination set. `setDest()` keeps the per building `incoming` counters consistent so requests are never served twice. After that it dispatches builders, workers, soldiers and carriers, and sends every good without destination to the nearest warehouse.

### 4.7 Units

| Kind | Moves on | Speed (tiles per tick) | Becomes |
|---|---|---|---|
| `builder` | road path, then stays on site | 0.30 | `worker` of the finished building, or returns |
| `worker` | road path, then inside; field jobs use `walkPath` | 0.30 | stays |
| `carrierWalk` | road path to its segment | 0.30 | `carrier` |
| `carrier` | its own road segment only | 0.34 | stays |
| `soldier` | road path to a military building | 0.30 | garrison entry (a level number) |
| `attacker` | `walkPath` to a spot near the target flag | 0.33 | duel participant, garrison entry, or `returning` |
| `returning` | `walkPath` home | 0.30 | garrison entry or warehouse robot |

Garrisons and warehouse robot stores are arrays of level numbers, not unit objects. This keeps buildings cheap and explains why defenders return to full health after a won duel.

### 4.8 Territory

`recomputeTerritory()` walks every tile, keeps it with its current owner when that owner still covers it, otherwise assigns the nearest covering claimer (squared Euclidean distance against the radius), forces claimer and flag tiles to their owner, increments `terrVersion`, removes roads, buildings and flags on foreign land, and updates land counts and the `maxLand` statistic. The cost is proportional to tiles × claiming buildings; it runs only on the events listed in the gameplay reference, not every tick.

### 4.9 Combat

`cmdAttack` gathers sources within `ATTACK_RANGE` (16), spawns attacker units with staggered start offsets and pushes them into the target's `attackers` queue on arrival. `combatTick` keeps at most one duel per target, resolves a round every 6 ticks with the formula from the gameplay reference using the shared generator, and calls `capture()` when a garrison is empty. `capture()` either destroys an HQ or transfers ownership of a military building, then recomputes territory.

### 4.10 Command API

`Game.command(playerIndex, c)` is the single entry point for humans and AI. It rejects commands from dead players or after game over and catches exceptions (logged, answered with `err: 'error'`).

| `c.t` | Fields | Result fields |
|---|---|---|
| `build` | `type`, `x`, `y`, `auto` (boolean) | `ok`, `id`, `road` (true, false or null) or `err` |
| `road` | `path` (array of tile indices) | `ok`, `id` or `err` |
| `flag` | `tile` | `ok`, `id` or `err` |
| `demolish` | `tile` | `ok` |
| `attack` | `target` (building id), `n` | `ok`, `sent` or `err` |
| `connect` | `flag` | `ok`, optional `already`, or `err` |
| `pause` | `id` | `ok` |
| `surrender` | none | `ok` |

Tile indices are `y × W + x`. All numeric fields are coerced with `| 0`.

### 4.11 Serialisation

- `staticState()`: map size, seed, terrain and mineral as digit strings, player list.
- `snapshotBase(lastRoadVersion, lastTerritoryVersion)`: the dynamic world, compact arrays (see section 7.7).
- `privateState(p)`: data only the owner may see: totals, per building details, and the event queue, which is drained on read.
- `clearDirty()`: empties the list of changed terrain tiles after a snapshot round.

## 5. AI (server/ai.js)

`new AI(game, playerIndex, difficulty)` holds a reference to the game and a preset (`every`, `grace`, `ratio`, `maxSites`, `milRate`). `tick()` is called by the room loop before every game tick and runs `think()` only on its own schedule. `think()` issues commands through `game.command()` and connects flags with `game.autoConnect()`, the same function behind the `connect` command. It reads the full game state; there is no hidden information in NEXARA. The decision rules are listed in the gameplay reference.

## 6. Server (server/index.js)

### 6.1 HTTP

| Path | Response |
|---|---|
| `/api/health` | `{ ok: true, rooms, clients, uptime }` (uptime in whole seconds) |
| `/api/leaderboard` | top 50 entries `{ name, games, wins, kills, conquered, display }`, sorted by wins, then games |
| `/` | `public/index.html` (landing) |
| `/play`, `/play/` | `public/play.html` (game) |
| `/docs` | 301 redirect to `/docs/` |
| any path ending in `/` | that directory's `index.html` |
| `/shared/defs.js` | `shared/defs.js` |
| `*.mp4` | streamed with `Accept-Ranges: bytes`, answers `Range` requests with 206, `Cache-Control: public, max-age=86400` |
| other files | from `public/`, `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` |

Paths are decoded, normalised and checked to stay inside `public/` (403 otherwise). The MIME table covers HTML, JS, CSS, SVG, PNG, ICO, JSON, web manifest, WebP, JPEG, MP4, WebM, VTT, WOFF2 and Markdown.

### 6.2 WebSocket server

`new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024, perMessageDeflate: { threshold: 512 } })`: messages up to 64 KiB, compression for payloads of 512 bytes and more. On connection the server creates a client record with a random 6 byte hex id and sends `{ t: 'hi', v: 1 }`.

Every incoming message counts against a limit of 40 messages per second per connection (the window resets when more than 1000 ms have passed); messages above the limit are dropped silently. Messages that are not JSON or have no string field `t` are ignored.

A heartbeat runs every 15 seconds: connections that did not answer the previous ping are terminated, the others are pinged again. The same timer removes client records that have been offline for more than 5 minutes and closes rooms that no longer have a connected human.

### 6.3 Rooms

A room has an id (sequential), name, host, state (`lobby`, `playing`, `over`), maximum players (2 to 6), speed, privacy flag, slots, spectators, chat, the `Game`, its AIs and a timer. The server allows at most `NX_MAX_ROOMS` rooms (default 60). Slots are `{ type: 'human', cid, name, color }` or `{ type: 'ai', name, difficulty, color }`. AI names are taken in order from NEURA-7, AXIOM, KRONOS AI, VEGA-3, OMNICORE, HALCYON, SYNAPSE, ORBITAL-9, QUANTA and HELIX.

Joining a room that is not in the lobby state makes the client a spectator. Leaving a room in the lobby removes the slot (the host role passes to the next human); leaving a running game marks the slot as left and keeps it. A room is closed when no human slot with a connected client in that room remains.

### 6.4 Game loop

`startGame()` creates the `Game` with a random seed, creates one `AI` per AI slot, sends `start` to every player and spectator and schedules `setInterval(loop, Math.round(100 / speed))`. Each `loop()`:

1. returns when the room is paused
2. runs `ai.tick()` for every AI, then `game.tick()`
3. on every second tick (and when the game is over) builds one base snapshot and sends each connected client a copy, adding roads and territory only when that client has not seen the current version, and adding `priv` for players
4. clears the dirty terrain list and discards the event queues of AI players
5. calls `finishGame()` once the game is over
6. logs `room <id> slow tick <ms>` when a loop took more than 60 ms (checked every 50 ticks)

`finishGame()` stops the timer, updates the leaderboard for human players, writes `data/leaderboard.json` asynchronously and broadcasts `over`.

### 6.5 Reconnection

The `welcome` message carries a token (16 random bytes in hex, or the client's own unused token). The client stores it in `localStorage` as `nx_token` and sends it in every `hello`. When the socket of a client in a running game closes, the server keeps the client record and stamps the time. If a new connection says `hello` with that token while the old record has no socket, the new socket adopts the old identity: the server sends `welcome` with the old id, clears the slot's left mark, sends `room` and, for a running game, a fresh `start` so the client rebuilds its full state. Records older than 5 minutes are deleted by the heartbeat.

### 6.6 Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | 8130 | HTTP and WebSocket port |
| `HOST` | 0.0.0.0 | bind address (production: 127.0.0.1) |
| `NX_MAX_ROOMS` | 60 | room limit |
| `NX_MAX_SPEED` | none | test hook: a value above 3 is added to the allowed speeds |

## 7. Network protocol

All messages are JSON objects with a string field `t`.

### 7.1 Client to server

| `t` | Fields | Effect |
|---|---|---|
| `hello` | `name`, `token` | set nickname (max 18 characters), reconnect or get a new token |
| `rooms` | none | request the public room list |
| `create` | `name`, `max`, `priv` | create a room (name max 32 characters, 2 to 6 players, default 4) and join it |
| `join` | `id` | join a lobby room or watch a running game |
| `leave` | none | leave the current room |
| `quick` | `ais`, `difficulty` | create a private room with 1 to 5 AIs and start at once |
| `addai` | `difficulty` | host only, lobby only: add an AI slot |
| `kick` | `i` | host only, lobby only: remove slot `i` |
| `color` | `color` | lobby only: pick an unused player colour |
| `settings` | `speed` | host only: set speed 1, 1.5, 2 or 3 |
| `start` | none | host only: start with at least 2 slots |
| `pause` | none | toggle pause, only in rooms with exactly one human |
| `cmd` | `c`, `q` | game command `c` (section 4.10), `q` is a client sequence number |
| `chat` | `text` | room chat, or global chat outside rooms (max 200 characters) |
| `ping` | `ts` | answered with `pong` |

### 7.2 Server to client

| `t` | Fields |
|---|---|
| `hi` | `v` (protocol version 1) |
| `welcome` | `id`, `token`, `name` |
| `rooms` | `rooms`: array of room objects |
| `gchat` | `list`: chat messages, `add`: true when appending |
| `room` | `room`: room object |
| `start` | `me` (player index, −1 for spectators), `static`, `room`, `solo` |
| `snap` | snapshot (section 7.5) |
| `res` | `q`, `res` (command result) |
| `chat` | `msg`: `{ from, text, color, ts }` |
| `paused` | `v` (boolean) |
| `kicked` | none |
| `error` | `m`: `busy`, `full` or `noroom` |
| `over` | `winner`, `stats` (per player: `name`, `color`, `alive`, `ai`, `built`, `produced`, `kills`, `losses`, `conquered`, `maxLand`, `land`), `ticks` |
| `pong` | `ts` |

Room object: `{ id, name, host, state, max, speed, priv, slots: [{ type, name, difficulty, color, online, cid }] }`.

### 7.3 Static map (`start.static`)

| Field | Content |
|---|---|
| `W`, `H` | map size |
| `seed` | map seed |
| `terrain` | string with one digit per tile (terrain code) |
| `mineral` | string with one digit per tile (mineral code) |
| `tree` | string with one digit per tile: 0 small or no tree, 1 medium, 2 full |
| `players` | `[{ idx, name, color, ai }]` |

### 7.4 Interpolation timing

Snapshots arrive every 2 ticks, so every 200 ms at 1×. The client measures the real interval with an exponential average (0.7 old, 0.3 new, limited to 60 to 500 ms) and interpolates unit positions between the previous and the current snapshot. Units that moved more than 3 tiles between snapshots jump instead of sliding.

### 7.5 Snapshot (`snap`)

| Field | When | Format |
|---|---|---|
| `tick` | always | tick number |
| `b` | always | buildings: `[id, type, owner, x, y, active (0 or 1), progress %, garrison size, has worker, paused]` |
| `f` | always | flags: `[id, owner, tile, [good indices]]` |
| `u` | always | units outside buildings: `[id, kind, owner, x × 20, y × 20, carried good index or −1, level, fighting]` |
| `d` | always | duels: `[x, y, defender owner, attacker owner, hit bits, defender hp fraction, attacker hp fraction]` |
| `pl` | always | players: `[alive, land, built, kills, conquered]` |
| `rv`, `r` | when the client's road version is old | roads: `[id, owner, flag a, flag b, [tiles], has carrier]` |
| `tv`, `own` | when the client's territory version is old | owner string: one character per tile, `.` for nobody, else the player digit |
| `td` | when terrain changed | `[tile, terrain, state]`, state is the tree stage for trees, else the `res` value |
| `over` | at game end | `{ winner, stats }` |
| `priv` | players only | private state (section 7.6) |

Unit kinds: `c` carrier (also on the way to its road), `w` worker, `b` builder, `s` soldier, `a` attacker or returning robot. Good indices refer to the order of `GOOD_LIST`: biomass, polymer, silicate, water, energy, ore, crystal, alloy, chip, data, bot, robot. Positions are multiplied by 20 and rounded to integers. Progress is construction progress for sites and production progress for production buildings. In duels bit 1 means the attacker hit, bit 2 means the defender hit.

### 7.6 Private state (`priv`)

`{ me, tot, own, ev }`:

- `tot`: `{ stock, robots, levels, population }`. `stock` sums all warehouses, `robots` counts robots in warehouses, garrisons and on the move, `levels` is a count per level 0 to 4, `population` is free drones plus carriers, workers and builders.
- `own`: per own building id. Sites: `need`, `del` (delivered), `builder` (0 none, 1 present, 2 on the way). Active buildings: `in` (input stock), for military buildings `sold` (levels), `data`, `coming`; for warehouses `stock` and `rob` (levels, sorted); plus `dep` (depleted), `wait` (waiting for input), `wk` (worker 0, 1 or 2). Always `conn` (connected to a warehouse).
- `ev`: events `{ m, x, y, t }` since the last snapshot. Messages: `occupied`, `built:<type>`, `underattack`, `lost`, `conquered`, `hqlost`, `hqdestroyed`, `eliminated:<player index>`. The server keeps at most 60 undelivered events per player.

## 8. Game client (public/app.js)

- One IIFE in strict mode. `window.DEFS` provides the shared rules.
- i18n: a dictionary with Polish and English strings, `data-t` attributes on static markup, language stored in `localStorage` (`nx_lang`), default from `navigator.language`.
- State: one object `S` with typed arrays for terrain, minerals, tree stages, owners and building, flag and road lookups, and `Map`s for entities, rebuilt from every snapshot.
- Networking: `connect()` opens `wss://` or `ws://` on the current host, sends `hello` on open and retries 2 seconds after a close. `cmd()` numbers each command and keeps a callback map for the `res` answers; failed commands show a translated toast.
- Rule mirror: client copies of `canFlag`, `roadFree` and `canBuild` compute the green placement overlay; a breadth-first search (max 120 tiles) produces the road preview.
- Input: Pointer Events with pointer capture, pinch zoom, wheel zoom around the cursor, keyboard panning at 700 screen pixels per second divided by zoom, minimap dragging.
- HUD: resource bar, population and robot counters, player list with land, objectives, selection panel with attack slider, event log, toasts.
- Sound: the client calls the audio engine in `public/audio.js` (adaptive soundtrack and sound effects, see section 19); the renderer reports world effects through `renderer.onFx`.
- Local storage keys: `nx_lang`, `nx_token`, `nx_nick`, `nx_sound`, `nx_music`, `nx_mvol`, `nx_svol`, `nx_gfx`.
- Test hook: `window.__NX` exposes the state, a promise based `cmd`, `canBuild`, `send`, coordinate helpers and `renderMs(n)`, which times n frames of the renderer.

## 9. Renderer v2 (public/render.js)

### 9.1 Layers and frame order

The world uses 32 pixel tiles (`TS = 32`). Two offscreen canvases of W × 32 by H × 32 pixels hold the static layers:

- terrain: drawn once at start, then only for tiles listed in `td`
- territory: redrawn when a new owner string arrives

Each frame (`requestAnimationFrame`):

1. clear to `#04060b`, apply camera transform (zoom, device pixel ratio up to 2, screen shake offset)
2. draw the terrain canvas
3. animated water on visible water tiles (additive blending)
4. the territory canvas
5. placement overlay (pulsing green tiles) in build mode
6. roads, then the road preview
7. flags
8. a y-sorted pass over visible rows: terrain props, buildings and units of each row, so objects in front cover objects behind
9. duels, particles and one-shot effects
10. hover brackets, building ghost with radius circle, selection circles, attack range circle (16 tiles) for selected enemy military buildings, road start marker, attack pings
11. screen space: drifting spores and the vignette
12. minimap

Only tiles inside the view (with a small margin) are drawn for props, water, flags and buildings; units outside the view are skipped.

### 9.2 Ground

A noise canvas with 8 pixels per tile is built from a hash based value noise with three octaves (periods of 22, 9 and 3 pixels, weights 0.55, 0.3 and 0.15) plus a macro layer (period 40) that tints the dark slate-teal regolith towards violet and rust. Each tile copies its 8 × 8 patch scaled to 32 pixels, then adds pebble specks, occasional micro craters and a faint survey grid line. Water tiles get a teal gradient and foam strips on edges that touch land, mountains a dark violet overlay, tree tiles a soft green glow, rock tiles a sand coloured patch.

### 9.3 Sprites and fallback

Sprites are loaded from `/assets/sprites/<name>.webp?v=2` for 31 names: the 19 building types, 4 units (`u_carrier`, `u_worker`, `u_builder`, `u_robot`) and 8 terrain props (`t_tree1`, `t_tree2`, `t_rock1`, `t_rock2`, `t_mount1`, `t_mount2`, `t_ore`, `t_crystal`). When all have loaded or failed, the event `nx-sprites` fires and the build menu icons are regenerated. Any missing sprite falls back to the original vector drawing, so the game is playable without art.

Buildings are drawn at fixed world widths (HQ 92 px, Fortress 80, Bastion 64, robot foundry 62, Outpost 48, others between 54 and 58) with the sprite's aspect ratio. Props are drawn with random horizontal mirroring by tile hash and, for trees, a gentle skew sway and a size by growth stage (about 15, 27 or 38 px). Their contact shadows are painted once into the static terrain layer by `drawTile`, so they cost nothing per frame.

Sprite cache: `sp(name, width, flip)` resamples a sprite once to its exact on-screen pixel size for the current zoom and device pixel ratio (halving steps first, then one high-quality pass, mirrored variants cached separately). Every frame then draws a near 1 : 1 copy instead of downscaling a 288 px image, and the cache is dropped whenever the zoom changes.

### 9.4 Building effects

- team light pad: an ellipse in the owner's colour under every building, pulsing
- construction hologram: the full sprite at 16 % opacity, the built part revealed bottom up by progress, a bright scan line at the cut, a dashed frame, sparks and a yellow progress bar
- idle breathing: a 0.8 % scale pulse while a production building works
- emissive glow: per type colours (fusion yellow, smelter orange, HQ cyan, datacenter magenta, chip fab green, robot foundry red, crystal mine violet, refinery blue), team colour for military buildings
- HQ beacon: an expanding ring every 2.6 s
- military radar: a rotating 0.6 radian sweep and up to 12 garrison pips
- status badges: worker missing, not connected (pulsing red), paused, production progress bar

### 9.5 Roads, flags and units

Roads are drawn as four strokes (shadow, base, dashed texture, core). Roads with a carrier get an additive glow and a dashed line in the owner's colour whose dash offset moves with time, so energy appears to flow. Flags are beacon pylons with a waving pennant, a pulsing light and their goods drawn as small coloured crates around the base.

Drones hover with a sine bob, a thruster glow in team colour, light trail particles while moving, a slight tilt in flight and their cargo crate on a tether. Combat robots walk with a step bob, face their direction of travel, grow slightly with level and show yellow level pips. Duels show both robots facing each other, health bars and alternating laser beams with impact glow and sparks.

### 9.6 Particles and one-shot effects

| Particle | Behaviour |
|---|---|
| `smoke` | slow rise, drifts and grows, 2.6 to 3.6 s |
| `steam` | rises and grows, 1.6 to 2.2 s |
| `ember` | fast upward scatter, additive |
| `spark` | radial burst, 0.35 to 0.75 s, additive |
| `bit` | small rising squares (chip fab, datacenter, crystal mine) |
| `spore` | slow floating motes (harvester, seeder, mature trees) |
| `dust` | low sideways puffs (quarry, ore mine) |
| `debris` | radial burst with gravity, used by explosions |
| `trail` | short-lived dots behind moving drones |

Emitters are defined per building type and fire only while the building is working (and always for the HQ). The particle count is capped at 900 in high quality and 250 in low quality.

The renderer compares consecutive snapshots (`diffBuildings`) to trigger effects without extra network messages: a ring for a new site, a bright ring and sparks when construction completes, two rings and a burst of sparks in the new owner's colour on capture, and an explosion with debris, smoke and screen shake when a building disappears (larger for HQ and Fortress).

### 9.7 Atmosphere, minimap, quality

70 screen space spores drift upward and a cached radial vignette darkens the corners. The minimap (180 × 180 canvas) is rebuilt at most every 500 ms from an `ImageData` with terrain colours mixed 45 % with the owner colour, and every frame it draws building markers, blinking duel markers and the camera rectangle.

Setting `localStorage.nx_gfx = 'low'` switches to low quality: fewer particles, no particle halos, no drifting spores, no drone trails and no construction sparks.

## 10. Landing page (public/index.html, landing.css, landing.js)

- Content: the landing loads `/shared/defs.js`, so building names, descriptions, costs and the production chain come from the same definitions as the game.
- Language: English and Polish strings in `landing.js`, the same `nx_lang` key as the game, `?lang=pl` or `?lang=en` override. The switch runs inside `document.startViewTransition()` where supported.
- Scroll-driven animations: elements with `.reveal` use `animation-timeline: view()` with `animation-range: entry 0% cover 28%`; the navigation bar becomes solid through `animation-timeline: scroll()` over the first 140 px; images in split sections get a parallax through a view timeline. Without support, an `IntersectionObserver` (threshold 0.12) adds an `.in` class and a scroll listener toggles the solid navigation.
- Animated borders: a registered custom property (`@property --ang`, syntax `<angle>`) drives a rotating conic gradient around the primary buttons (3.2 s per turn), masked to a 2 px ring.
- Trailer: a muted looping `<video>` that plays only while at least 35 % visible (IntersectionObserver), a sound toggle, and a `<dialog>` player opened with `showModal()`, animated in with `@starting-style` and a keyframe animation.
- Particle field: a full screen canvas with 90 drifting spores (40 on screens narrower than 700 px) and three drone light trails in cyan, magenta and yellow. It throttles while the tab is hidden and does not run with `prefers-reduced-motion`.
- 3D tilt: cards rotate up to 4 degrees towards the pointer with `perspective(900px)`, only for fine pointers without reduced motion.
- Live data: `/api/health` (online clients and rooms, refreshed every 15 s, animated count up over 900 ms) and `/api/leaderboard` (top 5).
- Production chain: three tiers of nodes generated from the definitions, connected by SVG cubic Bezier paths with an animated dash.
- Style: dark background `#04060b`, cyan `#00e5ff` and magenta `#ff3d7f` accents, glass panels with `backdrop-filter: blur()`, a glitch effect on the title built with `::before` and `::after` clip paths, a slow zoom on the hero image.
- Legacy invite links `/?room=<id>` are forwarded to `/play?room=<id>`.

## 11. Documentation page

`docs/build.py` (Python 3 standard library only) converts the six Markdown files in `docs/` into `public/docs/index.html`. It contains a small Markdown converter for headings, paragraphs, lists, tables, fenced code blocks, block quotes, images, bold, italic, links and inline code. The page has a sticky table of contents per language, a PL/EN switch stored under the same `nx_lang` key as the game, anchors `#world`, `#gameplay` and `#technology` for the three parts, and links back to `/` and `/play`. Images in the Markdown point to `../public/assets/...` so they also render on GitHub; the generator rewrites them to `/assets/...`. Run `python3 docs/build.py` after editing any document.

## 12. Art pipeline

### 12.1 Sprites

- Generator: Higgsfield CLI 1.2.2, model GPT Image 2.6 (job type `gpt_image_2_6`), quality high, 1024 × 1024, transparent background.
- Consistency: the first sprite, the Headquarters, was passed as an image reference (`--image`, set through the `REF` environment variable of `art/gen.py`) for all other sprites, with a prompt prefix asking to match its style, materials, lighting and camera angle.
- Prompts: one shared style block (three-quarter top-down view from about 50 degrees, key light from the upper left, brushed gunmetal, white ceramic panels, dark glass, small emissive strips, transparent background, no text) plus one sentence per object; buildings also get a foundation pad of dark hexagonal tiles.
- Script `art/gen.py`: runs jobs sequentially, skips files that already exist in `art/raw/`, retries up to 3 times (waiting 120 s after a rate limit, 10 s otherwise), saves the CLI's JSON output per job in `art/jobs/` and downloads the full size result.
- Set: 19 buildings, 4 units (`u_carrier`, `u_worker`, `u_builder`, `u_robot`) and 8 terrain props (`t_tree1`, `t_tree2`, `t_rock1`, `t_rock2`, `t_mount1`, `t_mount2`, `t_ore`, `t_crystal`).
- Script `art/process.py` (Pillow): computes the bounding box of pixels with alpha above 18 and crops to it, downscales with Lanczos to a maximum side of 288 px (HQ 384, Fortress 352, units 160), never upscales, and saves WebP with alpha at quality 90 to `public/assets/sprites/`.

### 12.2 Key art

Six images (`k_hero`, `k_economy`, `k_war`, `k_ai`, `k_online`, `k_drones`) were generated with GPT Image 2.6 at high quality, 2K resolution and 16:9. `art/process.py` exports each to `public/assets/art/` at 1920 and 960 px width as WebP (quality 84) and progressive JPEG (quality 86, optimised).

## 13. Trailer pipeline

The promotional trailer is 30 seconds long and has 8 shots at 24 fps (720 frames).

1. Previz: a gray-box version was rendered with our own motion guide renderer, a single C++ file (`src/motionguide.cpp` in the separate `motion-guide` project) that runs on the CPU without libraries. It is built with g++ (`c++ -O2 -std=c++17 -pthread`). The film script `films/nexara.shots` describes the scene with boxes, cylinders, balls and groups (HQ citadel, roads, factories, drones, four robots, the enemy bastion, trees, mountains) and the shots with lens, camera path, look target, orbit, follow, object moves and easing. The renderer ray casts the primitives with sun shadows, distance fog and 2 × 2 supersampling, splits rows across all CPU threads and writes raw RGB frames to standard output, which FFmpeg encodes to `guide.mp4` at 1280 × 720 (libx264, CRF 16, yuv420p). The same run writes `plan.txt` with the shot timing and one still per shot taken at mid shot. `--check 0.05` reports the closest distance between the camera and any object in each shot and flags shots where the camera comes closer than 0.05 m or ends up inside an object.
2. Shot list:

| Shot | Time | Content |
|---|---|---|
| arrival | 0.0 to 4.0 s | aerial descent onto the colony |
| hq | 4.0 to 8.0 s | orbit around the HQ citadel, two drones lift off |
| convoy | 8.0 to 12.0 s | follow a cargo drone along the road |
| chain | 12.0 to 16.0 s | crane up past the smelter chimney |
| foundry | 16.0 to 19.5 s | the foundry door opens, a combat robot walks out |
| march | 19.5 to 23.5 s | low behind the robots marching on the bastion |
| assault | 23.5 to 27.0 s | side view of the assault on the bastion |
| overview | 27.0 to 30.0 s | rise to a top-down view of the sector |

3. Look stills: Nano Banana 3 (`nano_banana_3`, 2K, 16:9) repainted selected guide stills into finished frames with the same composition (`colony` from the hq still, `factories` from the chain still, `army` from the march still).
4. Final video: Seedance 2.6 (`seedance_2_6`) in omni reference mode, with `guide.mp4` as the video reference for camera, timing and cuts and the look stills as image references for the look, at 1080p, 30 seconds, with generated audio. The prompt describes every shot with its time range, the setting (Kessaria IV at dusk, ringed gas giant, slate-teal regolith, mint-green trees, violet mountains), the colours (player cyan, enemy magenta) and the sound design, and forbids text and logos.
5. Test take first: a 5 second cut around the hardest moment (foundry door, robot walking out, hard cut to the march at 3.5 s) was rendered with one look still to confirm that the model follows the guide before paying for the full take.
6. Verification of the full take: scene cut detection with FFmpeg (`select='gt(scene,0.12)'`) found cuts at 4, 8, 12, 16, 19.5, 23.5 and 27 s, matching `plan.txt` to the frame; guide and take frames were compared pair by pair at the middle of every shot; `volumedetect` reported a mean of -25.0 dB (real audio, not silence) and a local whisper.cpp transcript returned only music, so no unintended speech is present.
7. Finishing in FFmpeg: the model delivers HEVC, which not every browser decodes, so the trailer is re-encoded to H.264 High profile (CRF 20, `+faststart`) with AAC audio. A title card (NEXARA, MACHINE COLONIES · KOLONIE MASZYN, nexara.cssltd.ai) drawn with Pillow in the Oxanium font fades in from 27.4 s, and the audio fades out over the last 0.8 s.
8. Publication: `public/assets/video/nexara-trailer.mp4` (1080p, used in the full screen player), `nexara-trailer-720.mp4` (720p, CRF 24, used for the muted loop on the landing page) and `poster.jpg`/`poster.webp`, served by nginx from disk with range requests in production.

## 14. Fonts

Oxanium (display, weights 400, 600 and 800) and Exo 2 (body, weights 400, 500 and 700) are self-hosted under the SIL Open Font License in `public/assets/fonts/`, each weight split into a latin and a latin-ext WOFF2 file selected by `unicode-range`, with `font-display: swap`. `fonts.css` declares all faces. The latin-ext subset covers Polish characters.

## 15. Build, run and test

```
npm install
npm start                     # http://localhost:8130, PORT and HOST configurable
```

There is no build step for the game. `npm run sim` runs `node test/sim.js 2 30000`.

| Test | Command | What it checks |
|---|---|---|
| simulation | `node test/sim.js [players] [ticks] [seed]` | headless AI against AI game, progress every 2000 ticks, final time and the largest snapshot size |
| combat | `node test/combat.js` | attack range, dispatch, cannot attack own building, duels, HQ destruction and victory, kills, capture of an Outpost with ownership and territory transfer |
| rules | `node test/rules.js` | fair start kits for 2 to 6 players and several seeds, field workers never pick tiles on enemy land, seeders plant only on own land, a 12000 tick AI game still produces |
| rate limit | `PORT=8133 node server/index.js` and `URL=ws://127.0.0.1:8133/ws node test/ratelimit.js` | at most 40 answers to a burst of 120 messages, before and after a reconnect that adopts the old identity |
| end to end | `PORT=8131 NX_MAX_SPEED=25 node server/index.js` and `URL=ws://127.0.0.1:8131/ws node test/e2e.js` | tokens, room creation, lobby list, join, AI slot, only the host can start, snapshots, build accepted and rejected, no demolishing of enemy buildings, chat sanitising, reconnect with token, private state after reconnect, AI owns land, surrender, game over with AI winner, leaderboard update |
| smoke | `node test/smoke.js` | against production over WSS: quick game against an easy AI, snapshots arrive, a build command is accepted |
| spectate host | `node test/spectate-host.js` | opens an AI against AI room at speed 20 for visual checks and prints its id |

## 16. Deployment and hosting

- Code: `deploy/publish.sh` copies the repository with `rsync -az --delete` (without `node_modules`, `data`, `.git`, `art/raw`, `art/jobs` and `promo/work`) to `/opt/nexara` on the web host, whose address and SSH key are set through the `HOST` and `KEY` variables. On the host it creates the system user `nexara` if needed, runs `npm ci --omit=dev`, prepares `data/`, installs and restarts the systemd unit and, once a certificate exists, installs the nginx site, tests it with `nginx -t` and reloads nginx. It ends with a request to `/api/health`.
- Process: `deploy/nexara.service` runs `/usr/bin/node server/index.js` as user `nexara` with `PORT=8130` and `HOST=127.0.0.1`, restarts after 3 s on exit and is hardened with `NoNewPrivileges`, `ProtectSystem=strict` (only `/opt/nexara/data` writable), `ProtectHome` and `PrivateTmp`.
- Web server: `deploy/nginx.conf` redirects HTTP to HTTPS except for ACME challenges, serves HTTP/2 over TLS 1.2 and 1.3 with a shared session cache, sets HSTS (one year), `X-Content-Type-Options`, `X-Frame-Options: DENY` and `Referrer-Policy`, proxies `/ws` with the Upgrade headers and one hour timeouts, serves `/assets/` directly from disk with a 7 day cache, and proxies everything else to the Node process.
- DNS: `deploy/cf_dns.py` creates or updates the A record `nexara.cssltd.ai` through the Cloudflare API, with proxying off (DNS only) and TTL 300. It reads the API token from the certbot credentials file on the host.
- TLS: Let's Encrypt certificates obtained by certbot with the dns-cloudflare plugin, renewed automatically.
- After a deploy: `node test/smoke.js` against the live site.

## 17. Performance notes

Measured on the development machine with Node 26.10.0 (headless, AI only, including snapshot serialisation every second tick):

| Run | Ticks | Wall time | Per tick | Largest snapshot (JSON, uncompressed, with roads and territory) |
|---|---|---|---|---|
| `node test/sim.js 2 20000 1234` | 20000 | 3.87 s | about 0.19 ms | 14,240 bytes |
| `node test/sim.js 4 12000 77` | 12000 | 3.77 s | about 0.31 ms | 22,754 bytes |

A tick budget at 1× is 100 ms, so the simulation uses well under 1 % of it in these runs. Techniques that keep it cheap:

- typed arrays for all per tile state, integer ids, `Map` lookups
- route cache per destination flag, invalidated only on road changes
- territory recomputed on events, not per tick
- snapshots every second tick; roads and territory only when their version changed for that client; one base snapshot and shared road and territory arrays per round for all clients
- units inside buildings are not serialised; positions are quantised to 1/20 tile
- permessage-deflate for messages of 512 bytes and more
- client: static layers in offscreen canvases (terrain and prop shadows), per tile redraw on change, view culling, sprites pre-scaled per zoom level, particle caps, device pixel ratio capped at 2, minimap rebuilt at most twice per second, cached vignette, optional low quality and automatic low quality when the average frame takes longer than 20 ms for 150 frames in a row

Notes for contributors, taken from the code: territory recomputation scales with tiles × claiming buildings; the Dijkstra priority queue is a linear scan (sufficient for the small flag graphs of these maps); each request unit in the economy pass scans all goods of the game.

## 18. Security notes

- All game rules are enforced on the server; the client mirror is for display only.
- Text input (nicknames, room names, chat) is cleaned of control characters and `<` `>` and cut to 18, 32 or 200 characters. The client escapes all text it inserts as HTML.
- Incoming WebSocket messages are limited to 64 KiB, and each connection to 40 messages per second. The same rate-limited handler (`bindMessages`) is attached when a reconnecting socket adopts an old identity, and the adopted identity inherits the current rate window, so reconnecting cannot reset or skip the limit. `test/ratelimit.js` sends 120 messages in one burst before and after a reconnect and expects at most 40 answers both times.
- Static file paths are normalised and confined to `public/` (plus `shared/defs.js`).
- Tokens are 16 random bytes; client ids are 6 random bytes.
- nginx adds HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`. The Node process listens on localhost only and runs as an unprivileged user with a read-only system view.

## 19. Audio and soundtrack (public/audio.js, audio/)

### 19.1 What the player hears

- Adaptive soundtrack with three moods: `menu` (lobby and menus), `calm` (building the colony) and `war` (fighting). The client switches to `war` when one of the player's buildings is involved in a duel, on the events under attack, lost, conquered, HQ lost and HQ destroyed, and when the player orders an attack. It returns to `calm` 45 seconds after the last such trigger (checked every 2 seconds).
- 9 tracks and 2 stings, all instrumental:

| Mood | Title | File | Length |
|---|---|---|---|
| menu | Kessaria IV | `menu_kessaria.mp3` | 149 s |
| calm | Regolith Drift | `calm_drift.mp3` | 180 s |
| calm | Dusk Over the Plains | `calm_regolith.mp3` | 180 s |
| calm | Logistics Mesh | `calm_mesh.mp3` | 180 s |
| calm | Violet Crystal | `calm_crystal.mp3` | 180 s |
| calm | Fusion Core | `calm_fusion.mp3` | 180 s |
| calm | Seed Ship Memory | `calm_seedship.mp3` | 179 s |
| war | Override Protocol | `war_override.mp3` | 150 s |
| war | Shield Breaker | `war_shield.mp3` | 150 s |
| sting | Victory | `sting_victory.mp3` | 14 s |
| sting | Defeat | `sting_defeat.mp3` | 13 s |

- The menu playlist always opens with the theme Kessaria IV and then also uses Dusk Over the Plains and Violet Crystal, so a long wait in the lobby does not loop one piece.
- Against repetition: every mood draws from a shuffle bag, so each track plays once before any repeats and the last track never starts the next bag. In `calm`, 30 % of track changes are a breather: the music fades out over 6 seconds and only the planet ambience plays for 10 to 24 more seconds before the next track fades in. The track title appears for a few seconds at the bottom of the screen.
- A looping planet ambience (wind, distant machinery, faint crackles) plays under the music during a match.
- Sound effects for interface and world events, placed in stereo by their position on screen and quieter the further they are outside the view.

### 19.2 Engine

`public/audio.js` exposes `window.NXAudio` and uses only the Web Audio API and `<audio>` elements.

- Routing: music decks, the effects bus and the ambience bus meet in a master gain (0.9) followed by a `DynamicsCompressorNode` (threshold -16 dB, knee 12 dB, ratio 3, attack 4 ms, release 250 ms). Music passes a ducking gain and a low-pass filter before its volume gain. Effects have a dry path and a send into a `ConvolverNode` whose impulse response is generated in code (2.4 s stereo noise with an exponential decay).
- Music playback: two decks, each an `<audio>` element connected with `createMediaElementSource`, so long tracks stream instead of being decoded into memory. The next track starts 7 seconds before the current one ends. Crossfades are exponential: 4 seconds on a mood change (2.5 seconds into `war`), 6 seconds between calm tracks, 3 seconds between war tracks.
- Muffling: while the in-game menu or the pause banner is open, the music low-pass filter glides to 700 Hz in 0.6 seconds and back to 20 kHz on close.
- Ducking: loud events lower the music for 1.4 seconds when they happen on screen: alarm 6 dB, explosion 3 dB, HQ or fortress explosion 6 dB, capture 4 dB.
- Stereo position: an event at world position (x, y) is converted to screen space with the camera. Pan is 0.7 times the horizontal offset from the centre, limited to plus or minus 0.85. Inside 1.1 half-screens from the centre the gain is 1, beyond it `1 / (1 + 3·(d-1.1)²)`; below 0.03 the sound is skipped. Sounds outside the view get 0.25 extra reverb so they feel distant.
- Limits: at most 24 simultaneous synthesized voices, and a minimum interval per sound (for example 55 ms for lasers, 2.5 s for the alarm).
- Variation: samples play at a random rate between 0.94 and 1.06 and pick a random variant (three explosions); synthesized sounds randomise pitch on every call.
- Unlock: browsers allow audio only after a user gesture, so the context is created and resumed on the first `pointerdown`, `keydown` or `touchstart`. When the tab is hidden the master gain fades to 0 in 0.6 seconds and back on return.

| Sound | Trigger | Source |
|---|---|---|
| click | any button, tool, tab | synthesized sine blip with a high-passed noise tick |
| hover | pointer over a building button | synthesized short high sine |
| select | selecting a building, flag or road | synthesized two-note triangle chime |
| place | building order accepted | synthesized sub thump, rising tone and noise burst |
| road | road accepted | synthesized band-pass noise sweep with a saw glide |
| flag | flag placed or road started | synthesized FM metallic ping |
| demolish | demolish accepted | synthesized low-passed noise with a falling sine |
| err | rejected action | synthesized two descending detuned squares |
| newsite | any construction site appears | synthesized rising triangle |
| chime | own building completed | `sfx_built.mp3`, synthesized bell chord as fallback |
| laser | every shot in a visible duel | synthesized saw and square down-sweep through a band-pass |
| alarm | own building under attack, lost, HQ lost | `sfx_alarm.mp3`, synthesized klaxon as fallback |
| boom | building destroyed | `sfx_explosion1..3.mp3`, synthesized noise and sub drop as fallback |
| bigboom | HQ or fortress destroyed | the same explosions slowed to 0.78 to 0.86 of their rate, louder |
| capture | building changes owner, attack order sent | `sfx_capture.mp3`, synthesized rising arpeggio as fallback |
| chat | chat message from another player | synthesized two-note sine |
| win | enemy HQ destroyed | synthesized rising triangle arpeggio |

### 19.3 Controls and settings

- ♪ button in the top bar and in the main menu, and the key `M`, toggle the music.
- The in-game menu has music and effects switches with a volume slider each.
- Local storage keys: `nx_music` (music on or off), `nx_sound` (effects on or off), `nx_mvol` (music volume, default 0.55), `nx_svol` (effects volume, default 0.8).

### 19.4 Production pipeline

1. Composition prompts (`audio/gen.py`): every track prompt names mood, tempo, key, instruments, the arc of the piece and how it should evolve, plus a shared world description (Kessaria IV, robot colony, hypnotic, evolves every 16 bars, no vocals, no lyrics). No artist names are used.
2. Generation on Higgsfield: Sonilo Music (`sonilo_music`, duration in seconds, 7.5 credits per 120 s) for the tracks and stings, Seed Audio (`seed_audio`, WAV 44.1 kHz) for the effects and the ambience. Jobs run one after another, finished files are skipped, job JSON is kept in `audio/jobs/`.
3. Checks before use: a local whisper.cpp transcription of every track must return only music tags (no words), and spectrograms from FFmpeg (`showspectrumpic`) were reviewed for structure, gaps, clipping and abrupt endings. A one minute test track and four test effects were generated first.
4. Processing (`audio/process.py`, FFmpeg): leading silence removed, EBU R128 loudness normalisation (`loudnorm`, menu and calm -19 to -18 LUFS, war -17, stings -16 to -17, true peak -1.5 dB), 0.6 s fade in and a 5 s fade out (2.5 s for stings), MP3 160 kbps. Effects are peak normalised to -1 dBFS with a 0.35 s fade out, MP3 128 kbps. The ambience becomes a seamless loop: its last 3 seconds are crossfaded into its head and it is stored as mono 24 kHz WAV, because MP3 encoder padding would leave a gap at the loop point.
5. `public/assets/audio/manifest.json` lists tracks per mood with title and length, the stings and the effect files. nginx serves `/assets/audio/` from disk with range requests and the same 7 day cache as the other assets.
