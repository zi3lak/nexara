# NEXARA: Machine Colonies

![NEXARA key art](public/assets/art/k_hero-1920.jpg)

**EN** · Real-time online economy and conquest strategy set in the year 2207, inspired by the classic The Settlers. Grow an autonomous robot colony on the alien world Kessaria IV: roads and transport drones, production chains, AI factories, territory and combat robots. Play in the browser, solo against AI or online with friends.

**PL** · Strategia ekonomiczna i wojenna online w czasie rzeczywistym, osadzona w roku 2207 i inspirowana klasycznym The Settlers. Rozbuduj autonomiczną kolonię robotów na obcej planecie Kessaria IV: drogi i drony transportowe, łańcuchy produkcji, fabryki AI, terytorium i roboty bojowe. Gra działa w przeglądarce, z AI albo online ze znajomymi.

* Play / Graj: https://nexara.cssltd.ai/play
* Website / Strona: https://nexara.cssltd.ai
* Trailer / Zwiastun: https://nexara.cssltd.ai/#trailer
* Documentation / Dokumentacja: https://nexara.cssltd.ai/docs/ and [docs/](docs/README.md)

## Quick start / Szybki start

```bash
npm install
npm start            # http://localhost:8130  (PORT=..., HOST=...)
```

Node.js 18 or newer (tested on Node 26). The only runtime dependency is `ws`.
Node.js 18 lub nowszy (testowane na Node 26). Jedyna zależność to `ws`.

| URL | EN | PL |
|---|---|---|
| `/` | landing page | strona główna |
| `/play` | the game client | klient gry |
| `/docs/` | world guide, rules and technology | przewodnik po świecie, zasady i technologia |
| `/ws` | WebSocket game server | serwer gry WebSocket |
| `/api/health`, `/api/leaderboard` | status and ranking JSON | status i ranking w JSON |

## Gameplay in short / Rozgrywka w skrócie

**EN**

* Roads and flags: every building has a flag, and each road segment between two flags is served by one transport drone. Goods are routed automatically (Dijkstra over the flag graph) to the buildings that need them, surplus goes to the nearest warehouse.
* Production chains: biomass to polymer, silicate, energy (solar array or hydro pump plus fusion reactor), ore plus energy to alloy, crystal plus energy to AI chip, alloy plus chip to combat robot, alloy plus polymer to worker drone, chip plus energy to data pack (robot upgrades, levels 0 to 4).
* Population: every building, construction site and road segment needs a worker drone. The headquarters clones drones slowly, the drone factory does it fast.
* Territory and combat: outpost, bastion and fortress widen your borders once garrisoned. Attacking sends robots from buildings within 16 tiles, duels depend on robot level. A captured building takes over the land and enemy buildings on it burn. A player without headquarters and military buildings is eliminated.
* AI on easy, normal and hard plays through the same command interface as humans.

**PL**

* Drogi i flagi: każdy budynek ma flagę, a każdy odcinek drogi między dwiema flagami obsługuje jeden dron transportowy. Towary są trasowane automatycznie (Dijkstra po grafie flag) do budynków, które ich potrzebują, a nadwyżki trafiają do najbliższego magazynu.
* Łańcuchy produkcji: biomasa w polimer, krzemian, energia (farma solarna albo pompa hydro i reaktor fuzyjny), ruda z energią w stop, kryształ z energią w chip AI, stop z chipem w robota bojowego, stop z polimerem w drona roboczego, chip z energią w pakiet danych (awans robotów, poziomy od 0 do 4).
* Populacja: każdy budynek, plac budowy i odcinek drogi potrzebuje drona roboczego. Kwatera główna klonuje drony powoli, fabryka dronów szybko.
* Terytorium i walka: posterunek, bastion i twierdza po obsadzeniu poszerzają granice. Atak wysyła roboty z budynków w promieniu 16 pól, pojedynki zależą od poziomu robotów. Zdobyty budynek przejmuje teren, a wrogie budynki na nim płoną. Gracz bez kwatery i budynków wojskowych odpada.
* AI na poziomach łatwy, normalny i trudny gra tym samym zestawem komend co ludzie.

Full rules with exact numbers / Pełne zasady z dokładnymi liczbami: [docs/GAMEPLAY.en.md](docs/GAMEPLAY.en.md), [docs/GAMEPLAY.pl.md](docs/GAMEPLAY.pl.md).

## Architecture / Architektura

| Path | EN | PL |
|---|---|---|
| `shared/defs.js` | buildings, goods and constants (server and client) | budynki, towary i stałe (serwer i klient) |
| `server/game.js` | authoritative simulation at 10 ticks/s: map, roads, logistics, production, territory, combat | autorytatywna symulacja 10 ticków/s: mapa, drogi, logistyka, produkcja, terytorium, walka |
| `server/ai.js` | computer opponent | przeciwnik komputerowy |
| `server/index.js` | HTTP and WebSocket (`/ws`): lobby, rooms, game loop, snapshots, reconnect, ranking | HTTP i WebSocket (`/ws`): lobby, pokoje, pętla gry, snapshoty, powrót do gry, ranking |
| `public/play.html`, `public/app.js` | game client: lobby, HUD, input, PL/EN | klient gry: lobby, HUD, sterowanie, PL/EN |
| `public/audio.js` | audio engine: adaptive soundtrack, ambience, effects | silnik dźwięku: adaptacyjna muzyka, tło, efekty |
| `public/render.js` | renderer v2: Canvas 2D, painted sprites, particles, light, y-sorted world | renderer v2: Canvas 2D, malowane sprite'y, cząsteczki, światło, świat sortowany po osi y |
| `public/index.html`, `landing.*` | landing page with scroll-driven animations | strona główna z animacjami sterowanymi przewijaniem |
| `public/docs/` | generated documentation site | wygenerowana strona dokumentacji |
| `art/` | sprite and key art pipeline (Higgsfield GPT Image 2.6, Pillow) | potok sprite'ów i grafik (Higgsfield GPT Image 2.6, Pillow) |
| `promo/motion-guide/` | C++ gray-box previz of the trailer and video prompts | prewizualizacja zwiastuna w C++ i prompty wideo |
| `tools/copycheck.py` | copy lint for user-visible text | kontrola typografii tekstów widocznych dla gracza |
| `deploy/` | nginx, systemd, publish script, Cloudflare DNS | nginx, systemd, skrypt publikacji, DNS Cloudflare |

Snapshots are sent 5 times per second with permessage-deflate; roads and territory only when they change. Refreshing the page during a match returns you to the same game (token in localStorage, 5 minutes).
Snapshoty idą 5 razy na sekundę z kompresją permessage-deflate, drogi i terytorium tylko po zmianie. Odświeżenie strony w trakcie gry wraca do tej samej rozgrywki (token w localStorage, 5 minut).

## Tests / Testy

```bash
node test/sim.js 2 40000 1234   # headless AI vs AI game / bezgłowa gra AI kontra AI
node test/combat.js             # combat, capture, game over / walka, zdobywanie, koniec gry
node test/rules.js              # fair start kits, borders for field workers / równe starty, granice dla pracowników pól
PORT=8131 NX_MAX_SPEED=25 node server/index.js &  URL=ws://127.0.0.1:8131/ws node test/e2e.js
PORT=8133 node server/index.js &  URL=ws://127.0.0.1:8133/ws node test/ratelimit.js
python3 tools/copycheck.py      # no em dashes, no spaced hyphens, no double spaces
```

## Art and trailer / Grafika i zwiastun

* Sprites: 19 buildings, 4 units and 8 terrain props generated with GPT Image 2.6 on Higgsfield (transparent background, the HQ sprite used as style reference), trimmed and converted to WebP by `art/process.py`.
* Sprite'y: 19 budynków, 4 jednostki i 8 elementów terenu wygenerowanych modelem GPT Image 2.6 w Higgsfield (przezroczyste tło, sprite kwatery głównej jako wzorzec stylu), przycięte i zapisane jako WebP przez `art/process.py`.
* Key art: 6 cinematic images in WebP and JPEG at 1920 and 960 px. / Grafiki: 6 kinowych ilustracji w WebP i JPEG, 1920 i 960 px.
* Trailer: 30 s, 8 shots. Camera, lenses and cuts were blocked first as a gray-box film rendered by a single-file C++ renderer (`promo/motion-guide/`), then filmed with Seedance 2.6 using that guide as the video reference.
* Zwiastun: 30 s, 8 ujęć. Kamerę, obiektywy i cięcia ustawiono najpierw w szarym filmie z prostych brył, renderowanym przez jednoplikowy renderer C++ (`promo/motion-guide/`), a potem nakręcono go modelem Seedance 2.6 z tym przewodnikiem jako referencją wideo.

## Sound and music / Dźwięk i muzyka

* Adaptive soundtrack: 9 instrumental tracks and 2 stings generated with Sonilo Music on Higgsfield, in three moods (menu, colony, battle) with crossfades, shuffle without repeats and short ambient breathers. Combat near your buildings switches to battle music, 45 s of quiet brings the colony music back. Music on/off: ♪ button or `M`, volumes in the menu.
* Adaptacyjna ścieżka dźwiękowa: 9 utworów instrumentalnych i 2 motywy z Sonilo Music w Higgsfield, w trzech nastrojach (menu, kolonia, bitwa) z przejściami, losowaniem bez powtórek i krótkimi oddechami tła. Walka przy Twoich budynkach włącza muzykę bitewną, 45 s spokoju przywraca muzykę kolonii. Muzyka wł./wył.: przycisk ♪ albo `M`, głośność w menu.
* Effects: 17 sounds, sampled (Seed Audio) and synthesized in Web Audio, placed in stereo by screen position, with ducking and reverb. / Efekty: 17 dźwięków z próbek (Seed Audio) i syntezy Web Audio, ustawionych w stereo według miejsca na ekranie, z przyciszaniem muzyki i pogłosem.
* Pipeline: `audio/gen.py` (generation), `audio/process.py` (loudness, MP3, seamless ambience loop), engine `public/audio.js`.

## Deployment / Wdrożenie (production: https://nexara.cssltd.ai)

* Host 188.245.246.208, code in `/opt/nexara`, systemd service `nexara` (user `nexara`, 127.0.0.1:8130), ranking data in `/opt/nexara/data/leaderboard.json`.
* nginx: `deploy/nginx.conf` to `/etc/nginx/sites-available/nexara.cssltd.ai` (WebSocket `/ws` with `proxy_read_timeout 3600s`, static `/assets/` served from disk with Range support and a 7 day cache).
* DNS: A record `nexara.cssltd.ai` to 188.245.246.208 (Cloudflare, not proxied), see `deploy/cf_dns.py`.
* TLS: certbot dns-cloudflare, renewed automatically.
* Update: `./deploy/publish.sh` (rsync, `npm ci`, restart, `nginx -t`, reload), then `node test/smoke.js`.

© 2026 CSSLTD · Company No. 16019829
