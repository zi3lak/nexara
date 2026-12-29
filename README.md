# NEXARA: Kolonie Maszyn / Machine Colonies

Futurystyczna strategia ekonomiczna czasu rzeczywistego inspirowana klasycznym **The Settlers**:
zamiast średniowiecza - rok 2207, autonomiczne drony, roboty bojowe i fabryki AI.
Pełna rozgrywka online (lobby, pokoje, zaproszenia linkiem, boty AI, czat, ranking) w przeglądarce.

## Uruchomienie

```bash
npm install
npm start            # http://localhost:8130  (PORT=..., HOST=...)
```

Wymagania: Node.js 18+ (testowane na 26). Jedyna zależność: `ws`.

## Rozgrywka

* **Drogi i flagi** - każdy budynek ma flagę; odcinek drogi między dwiema flagami obsługuje jeden dron
  transportowy. Towary są trasowane automatycznie (Dijkstra po grafie flag) do budynków, które ich potrzebują,
  a nadwyżki trafiają do najbliższego magazynu.
* **Łańcuchy produkcji**: biomasa → polimer, krzemian, energia (solar / pompa + reaktor fuzyjny),
  ruda + energia → stop, kryształ + energia → chip AI, stop + chip → robot bojowy,
  stop + polimer → dron roboczy, chip + energia → pakiet danych (awans robotów 0-4).
* **Populacja** - każdy budynek, plac budowy i odcinek drogi potrzebuje drona roboczego.
  Kwatera główna powoli klonuje drony, Fabryka dronów robi to szybko.
* **Terytorium i walka** - Posterunek / Bastion / Twierdza po obsadzeniu poszerzają granice.
  Atak na wrogi budynek wojskowy wysyła roboty z budynków w promieniu 16 pól; pojedynki zależą od poziomu.
  Zdobyty budynek przejmuje teren, wrogie budynki na nim płoną. Gracz bez kwatery i budynków wojskowych odpada.
* **AI** (łatwe / normalne / trudne) gra tym samym API komend co ludzie.

## Architektura

| Plik | Rola |
|---|---|
| `shared/defs.js` | definicje budynków, towarów, stałe (serwer + klient) |
| `server/game.js` | autorytatywna symulacja 10 ticków/s: mapa, drogi, logistyka, produkcja, terytorium, walka |
| `server/ai.js` | przeciwnik komputerowy |
| `server/index.js` | HTTP + WebSocket (`/ws`): lobby, pokoje, pętla gry, snapshoty, reconnect, ranking |
| `public/` | klient Canvas 2D: render, HUD, lobby, PL/EN |

Snapshoty 5/s (kompresja permessage-deflate), drogi i terytorium wysyłane tylko po zmianie.
Odświeżenie strony w trakcie gry wraca do tej samej rozgrywki (token w localStorage, 5 min).

## Testy

```bash
node test/sim.js 2 40000 1234   # bezgłowa gra AI vs AI
node test/combat.js             # walka, zdobywanie budynków, koniec gry
PORT=8131 NX_MAX_SPEED=25 node server/index.js &  URL=ws://127.0.0.1:8131/ws node test/e2e.js
```

## Wdrożenie (produkcja: https://nexara.cssltd.ai)

* Host: 188.245.246.208, kod w `/opt/nexara`, usługa systemd `nexara` (użytkownik `nexara`, 127.0.0.1:8130),
  dane rankingu w `/opt/nexara/data/leaderboard.json`.
* nginx: `deploy/nginx.conf` → `/etc/nginx/sites-available/nexara.cssltd.ai` (WebSocket `/ws`, `proxy_read_timeout 3600s`).
* DNS: rekord A `nexara.cssltd.ai` → 188.245.246.208 (Cloudflare, bez proxy) - `deploy/cf_dns.py`.
* TLS: certbot dns-cloudflare (`/root/.secrets/certbot/cloudflare.ini`), odnawiany automatycznie.
* Aktualizacja: `./deploy/publish.sh` (rsync + `npm ci` + restart + `nginx -t` + reload), potem `node test/smoke.js`.
