# NEXARA: technologia

Ten dokument opisuje, jak zbudowana jest gra NEXARA: Kolonie Maszyn: symulację na serwerze, protokół sieciowy, klienta i renderer w przeglądarce, stronę startową, potok grafiki i wideo, testy oraz hosting. Opis kodu odnosi się do plików w tym repozytorium. Fakty o potoku grafiki i wideo, które nie znajdują się w repozytorium (wersje narzędzi, modele, przebieg pracy nad zwiastunem), pochodzą z notatek produkcyjnych projektu.

## 1. Stos w skrócie

| Warstwa | Technologia |
|---|---|
| Środowisko serwera | Node.js 18 lub nowszy (`engines` w `package.json`), testowane na Node 26 |
| Biblioteki serwera | moduły wbudowane `http`, `fs`, `path`, `crypto`; jedna zależność: `ws` ^8.23.4 |
| Transport | WebSocket na `/ws` z permessage-deflate, wiadomości JSON |
| Klient | czysty JavaScript w modułach IIFE, bez frameworka, bez bundlera, bez kroku budowania |
| Grafika | Canvas 2D, malowane sprite'y w formacie WebP z kanałem alfa |
| Dźwięk | silnik Web Audio API (`public/audio.js`), muzyka z Sonilo Music, efekty z Seed Audio i syntezy, obróbka w FFmpeg |
| Wspólne zasady | `shared/defs.js`, ładowany przez Node poleceniem `require`, a w przeglądarce jako `window.DEFS` |
| Strona startowa | HTML, CSS (animacje sterowane przewijaniem, `@property`, View Transitions, `<dialog>`), czysty JS |
| Fonty | Oxanium i Exo 2 (licencja SIL Open Font License), hostowane lokalnie jako WOFF2 |
| Grafika | Higgsfield CLI 1.2.2 z modelem GPT Image 2.6, Pillow do obróbki |
| Zwiastun | własny renderer previz w C++, FFmpeg, Nano Banana 3, Seedance 2.6 |
| Hosting | nginx, systemd, DNS w Cloudflare, certyfikaty Let's Encrypt przez certbot dns-cloudflare |

## 2. Architektura

```
 Przeglądarka (jedna karta)                          Proces Node.js (server/index.js)
+-------------------------------+                  +------------------------------------------+
| /           strona startowa   |   HTTP GET       |  http.createServer                       |
|  landing.js  /api/health      | ---------------> |   pliki statyczne z public/              |
|              /api/leaderboard |                  |   /shared/defs.js, /api/health,          |
+-------------------------------+                  |   /api/leaderboard, zakresy MP4          |
| /play       klient gry        |                  |                                          |
|  app.js   lobby, HUD, wejście |   WebSocket /ws  |  WebSocketServer (ws)                    |
|  render.js renderer Canvas    | <==============> |   klienci, tokeny, lobby, pokoje, czat   |
|  defs.js  wspólne zasady      |   wiadomości JSON|                                          |
+-------------------------------+                  |  na pokój: setInterval(100 ms / speed)   |
                                                   |    AI.tick()  (server/ai.js)             |
                                                   |    Game.tick() (server/game.js)          |
                                                   |    co 2. tick: snapshot dla klienta      |
                                                   |                                          |
                                                   |  data/leaderboard.json                   |
                                                   +------------------------------------------+

 Produkcja:  klient --HTTPS/WSS--> nginx :443 --/ws, /--> 127.0.0.1:8130 (systemd: nexara)
                                       \--/assets/--> /opt/nexara/public/assets (z dysku)
```

Serwer jest autorytatywny. Klienci wysyłają zamiary (komendy) i odbierają stan (snapshoty). Klient ma kopię zasad stawiania tylko po to, żeby pokazać dozwolone pola i podgląd drogi; serwer ponownie sprawdza każdą komendę.

## 3. Mapa repozytorium

| Ścieżka | Rola |
|---|---|
| `shared/defs.js` | kody terenu i minerałów, towary, budynki, zapas startowy, kolory graczy, stałe `CFG` |
| `server/game.js` | klasa `Game`: generowanie mapy, encje, komendy, trasy, ekonomia, jednostki, terytorium, walka, serializacja |
| `server/ai.js` | klasa `AI` z trzema zestawami parametrów trudności |
| `server/index.js` | serwer HTTP, serwer WebSocket, lobby, pokoje, pętla gry, snapshoty, powrót do gry, ranking |
| `public/play.html` | znaczniki strony gry (menu, lobby, pokój, ekran gry) |
| `public/app.js` | klient gry: tłumaczenia, sieć, interfejs lobby, sterowanie, HUD, dźwięki, cele |
| `public/render.js` | renderer v2 |
| `public/audio.js` | silnik dźwięku: adaptacyjna muzyka, tło, efekty z próbek i syntezy |
| `audio/` | potok muzyki i efektów (`gen.py` generowanie, `process.py` głośność i kodowanie) |
| `public/style.css` | style interfejsu gry |
| `public/index.html`, `landing.css`, `landing.js` | strona startowa |
| `public/assets/` | sprite'y, grafiki kluczowe, fonty, zwiastun |
| `public/docs/index.html` | ta dokumentacja jako strona WWW, generowana |
| `docs/` | źródła Markdown i `build.py` |
| `art/gen.py`, `art/process.py` | generowanie i obróbka sprite'ów oraz grafik kluczowych |
| `test/` | `sim.js`, `combat.js`, `e2e.js`, `smoke.js`, `spectate-host.js` |
| `deploy/` | `nginx.conf`, `nexara.service`, `publish.sh`, `cf_dns.py` |
| `data/` | dane w czasie działania (`leaderboard.json`), poza gitem |

## 4. Symulacja (server/game.js)

### 4.1 Układ danych

Stan każdego pola przechowują tablice typowane o rozmiarze W × H:

| Tablica | Typ | Zawartość |
|---|---|---|
| `terrain` | Uint8Array | kod terenu od 0 do 4 |
| `res` | Int16Array | punkty wzrostu drzewa albo ładunki skały |
| `mineral` | Uint8Array | 0 brak, 1 ruda, 2 kryształ |
| `mineAmt` | Int16Array | ładunki pozostałe na polu górskim |
| `owner` | Int8Array | indeks gracza albo −1 |
| `bAt`, `fAt`, `rAt` | Int32Array | identyfikator budynku, flagi albo drogi na polu |

Encje są przechowywane w obiektach `Map` z kolejnymi liczbowymi identyfikatorami: `buildings`, `flags`, `roads`, `units`, `goods`. Flaga zna swoje pole, swoje towary (tablica identyfikatorów), swoje drogi i swój budynek. Droga zna flagi końcowe `a` i `b`, pełną ścieżkę pól i swojego przewoźnika. Pojedynki są trzymane w tablicy.

### 4.2 Losowość i determinizm

Cała losowość gry korzysta z jednego generatora z ziarnem, mulberry32, tworzonego z ziarna pokoju: generowanie mapy, wybór celu przez siewnik, rzuty w walce i losowe decyzje AI. Ziarno pochodzi z `crypto.randomInt(1, 2^31)` przy starcie pokoju. Przy tym samym ziarnie i tych samych komendach w tych samych tickach symulacja daje ten sam wynik. Testy bez interfejsu korzystają z tego, podając stałe ziarna.

### 4.3 Generowanie mapy

`noise(scale, rnd)` wypełnia rzadką siatkę losowych wartości (jedna na `scale` pól, plus margines) i interpoluje ją dwuliniowo z wagami smoothstep `t² (3 − 2t)`. Powstaje pięć warstw o skalach 11, 5, 6, 4 i 3. Progi, wodny brzeg, sześć pozycji startowych i lustrzany zestaw startowy opisuje dokument z zasadami gry. Każda kwatera główna powstaje od razu jako aktywna, z flagą na polu poniżej, a potem raz liczone jest terytorium.

### 4.4 Przebieg ticku

`Game.tick()` wykonuje w tej kolejności:

1. co 5. tick: `economy()` (zamówienia, przydział towarów, wysyłanie jednostek)
2. `flagTick` dla każdej flagi (szukanie trasy dla czekających towarów, dostawa u celu)
3. `unitTick` dla każdej jednostki
4. `buildingTick` dla każdego budynku (budowa, produkcja, prace polowe, klonowanie, awanse za dane)
5. `combatTick()` (pojedynki i zdobywanie budynków)
6. co 10. tick: `growTick()` (drzewa)
7. co 20. tick: `checkElimination()`

Jednostki i budynki są przeglądane na kopiach kolekcji, więc encje tworzone albo usuwane w trakcie ticku nie psują pętli.

### 4.5 Trasy i szukanie ścieżek

| Funkcja | Graf | Algorytm | Zastosowanie |
|---|---|---|---|
| `route(destFlag)` | flagi i odcinki dróg | Dijkstra od celu, kolejka priorytetowa na tablicy, koszt krawędzi = kroki + 1 | trasy towarów, wybór magazynu, łączność |
| `tilePath(from, to)` | ten sam | rozwija trasę na pola | ścieżki budowniczych, pracowników, przewoźników, żołnierzy |
| `walkPath(from, to)` | wszystkie pola poza wodą | przeszukiwanie wszerz | pracownicy polowi, atakujący, wracające roboty |
| `autoConnect(flag)` | wolne pola pod drogę | przeszukiwanie wszerz do najbliższej połączonej flagi albo drogi | automatyczne drogi, AI |

Wyniki `route()` są trzymane w `routeCache` osobno dla każdej flagi docelowej. Każda zmiana drogi wywołuje `roadsChanged()`, które zwiększa `roadVersion` i czyści pamięć podręczną.

### 4.6 Dopasowanie w ekonomii

`economy()` buduje dla każdego gracza listę zamówień (budowa, surowce dla produkcji, pakiety danych dla budynków wojskowych), sortuje ją według priorytetu i zmiennego klucza i obsługuje do 40 sztuk na gracza w jednym przejściu. Dla każdej sztuki porównuje luźne towary na flagach z zapasem magazynów według odległości trasy (odległość do magazynu plus 2). Towar z zapasu powstaje na fladze magazynu z ustawionym celem. `setDest()` utrzymuje spójne liczniki `incoming` budynków, więc żadne zamówienie nie jest obsłużone dwa razy. Potem wysyła budowniczych, pracowników, żołnierzy i przewoźników, a każdy towar bez celu kieruje do najbliższego magazynu.

### 4.7 Jednostki

| Rodzaj | Porusza się po | Prędkość (pola na tick) | Staje się |
|---|---|---|---|
| `builder` | ścieżce drogowej, potem zostaje na budowie | 0,30 | `worker` ukończonego budynku albo wraca |
| `worker` | ścieżce drogowej, potem w środku; prace polowe przez `walkPath` | 0,30 | zostaje |
| `carrierWalk` | ścieżce drogowej do swojego odcinka | 0,30 | `carrier` |
| `carrier` | tylko swoim odcinku drogi | 0,34 | zostaje |
| `soldier` | ścieżce drogowej do budynku wojskowego | 0,30 | wpis w garnizonie (liczba poziomu) |
| `attacker` | `walkPath` do miejsca przy fladze celu | 0,33 | uczestnik pojedynku, wpis w garnizonie albo `returning` |
| `returning` | `walkPath` do domu | 0,30 | wpis w garnizonie albo robot w magazynie |

Garnizony i zapasy robotów w magazynach to tablice liczb poziomów, a nie obiekty jednostek. Dzięki temu budynki są tanie w obsłudze i właśnie dlatego obrońcy wracają w pełni sił po wygranym pojedynku.

### 4.8 Terytorium

`recomputeTerritory()` przechodzi przez każde pole, zostawia je obecnemu właścicielowi, jeśli ten wciąż je pokrywa, a w przeciwnym razie przypisuje najbliższemu pokrywającemu budynkowi (kwadrat odległości euklidesowej wobec promienia), wymusza właściciela pól budynków zajmujących teren i ich flag, zwiększa `terrVersion`, usuwa drogi, budynki i flagi na obcej ziemi oraz aktualizuje liczbę pól i statystykę `maxLand`. Koszt rośnie proporcjonalnie do liczby pól razy liczby budynków zajmujących teren; obliczenie uruchamia się tylko przy zdarzeniach opisanych w zasadach gry, a nie w każdym ticku.

### 4.9 Walka

`cmdAttack` zbiera źródła w zasięgu `ATTACK_RANGE` (16), tworzy jednostki atakujące z rozłożonym w czasie startem i po dotarciu dopisuje je do kolejki `attackers` celu. `combatTick` utrzymuje najwyżej jeden pojedynek na cel, co 6 ticków rozstrzyga rundę według wzoru z zasad gry przy użyciu wspólnego generatora i wywołuje `capture()`, gdy garnizon jest pusty. `capture()` niszczy kwaterę główną albo przenosi własność budynku wojskowego, a potem przelicza terytorium.

### 4.10 API komend

`Game.command(indeksGracza, c)` to jedyny punkt wejścia dla ludzi i AI. Odrzuca komendy od wyeliminowanych graczy i po końcu gry oraz przechwytuje wyjątki (zapisuje je w logu i odpowiada `err: 'error'`).

| `c.t` | Pola | Pola wyniku |
|---|---|---|
| `build` | `type`, `x`, `y`, `auto` (logiczne) | `ok`, `id`, `road` (true, false albo null) lub `err` |
| `road` | `path` (tablica indeksów pól) | `ok`, `id` lub `err` |
| `flag` | `tile` | `ok`, `id` lub `err` |
| `demolish` | `tile` | `ok` |
| `attack` | `target` (identyfikator budynku), `n` | `ok`, `sent` lub `err` |
| `connect` | `flag` | `ok`, opcjonalnie `already`, lub `err` |
| `pause` | `id` | `ok` |
| `surrender` | brak | `ok` |

Indeks pola to `y × W + x`. Wszystkie pola liczbowe są rzutowane przez `| 0`.

### 4.11 Serializacja

- `staticState()`: rozmiar mapy, ziarno, teren i minerały jako ciągi cyfr, lista graczy.
- `snapshotBase(ostatniaWersjaDróg, ostatniaWersjaTerytorium)`: dynamiczny świat w zwartych tablicach (zob. punkt 7.5).
- `privateState(p)`: dane widoczne tylko dla właściciela: sumy, szczegóły budynków i kolejka zdarzeń, która jest opróżniana przy odczycie.
- `clearDirty()`: czyści listę zmienionych pól terenu po rundzie snapshotów.

## 5. AI (server/ai.js)

`new AI(game, indeksGracza, poziom)` przechowuje odwołanie do gry i zestaw parametrów (`every`, `grace`, `ratio`, `maxSites`, `milRate`). Pętla pokoju wywołuje `tick()` przed każdym tickiem gry, a ono uruchamia `think()` tylko według własnego harmonogramu. `think()` wydaje komendy przez `game.command()` i łączy flagi przez `game.autoConnect()`, tę samą funkcję, która obsługuje komendę `connect`. Czyta pełny stan gry; w NEXARZE nie ma ukrytych informacji. Reguły decyzji opisuje dokument z zasadami gry.

## 6. Serwer (server/index.js)

### 6.1 HTTP

| Ścieżka | Odpowiedź |
|---|---|
| `/api/health` | `{ ok: true, rooms, clients, uptime }` (czas działania w pełnych sekundach) |
| `/api/leaderboard` | 50 najlepszych wpisów `{ name, games, wins, kills, conquered, display }`, według wygranych, potem gier |
| `/` | `public/index.html` (strona startowa) |
| `/play`, `/play/` | `public/play.html` (gra) |
| `/docs` | przekierowanie 301 na `/docs/` |
| każda ścieżka zakończona `/` | `index.html` tego katalogu |
| `/shared/defs.js` | `shared/defs.js` |
| `*.mp4` | strumień z `Accept-Ranges: bytes`, odpowiedź 206 na żądania `Range`, `Cache-Control: public, max-age=86400` |
| pozostałe pliki | z `public/`, `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` |

Ścieżki są dekodowane, normalizowane i sprawdzane, czy nie wychodzą poza `public/` (inaczej 403). Tabela typów MIME obejmuje HTML, JS, CSS, SVG, PNG, ICO, JSON, manifest aplikacji, WebP, JPEG, MP4, WebM, VTT, WOFF2 i Markdown.

### 6.2 Serwer WebSocket

`new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024, perMessageDeflate: { threshold: 512 } })`: wiadomości do 64 KiB, kompresja dla treści od 512 bajtów. Po połączeniu serwer tworzy rekord klienta z losowym 6-bajtowym identyfikatorem szesnastkowym i wysyła `{ t: 'hi', v: 1 }`.

Każda przychodząca wiadomość liczy się do limitu 40 wiadomości na sekundę na połączenie (okno zeruje się, gdy minie ponad 1000 ms); wiadomości ponad limit są po cichu odrzucane. Wiadomości, które nie są poprawnym JSON-em albo nie mają pola tekstowego `t`, są ignorowane.

Co 15 sekund działa heartbeat: połączenia, które nie odpowiedziały na poprzedni ping, są zrywane, a pozostałe dostają kolejny ping. Ten sam timer usuwa rekordy klientów, którzy są offline dłużej niż 5 minut, i zamyka pokoje, w których nie ma już połączonego człowieka.

### 6.3 Pokoje

Pokój ma identyfikator (kolejny numer), nazwę, hosta, stan (`lobby`, `playing`, `over`), maksymalną liczbę graczy (od 2 do 6), prędkość, znacznik prywatności, sloty, obserwatorów, czat, obiekt `Game`, swoje AI i timer. Serwer pozwala na najwyżej `NX_MAX_ROOMS` pokoi (domyślnie 60). Slot to `{ type: 'human', cid, name, color }` albo `{ type: 'ai', name, difficulty, color }`. Nazwy AI są brane po kolei z listy NEURA-7, AXIOM, KRONOS AI, VEGA-3, OMNICORE, HALCYON, SYNAPSE, ORBITAL-9, QUANTA i HELIX.

Dołączenie do pokoju, który nie jest w stanie lobby, czyni klienta obserwatorem. Opuszczenie pokoju w lobby usuwa slot (rola hosta przechodzi na kolejnego człowieka); opuszczenie trwającej gry oznacza slot jako opuszczony i go zachowuje. Pokój jest zamykany, gdy nie został w nim żaden slot człowieka z połączonym klientem.

### 6.4 Pętla gry

`startGame()` tworzy `Game` z losowym ziarnem, tworzy po jednym `AI` na slot AI, wysyła `start` do każdego gracza i obserwatora i planuje `setInterval(loop, Math.round(100 / speed))`. Każde wywołanie `loop()`:

1. kończy się od razu, gdy pokój jest wstrzymany
2. wykonuje `ai.tick()` dla każdego AI, a potem `game.tick()`
3. w co drugim ticku (i po końcu gry) buduje jeden bazowy snapshot i wysyła każdemu połączonemu klientowi jego kopię, dodając drogi i terytorium tylko wtedy, gdy klient nie widział jeszcze bieżącej wersji, a graczom dodając `priv`
4. czyści listę zmienionych pól i odrzuca kolejki zdarzeń graczy AI
5. po końcu gry wywołuje `finishGame()`
6. zapisuje w logu `room <id> slow tick <ms>`, gdy przebieg pętli trwał ponad 60 ms (sprawdzane co 50 ticków)

`finishGame()` zatrzymuje timer, aktualizuje ranking graczy ludzkich, asynchronicznie zapisuje `data/leaderboard.json` i rozsyła `over`.

### 6.5 Powrót do gry

Wiadomość `welcome` zawiera token (16 losowych bajtów szesnastkowo albo nieużywany token klienta). Klient zapisuje go w `localStorage` jako `nx_token` i wysyła w każdym `hello`. Gdy zamyka się gniazdo klienta w trwającej grze, serwer zachowuje rekord klienta i zapisuje czas. Jeśli nowe połączenie wyśle `hello` z tym tokenem, a stary rekord nie ma gniazda, nowe gniazdo przejmuje starą tożsamość: serwer wysyła `welcome` ze starym identyfikatorem, zdejmuje ze slotu znacznik opuszczenia, wysyła `room`, a dla trwającej gry nowy `start`, dzięki czemu klient odbudowuje pełny stan. Rekordy starsze niż 5 minut usuwa heartbeat.

### 6.6 Zmienne środowiskowe

| Zmienna | Domyślnie | Przeznaczenie |
|---|---|---|
| `PORT` | 8130 | port HTTP i WebSocket |
| `HOST` | 0.0.0.0 | adres nasłuchu (produkcja: 127.0.0.1) |
| `NX_MAX_ROOMS` | 60 | limit pokoi |
| `NX_MAX_SPEED` | brak | furtka testowa: wartość większa niż 3 zostaje dodana do dozwolonych prędkości |

## 7. Protokół sieciowy

Wszystkie wiadomości to obiekty JSON z polem tekstowym `t`.

### 7.1 Od klienta do serwera

| `t` | Pola | Działanie |
|---|---|---|
| `hello` | `name`, `token` | ustawia pseudonim (do 18 znaków), przywraca sesję albo nadaje nowy token |
| `rooms` | brak | prosi o listę publicznych pokoi |
| `create` | `name`, `max`, `priv` | tworzy pokój (nazwa do 32 znaków, od 2 do 6 graczy, domyślnie 4) i do niego dołącza |
| `join` | `id` | dołącza do pokoju w lobby albo ogląda trwającą grę |
| `leave` | brak | opuszcza bieżący pokój |
| `quick` | `ais`, `difficulty` | tworzy prywatny pokój z 1 do 5 AI i od razu startuje |
| `addai` | `difficulty` | tylko host, tylko w lobby: dodaje slot AI |
| `kick` | `i` | tylko host, tylko w lobby: usuwa slot `i` |
| `color` | `color` | tylko w lobby: wybiera nieużywany kolor gracza |
| `settings` | `speed` | tylko host: ustawia prędkość 1, 1,5, 2 albo 3 |
| `start` | brak | tylko host: startuje przy co najmniej 2 slotach |
| `pause` | brak | przełącza pauzę, tylko w pokojach z dokładnie jednym człowiekiem |
| `cmd` | `c`, `q` | komenda gry `c` (punkt 4.10), `q` to numer kolejny nadany przez klienta |
| `chat` | `text` | czat pokoju albo, poza pokojem, czat globalny (do 200 znaków) |
| `ping` | `ts` | odpowiedź `pong` |

### 7.2 Od serwera do klienta

| `t` | Pola |
|---|---|
| `hi` | `v` (wersja protokołu 1) |
| `welcome` | `id`, `token`, `name` |
| `rooms` | `rooms`: tablica obiektów pokoju |
| `gchat` | `list`: wiadomości czatu, `add`: true przy dopisywaniu |
| `room` | `room`: obiekt pokoju |
| `start` | `me` (indeks gracza, −1 dla obserwatorów), `static`, `room`, `solo` |
| `snap` | snapshot (punkt 7.5) |
| `res` | `q`, `res` (wynik komendy) |
| `chat` | `msg`: `{ from, text, color, ts }` |
| `paused` | `v` (logiczne) |
| `kicked` | brak |
| `error` | `m`: `busy`, `full` albo `noroom` |
| `over` | `winner`, `stats` (dla każdego gracza: `name`, `color`, `alive`, `ai`, `built`, `produced`, `kills`, `losses`, `conquered`, `maxLand`, `land`), `ticks` |
| `pong` | `ts` |

Obiekt pokoju: `{ id, name, host, state, max, speed, priv, slots: [{ type, name, difficulty, color, online, cid }] }`.

### 7.3 Mapa statyczna (`start.static`)

| Pole | Zawartość |
|---|---|
| `W`, `H` | rozmiar mapy |
| `seed` | ziarno mapy |
| `terrain` | ciąg z jedną cyfrą na pole (kod terenu) |
| `mineral` | ciąg z jedną cyfrą na pole (kod minerału) |
| `tree` | ciąg z jedną cyfrą na pole: 0 małe drzewo albo brak, 1 średnie, 2 pełne |
| `players` | `[{ idx, name, color, ai }]` |

### 7.4 Interpolacja

Snapshoty przychodzą co 2 ticki, czyli co 200 ms przy 1×. Klient mierzy rzeczywisty odstęp średnią wykładniczą (0,7 starej wartości, 0,3 nowej, w granicach od 60 do 500 ms) i interpoluje położenie jednostek między poprzednim a bieżącym snapshotem. Jednostki, które między snapshotami przesunęły się o ponad 3 pola, przeskakują zamiast się przesuwać.

### 7.5 Snapshot (`snap`)

| Pole | Kiedy | Format |
|---|---|---|
| `tick` | zawsze | numer ticku |
| `b` | zawsze | budynki: `[id, typ, właściciel, x, y, aktywny (0 lub 1), postęp %, wielkość garnizonu, ma pracownika, wstrzymany]` |
| `f` | zawsze | flagi: `[id, właściciel, pole, [indeksy towarów]]` |
| `u` | zawsze | jednostki poza budynkami: `[id, rodzaj, właściciel, x × 20, y × 20, indeks niesionego towaru albo −1, poziom, walczy]` |
| `d` | zawsze | pojedynki: `[x, y, właściciel obrońcy, właściciel atakującego, bity trafień, ułamek hp obrońcy, ułamek hp atakującego]` |
| `pl` | zawsze | gracze: `[żyje, teren, budynki, zniszczenia, podboje]` |
| `rv`, `r` | gdy wersja dróg u klienta jest stara | drogi: `[id, właściciel, flaga a, flaga b, [pola], ma przewoźnika]` |
| `tv`, `own` | gdy wersja terytorium u klienta jest stara | ciąg właścicieli: jeden znak na pole, `.` dla nikogo, w pozostałych przypadkach cyfra gracza |
| `td` | gdy zmienił się teren | `[pole, teren, stan]`, stan to etap wzrostu dla drzew, w pozostałych przypadkach wartość `res` |
| `over` | na koniec gry | `{ winner, stats }` |
| `priv` | tylko gracze | stan prywatny (punkt 7.6) |

Rodzaje jednostek: `c` przewoźnik (także w drodze na swój odcinek), `w` pracownik, `b` budowniczy, `s` żołnierz, `a` atakujący albo wracający robot. Indeksy towarów odnoszą się do kolejności `GOOD_LIST`: biomass, polymer, silicate, water, energy, ore, crystal, alloy, chip, data, bot, robot. Położenia są mnożone przez 20 i zaokrąglane do liczb całkowitych. Postęp oznacza postęp budowy dla placów budowy i postęp cyklu dla budynków produkcyjnych. W pojedynkach bit 1 oznacza trafienie atakującego, a bit 2 trafienie obrońcy.

### 7.6 Stan prywatny (`priv`)

`{ me, tot, own, ev }`:

- `tot`: `{ stock, robots, levels, population }`. `stock` sumuje wszystkie magazyny, `robots` liczy roboty w magazynach, garnizonach i w drodze, `levels` to liczba robotów na każdym poziomie od 0 do 4, `population` to wolne drony plus przewoźnicy, pracownicy i budowniczowie.
- `own`: dla każdego własnego budynku. Place budowy: `need`, `del` (dostarczone), `builder` (0 brak, 1 na miejscu, 2 w drodze). Aktywne budynki: `in` (zapas surowców), dla budynków wojskowych `sold` (poziomy), `data`, `coming`; dla magazynów `stock` i `rob` (posortowane poziomy); do tego `dep` (wyczerpany), `wait` (czeka na surowce), `wk` (pracownik 0, 1 albo 2). Zawsze `conn` (połączony z magazynem).
- `ev`: zdarzenia `{ m, x, y, t }` od ostatniego snapshotu. Komunikaty: `occupied`, `built:<typ>`, `underattack`, `lost`, `conquered`, `hqlost`, `hqdestroyed`, `eliminated:<indeks gracza>`. Serwer trzyma najwyżej 60 niedostarczonych zdarzeń na gracza.

## 8. Klient gry (public/app.js)

- Jedno wyrażenie IIFE w trybie ścisłym. `window.DEFS` dostarcza wspólne zasady.
- Tłumaczenia: słownik z tekstami polskimi i angielskimi, atrybuty `data-t` w statycznych znacznikach, język zapisany w `localStorage` (`nx_lang`), domyślnie według `navigator.language`.
- Stan: jeden obiekt `S` z tablicami typowanymi dla terenu, minerałów, etapów wzrostu drzew, właścicieli i wyszukiwania budynków, flag i dróg oraz z obiektami `Map` dla encji, odbudowywanymi z każdego snapshotu.
- Sieć: `connect()` otwiera `wss://` albo `ws://` na bieżącym hoście, po otwarciu wysyła `hello`, a po zamknięciu ponawia próbę po 2 sekundach. `cmd()` numeruje każdą komendę i trzyma mapę funkcji zwrotnych dla odpowiedzi `res`; nieudane komendy pokazują przetłumaczony komunikat.
- Kopia zasad: klienckie wersje `canFlag`, `roadFree` i `canBuild` wyznaczają zieloną nakładkę miejsc budowy; przeszukiwanie wszerz (do 120 pól) tworzy podgląd drogi.
- Sterowanie: Pointer Events z przechwytywaniem wskaźnika, przybliżanie szczypnięciem, przybliżanie kółkiem wokół kursora, przesuwanie klawiaturą z prędkością 700 pikseli ekranu na sekundę podzieloną przez przybliżenie, przeciąganie po minimapie.
- HUD: pasek surowców, liczniki populacji i robotów, lista graczy z terenem, cele, panel zaznaczenia z suwakiem ataku, dziennik zdarzeń, powiadomienia.
- Dźwięk: klient wywołuje silnik w `public/audio.js` (adaptacyjna muzyka i efekty, zob. rozdział 19); renderer zgłasza efekty w świecie przez `renderer.onFx`.
- Klucze w pamięci lokalnej: `nx_lang`, `nx_token`, `nx_nick`, `nx_sound`, `nx_music`, `nx_mvol`, `nx_svol`, `nx_gfx`.
- Furtka testowa: `window.__NX` udostępnia stan, `cmd` zwracające obietnicę, `canBuild`, `send`, funkcje przeliczania współrzędnych i `renderMs(n)`, które mierzy czas n klatek renderera.

## 9. Renderer v2 (public/render.js)

### 9.1 Warstwy i kolejność rysowania

Świat używa pól o boku 32 pikseli (`TS = 32`). Dwa płótna pozaekranowe o wymiarach W × 32 na H × 32 pikseli przechowują warstwy statyczne:

- teren: rysowany raz na starcie, potem tylko dla pól z listy `td`
- terytorium: rysowane od nowa, gdy przychodzi nowy ciąg właścicieli

Każda klatka (`requestAnimationFrame`):

1. czyszczenie kolorem `#04060b`, transformacja kamery (przybliżenie, gęstość pikseli urządzenia do 2, przesunięcie od wstrząsu ekranu)
2. płótno terenu
3. animowana woda na widocznych polach wody (mieszanie addytywne)
4. płótno terytorium
5. nakładka miejsc budowy (pulsujące zielone pola) w trybie budowy
6. drogi, potem podgląd drogi
7. flagi
8. przejście posortowane według y po widocznych rzędach: elementy terenu, budynki i jednostki każdego rzędu, tak aby obiekty z przodu zasłaniały te z tyłu
9. pojedynki, cząsteczki i efekty jednorazowe
10. narożniki pod kursorem, podgląd budynku z okręgiem promienia, okręgi zaznaczenia, okrąg zasięgu ataku (16 pól) dla zaznaczonego wrogiego budynku wojskowego, znacznik początku drogi, sygnały ataku
11. przestrzeń ekranu: unoszące się zarodniki i winieta
12. minimapa

Elementy terenu, woda, flagi i budynki są rysowane tylko dla pól w widoku (z małym marginesem); jednostki poza widokiem są pomijane.

### 9.2 Grunt

Płótno szumu z 8 pikselami na pole powstaje z szumu wartości opartego na funkcji skrótu, z trzema oktawami (okresy 22, 9 i 3 piksele, wagi 0,55, 0,3 i 0,15) i warstwą makro (okres 40), która zabarwia ciemny, łupkowo-morski regolit w stronę fioletu i rdzy. Każde pole kopiuje swój fragment 8 × 8 przeskalowany do 32 pikseli i dodaje drobne kamyki, z rzadka mikrokratery i słabą linię siatki pomiarowej. Pola wody dostają morski gradient i pasy piany na krawędziach przy lądzie, góry ciemnofioletową nakładkę, pola drzew miękką zieloną poświatę, a pola skał piaskową plamę.

### 9.3 Sprite'y i rysowanie zastępcze

Sprite'y są wczytywane z `/assets/sprites/<nazwa>.webp?v=2` dla 31 nazw: 19 typów budynków, 4 jednostek (`u_carrier`, `u_worker`, `u_builder`, `u_robot`) i 8 elementów terenu (`t_tree1`, `t_tree2`, `t_rock1`, `t_rock2`, `t_mount1`, `t_mount2`, `t_ore`, `t_crystal`). Gdy wszystkie się wczytają albo zawiodą, wywoływane jest zdarzenie `nx-sprites` i ikony menu budowy powstają od nowa. Każdy brakujący sprite zastępuje pierwotny rysunek wektorowy, więc w grę da się grać bez grafiki.

Budynki są rysowane o stałej szerokości w świecie gry (kwatera główna 92 px, Twierdza 80, Bastion 64, Odlewnia robotów 62, Posterunek 48, pozostałe od 54 do 58) z zachowaniem proporcji sprite'a. Elementy terenu mają losowe lustrzane odbicie zależne od skrótu pola, a drzewa dodatkowo delikatne kołysanie przez pochylenie i rozmiar zależny od etapu wzrostu (około 15, 27 albo 38 px). Ich cienie kontaktowe są malowane raz do statycznej warstwy terenu w `drawTile`, więc nie kosztują nic w każdej klatce.

Pamięć podręczna sprite'ów: `sp(name, width, flip)` raz przelicza sprite do dokładnego rozmiaru w pikselach ekranu dla bieżącego przybliżenia i gęstości pikseli (najpierw kolejne zmniejszenia o połowę, potem jedno przejście wysokiej jakości, wersje lustrzane zapisywane osobno). Każda klatka rysuje wtedy kopię niemal 1 : 1 zamiast zmniejszać obraz 288 px, a pamięć jest czyszczona przy każdej zmianie przybliżenia.

### 9.4 Efekty budynków

- podkładka świetlna drużyny: pulsująca elipsa w kolorze właściciela pod każdym budynkiem
- hologram budowy: pełny sprite z kryciem 16 %, zbudowana część odsłaniana od dołu według postępu, jasna linia skanowania na krawędzi, przerywana ramka, iskry i żółty pasek postępu
- oddychanie: pulsowanie skali o 0,8 %, gdy budynek produkcyjny pracuje
- poświata: kolory zależne od typu (fuzja żółta, huta pomarańczowa, kwatera główna cyjanowa, centrum danych magenta, fabryka chipów zielona, odlewnia robotów czerwona, kopalnia kryształów fioletowa, rafineria niebieska), kolor drużyny dla budynków wojskowych
- radiolatarnia kwatery głównej: rozszerzający się pierścień co 2,6 s
- radar wojskowy: obracający się wycinek o kącie 0,6 radiana i do 12 kropek garnizonu
- znaczki stanu: brak pracownika, brak połączenia (pulsujący czerwony), wstrzymanie, pasek postępu produkcji

### 9.5 Drogi, flagi i jednostki

Drogi są rysowane czterema pociągnięciami (cień, podłoże, przerywana faktura, rdzeń). Drogi z przewoźnikiem dostają addytywną poświatę i przerywaną linię w kolorze właściciela, której przesunięcie zmienia się w czasie, więc energia wygląda jak płynąca. Flagi to pylony radiolatarni z powiewającym proporczykiem, pulsującym światłem i towarami narysowanymi jako małe kolorowe skrzynki wokół podstawy.

Drony unoszą się z sinusoidalnym kołysaniem, mają poświatę silników w kolorze drużyny, w ruchu zostawiają smugi świetlne, lekko się przechylają w locie i niosą skrzynkę ładunku na linie. Roboty bojowe idą z lekkim podskokiem kroku, zwracają się w kierunku ruchu, rosną nieco z poziomem i pokazują żółte kropki poziomu. Pojedynki pokazują oba roboty zwrócone do siebie, paski wytrzymałości i naprzemienne promienie laserów z rozbłyskiem trafienia i iskrami.

### 9.6 Cząsteczki i efekty jednorazowe

| Cząsteczka | Zachowanie |
|---|---|
| `smoke` | powoli się wznosi, dryfuje i rośnie, od 2,6 do 3,6 s |
| `steam` | wznosi się i rośnie, od 1,6 do 2,2 s |
| `ember` | szybki rozprysk w górę, addytywnie |
| `spark` | promienisty rozbłysk, od 0,35 do 0,75 s, addytywnie |
| `bit` | małe wznoszące się kwadraty (fabryka chipów, centrum danych, kopalnia kryształów) |
| `spore` | powoli unoszące się drobiny (kombajn, siewnik, dojrzałe drzewa) |
| `dust` | niskie kłęby na boki (kamieniołom, kopalnia rudy) |
| `debris` | promienisty rozprysk z grawitacją, przy wybuchach |
| `trail` | krótkotrwałe punkty za lecącymi dronami |

Emitery są zdefiniowane dla typów budynków i działają tylko wtedy, gdy budynek pracuje (kwatera główna zawsze). Liczba cząsteczek jest ograniczona do 900 w wysokiej jakości i 250 w niskiej.

Renderer porównuje kolejne snapshoty (`diffBuildings`), żeby uruchamiać efekty bez dodatkowych wiadomości sieciowych: pierścień dla nowego placu budowy, jasny pierścień i iskry po ukończeniu budowy, dwa pierścienie i rozbłysk iskier w kolorze nowego właściciela po zdobyciu oraz wybuch z odłamkami, dymem i wstrząsem ekranu, gdy budynek znika (większy dla kwatery głównej i Twierdzy).

### 9.7 Atmosfera, minimapa, jakość

70 zarodników w przestrzeni ekranu unosi się w górę, a zapamiętana radialna winieta przyciemnia narożniki. Minimapa (płótno 180 × 180) jest odbudowywana najwyżej co 500 ms z `ImageData` z kolorami terenu zmieszanymi w 45 % z kolorem właściciela, a w każdej klatce rysuje znaczniki budynków, migające znaczniki pojedynków i prostokąt kamery.

Ustawienie `localStorage.nx_gfx = 'low'` włącza niską jakość: mniej cząsteczek, brak poświaty cząsteczek, brak unoszących się zarodników, brak smug dronów i brak iskier budowy.

## 10. Strona startowa (public/index.html, landing.css, landing.js)

- Treść: strona startowa wczytuje `/shared/defs.js`, więc nazwy budynków, opisy, koszty i łańcuch produkcji pochodzą z tych samych definicji co w grze.
- Język: teksty angielskie i polskie w `landing.js`, ten sam klucz `nx_lang` co w grze, nadpisanie przez `?lang=pl` albo `?lang=en`. Przełączenie działa wewnątrz `document.startViewTransition()`, jeśli przeglądarka to obsługuje.
- Animacje sterowane przewijaniem: elementy `.reveal` używają `animation-timeline: view()` z `animation-range: entry 0% cover 28%`; pasek nawigacji staje się nieprzezroczysty przez `animation-timeline: scroll()` na pierwszych 140 px; obrazy w sekcjach dzielonych dostają paralaksę przez oś czasu widoku. Bez tej obsługi `IntersectionObserver` (próg 0,12) dodaje klasę `.in`, a nasłuch przewijania przełącza pełny pasek nawigacji.
- Animowane obramowania: zarejestrowana właściwość własna (`@property --ang`, składnia `<angle>`) obraca stożkowy gradient wokół głównych przycisków (3,2 s na obrót), zamaskowany do pierścienia o grubości 2 px.
- Zwiastun: wyciszone, zapętlone `<video>`, które gra tylko wtedy, gdy jest widoczne w co najmniej 35 % (IntersectionObserver), przełącznik dźwięku i odtwarzacz w `<dialog>` otwierany przez `showModal()`, z animacją wejścia przez `@starting-style` i klatki kluczowe.
- Pole cząsteczek: pełnoekranowe płótno z 90 unoszącymi się zarodnikami (40 na ekranach węższych niż 700 px) i trzema smugami świetlnymi dronów w kolorach cyjan, magenta i żółtym. Zwalnia, gdy karta jest ukryta, i nie działa przy `prefers-reduced-motion`.
- Pochylenie 3D: karty obracają się do 4 stopni w stronę wskaźnika z `perspective(900px)`, tylko przy precyzyjnym wskaźniku i bez ograniczenia ruchu.
- Dane na żywo: `/api/health` (połączeni klienci i pokoje, odświeżane co 15 s, z animowanym liczeniem przez 900 ms) i `/api/leaderboard` (5 najlepszych).
- Łańcuch produkcji: trzy poziomy węzłów generowanych z definicji, połączonych krzywymi Béziera trzeciego stopnia w SVG z animowaną przerywaną linią.
- Styl: ciemne tło `#04060b`, akcenty cyjan `#00e5ff` i magenta `#ff3d7f`, szklane panele z `backdrop-filter: blur()`, efekt zakłóceń w tytule zbudowany z wycinków `::before` i `::after`, powolne przybliżanie obrazu w nagłówku.
- Stare linki z zaproszeniem `/?room=<id>` są przekierowywane na `/play?room=<id>`.

## 11. Strona dokumentacji

`docs/build.py` (tylko biblioteka standardowa Pythona 3) zamienia sześć plików Markdown z `docs/` na `public/docs/index.html`. Zawiera mały konwerter Markdown obsługujący nagłówki, akapity, listy, tabele, bloki kodu, cytaty, obrazy, pogrubienie, kursywę, linki i kod w tekście. Strona ma przyklejony spis treści dla każdego języka, przełącznik PL/EN zapisywany pod tym samym kluczem `nx_lang` co w grze, kotwice `#world`, `#gameplay` i `#technology` dla trzech części oraz linki do `/` i `/play`. Obrazy w Markdownie wskazują na `../public/assets/...`, więc wyświetlają się także na GitHubie; generator zamienia je na `/assets/...`. Po każdej zmianie dokumentu trzeba uruchomić `python3 docs/build.py`.

## 12. Potok grafiki

### 12.1 Sprite'y

- Generator: Higgsfield CLI 1.2.2, model GPT Image 2.6 (typ zadania `gpt_image_2_6`), jakość wysoka, 1024 × 1024, przezroczyste tło.
- Spójność: pierwszy sprite, kwatera główna, był przekazywany jako obraz referencyjny (`--image`, ustawiany przez zmienną środowiskową `REF` skryptu `art/gen.py`) dla wszystkich pozostałych sprite'ów, z początkiem promptu proszącym o zachowanie jego stylu, materiałów, oświetlenia i kąta kamery.
- Prompty: jeden wspólny blok stylu (widok trzy czwarte z góry pod kątem około 50 stopni, główne światło z lewej góry, szczotkowany metal, białe panele ceramiczne, ciemne szkło, małe świecące paski, przezroczyste tło, bez tekstu) plus jedno zdanie na obiekt; budynki dostają też fundament z ciemnych sześciokątnych płyt.
- Skrypt `art/gen.py`: wykonuje zadania po kolei, pomija pliki, które już są w `art/raw/`, ponawia do 3 razy (czeka 120 s po przekroczeniu limitu zapytań, 10 s w pozostałych przypadkach), zapisuje wynik JSON z CLI dla każdego zadania w `art/jobs/` i pobiera obraz w pełnym rozmiarze.
- Zestaw: 19 budynków, 4 jednostki (`u_carrier`, `u_worker`, `u_builder`, `u_robot`) i 8 elementów terenu (`t_tree1`, `t_tree2`, `t_rock1`, `t_rock2`, `t_mount1`, `t_mount2`, `t_ore`, `t_crystal`).
- Skrypt `art/process.py` (Pillow): wyznacza prostokąt obejmujący piksele z kanałem alfa powyżej 18 i przycina do niego, zmniejsza filtrem Lanczos do dłuższego boku 288 px (kwatera główna 384, Twierdza 352, jednostki 160), nigdy nie powiększa i zapisuje WebP z kanałem alfa w jakości 90 do `public/assets/sprites/`.

### 12.2 Grafiki kluczowe

Sześć obrazów (`k_hero`, `k_economy`, `k_war`, `k_ai`, `k_online`, `k_drones`) wygenerowano modelem GPT Image 2.6 w wysokiej jakości, w rozdzielczości 2K i proporcjach 16:9. `art/process.py` eksportuje każdy z nich do `public/assets/art/` w szerokości 1920 i 960 px jako WebP (jakość 84) i progresywny JPEG (jakość 86, optymalizowany).

## 13. Potok zwiastuna

Zwiastun promocyjny trwa 30 sekund i ma 8 ujęć przy 24 klatkach na sekundę (720 klatek).

1. Previz: najpierw powstała wersja z szarych brył, wyrenderowana naszym własnym rendererem motion guide, jednym plikiem C++ (`src/motionguide.cpp` w osobnym projekcie `motion-guide`), który działa na procesorze bez bibliotek. Kompiluje się go przez g++ (`c++ -O2 -std=c++17 -pthread`). Scenariusz `films/nexara.shots` opisuje scenę prostopadłościanami, walcami, kulami i grupami (cytadela kwatery głównej, drogi, fabryki, drony, cztery roboty, wrogi bastion, drzewa, góry) oraz ujęcia z obiektywem, torem kamery, punktem patrzenia, orbitą, śledzeniem obiektu, ruchami obiektów i krzywymi wygładzania. Renderer śledzi promienie do brył z cieniami od słońca, mgłą zależną od odległości i nadpróbkowaniem 2 × 2, dzieli wiersze między wszystkie wątki procesora i wypisuje surowe klatki RGB na standardowe wyjście, które FFmpeg koduje do `guide.mp4` w rozdzielczości 1280 × 720 (libx264, CRF 16, yuv420p). Ten sam przebieg zapisuje `plan.txt` z czasami ujęć i po jednej klatce z połowy każdego ujęcia. `--check 0.05` podaje najmniejszą odległość kamery od dowolnego obiektu w każdym ujęciu i oznacza ujęcia, w których kamera podchodzi bliżej niż na 0,05 m albo znajduje się wewnątrz obiektu.
2. Lista ujęć:

| Ujęcie | Czas | Treść |
|---|---|---|
| arrival | od 0,0 do 4,0 s | zejście z powietrza nad kolonię |
| hq | od 4,0 do 8,0 s | orbita wokół cytadeli kwatery głównej, startują dwa drony |
| convoy | od 8,0 do 12,0 s | lot za dronem towarowym wzdłuż drogi |
| chain | od 12,0 do 16,0 s | wznoszenie kamery wzdłuż komina huty |
| foundry | od 16,0 do 19,5 s | otwierają się wrota odlewni, wychodzi robot bojowy |
| march | od 19,5 do 23,5 s | nisko za robotami maszerującymi na bastion |
| assault | od 23,5 do 27,0 s | widok z boku na szturm bastionu |
| overview | od 27,0 do 30,0 s | wzlot do widoku z góry na cały sektor |

3. Klatki wyglądu: Nano Banana 3 (`nano_banana_3`, 2K, 16:9) przemalował wybrane klatki z previz na gotowe obrazy o tej samej kompozycji (`colony` z klatki hq, `factories` z klatki chain, `army` z klatki march).
4. Wideo końcowe: Seedance 2.6 (`seedance_2_6`) w trybie omni reference, z `guide.mp4` jako referencją wideo dla kamery, tempa i cięć oraz klatkami wyglądu jako referencjami obrazu dla stylu, w rozdzielczości 1080p, 30 sekund, z generowanym dźwiękiem. Prompt opisuje każde ujęcie z jego przedziałem czasu, miejsce (Kessaria IV o zmierzchu, gazowy olbrzym z pierścieniami, łupkowo-morski regolit, miętowozielone drzewa, fioletowe góry), kolory (gracz cyjan, wróg magenta) i oprawę dźwiękową, a także zabrania tekstu i logotypów.
5. Najpierw ujęcie testowe: 5 sekund wokół najtrudniejszego momentu (brama odlewni, wychodzący robot, twarde cięcie na marsz w 3,5 s) z jedną klatką wyglądu, żeby potwierdzić, że model trzyma się przewodnika, zanim zapłacimy za całość.
6. Weryfikacja pełnego ujęcia: wykrywanie cięć w FFmpeg (`select='gt(scene,0.12)'`) znalazło cięcia w 4, 8, 12, 16, 19,5, 23,5 i 27 s, zgodnie z `plan.txt` co do klatki; klatki przewodnika i filmu porównano parami w środku każdego ujęcia; `volumedetect` pokazał średnio -25,0 dB (prawdziwy dźwięk, nie cisza), a lokalna transkrypcja whisper.cpp zwróciła wyłącznie muzykę, więc w filmie nie ma przypadkowej mowy.
7. Wykończenie w FFmpeg: model oddaje HEVC, którego nie dekoduje każda przeglądarka, więc zwiastun jest kodowany ponownie do H.264 High (CRF 20, `+faststart`) z dźwiękiem AAC. Plansza tytułowa (NEXARA, MACHINE COLONIES · KOLONIE MASZYN, nexara.cssltd.ai) narysowana w Pillow fontem Oxanium pojawia się od 27,4 s, a dźwięk wycisza się przez ostatnie 0,8 s.
8. Publikacja: `public/assets/video/nexara-trailer.mp4` (1080p, w odtwarzaczu pełnoekranowym), `nexara-trailer-720.mp4` (720p, CRF 24, w wyciszonej pętli na stronie głównej) oraz `poster.jpg`/`poster.webp`, w produkcji serwowane przez nginx prosto z dysku z obsługą żądań zakresu.

## 14. Fonty

Oxanium (nagłówki, grubości 400, 600 i 800) i Exo 2 (tekst, grubości 400, 500 i 700) są hostowane lokalnie na licencji SIL Open Font License w `public/assets/fonts/`. Każda grubość jest podzielona na plik WOFF2 latin i latin-ext, wybierany przez `unicode-range`, z `font-display: swap`. `fonts.css` deklaruje wszystkie kroje. Podzbiór latin-ext obejmuje polskie znaki.

## 15. Budowanie, uruchamianie i testy

```
npm install
npm start                     # http://localhost:8130, PORT i HOST konfigurowalne
```

Gra nie ma kroku budowania. `npm run sim` uruchamia `node test/sim.js 2 30000`.

| Test | Polecenie | Co sprawdza |
|---|---|---|
| symulacja | `node test/sim.js [gracze] [ticki] [ziarno]` | gra AI przeciwko AI bez interfejsu, stan co 2000 ticków, czas całkowity i największy rozmiar snapshotu |
| walka | `node test/combat.js` | zasięg ataku, wysłanie robotów, zakaz ataku na własny budynek, pojedynki, zniszczenie kwatery głównej i zwycięstwo, licznik zniszczeń, zdobycie Posterunku z przejęciem własności i terytorium |
| zasady | `node test/rules.js` | równe zestawy startowe dla 2 do 6 graczy i kilku ziaren, pracownicy pól nigdy nie wybierają pól na terenie wroga, siewniki sadzą tylko na własnym terenie, gra AI na 12000 ticków dalej produkuje |
| limit wiadomości | `PORT=8133 node server/index.js` oraz `URL=ws://127.0.0.1:8133/ws node test/ratelimit.js` | najwyżej 40 odpowiedzi na serię 120 wiadomości, przed ponownym połączeniem i po nim, gdy przejmuje ono starą tożsamość |
| end-to-end | `PORT=8131 NX_MAX_SPEED=25 node server/index.js` oraz `URL=ws://127.0.0.1:8131/ws node test/e2e.js` | tokeny, tworzenie pokoju, lista w lobby, dołączanie, slot AI, start tylko przez hosta, snapshoty, przyjęta i odrzucona budowa, zakaz burzenia cudzych budynków, oczyszczanie czatu, powrót z tokenem, stan prywatny po powrocie, AI posiada teren, poddanie się, koniec gry ze zwycięstwem AI, aktualizacja rankingu |
| smoke | `node test/smoke.js` | na produkcji przez WSS: szybka gra z łatwym AI, docierają snapshoty, komenda budowy zostaje przyjęta |
| host obserwacji | `node test/spectate-host.js` | otwiera pokój AI przeciwko AI z prędkością 20 do kontroli wizualnej i wypisuje jego identyfikator |

## 16. Wdrożenie i hosting

- Kod: `deploy/publish.sh` kopiuje repozytorium przez `rsync -az --delete` (bez `node_modules`, `data`, `.git`, `art/raw`, `art/jobs` i `promo/work`) do `/opt/nexara` na serwerze WWW, którego adres i klucz SSH ustawiają zmienne `HOST` i `KEY`. Na serwerze tworzy w razie potrzeby użytkownika systemowego `nexara`, uruchamia `npm ci --omit=dev`, przygotowuje `data/`, instaluje i restartuje usługę systemd, a gdy istnieje certyfikat, instaluje konfigurację nginx, sprawdza ją przez `nginx -t` i przeładowuje nginx. Na koniec odpytuje `/api/health`.
- Proces: `deploy/nexara.service` uruchamia `/usr/bin/node server/index.js` jako użytkownik `nexara` z `PORT=8130` i `HOST=127.0.0.1`, po zakończeniu restartuje go po 3 s i jest utwardzony przez `NoNewPrivileges`, `ProtectSystem=strict` (zapisywalny tylko `/opt/nexara/data`), `ProtectHome` i `PrivateTmp`.
- Serwer WWW: `deploy/nginx.conf` przekierowuje HTTP na HTTPS z wyjątkiem wyzwań ACME, obsługuje HTTP/2 przez TLS 1.2 i 1.3 ze współdzieloną pamięcią sesji, ustawia HSTS (rok), `X-Content-Type-Options`, `X-Frame-Options: DENY` i `Referrer-Policy`, przekazuje `/ws` z nagłówkami Upgrade i godzinnymi limitami czasu, serwuje `/assets/` prosto z dysku z 7-dniową pamięcią podręczną, a resztę przekazuje do procesu Node.
- DNS: `deploy/cf_dns.py` tworzy albo aktualizuje rekord A `nexara.cssltd.ai` przez API Cloudflare, z wyłączonym proxy (tylko DNS) i TTL 300. Token API odczytuje z pliku poświadczeń certbota na serwerze.
- TLS: certyfikaty Let's Encrypt uzyskiwane przez certbot z wtyczką dns-cloudflare, odnawiane automatycznie.
- Po wdrożeniu: `node test/smoke.js` przeciwko działającej stronie.

## 17. Wydajność

Pomiary na komputerze deweloperskim z Node 26.10.0 (bez interfejsu, same AI, razem z serializacją snapshotu co drugi tick):

| Przebieg | Ticki | Czas | Na tick | Największy snapshot (JSON, bez kompresji, z drogami i terytorium) |
|---|---|---|---|---|
| `node test/sim.js 2 20000 1234` | 20000 | 3,87 s | około 0,19 ms | 14 240 bajtów |
| `node test/sim.js 4 12000 77` | 12000 | 3,77 s | około 0,31 ms | 22 754 bajty |

Budżet ticku przy 1× to 100 ms, więc w tych przebiegach symulacja zużywa wyraźnie mniej niż 1 % budżetu. Techniki, które utrzymują niski koszt:

- tablice typowane dla całego stanu pól, liczbowe identyfikatory, wyszukiwanie w `Map`
- pamięć podręczna tras dla każdej flagi docelowej, unieważniana tylko przy zmianie dróg
- terytorium przeliczane przy zdarzeniach, a nie w każdym ticku
- snapshoty co drugi tick; drogi i terytorium tylko wtedy, gdy ich wersja zmieniła się dla danego klienta; jeden bazowy snapshot oraz wspólne tablice dróg i terytorium w każdej rundzie dla wszystkich klientów
- jednostki w budynkach nie są serializowane; położenia są kwantowane do 1/20 pola
- permessage-deflate dla wiadomości od 512 bajtów
- klient: warstwy statyczne w płótnach pozaekranowych (teren i cienie obiektów), przerysowanie pojedynczych pól po zmianie, pomijanie obiektów poza widokiem, sprite'y przeskalowane z góry dla każdego przybliżenia, limity cząsteczek, gęstość pikseli ograniczona do 2, minimapa odbudowywana najwyżej dwa razy na sekundę, zapamiętana winieta, opcjonalna niska jakość i automatyczne przejście na niską jakość, gdy średnia klatka trwa dłużej niż 20 ms przez 150 kolejnych klatek

Uwagi dla współtwórców, wynikające z kodu: przeliczanie terytorium skaluje się z liczbą pól razy liczbą budynków zajmujących teren; kolejka priorytetowa w algorytmie Dijkstry to przeszukiwanie liniowe (wystarczające dla małych grafów flag na tych mapach); każda obsługiwana sztuka w przejściu ekonomii przegląda wszystkie towary w grze.

## 18. Bezpieczeństwo

- Wszystkie zasady gry są egzekwowane na serwerze; kopia zasad w kliencie służy tylko do wyświetlania.
- Tekst od użytkownika (pseudonimy, nazwy pokoi, czat) jest oczyszczany ze znaków sterujących oraz `<` i `>` i przycinany do 18, 32 albo 200 znaków. Klient zamienia na encje HTML cały tekst, który wstawia do strony.
- Przychodzące wiadomości WebSocket są ograniczone do 64 KiB, a każde połączenie do 40 wiadomości na sekundę. Ta sama procedura z limitem (`bindMessages`) jest podpinana, gdy gniazdo powracającego klienta przejmuje starą tożsamość, a przejęta tożsamość dziedziczy bieżące okno limitu, więc ponowne połączenie nie zeruje limitu ani go nie omija. `test/ratelimit.js` wysyła 120 wiadomości naraz przed ponownym połączeniem i po nim i za każdym razem oczekuje najwyżej 40 odpowiedzi.
- Ścieżki plików statycznych są normalizowane i ograniczone do `public/` (plus `shared/defs.js`).
- Tokeny mają 16 losowych bajtów, identyfikatory klientów 6 losowych bajtów.
- nginx dodaje HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` i `Referrer-Policy: same-origin`. Proces Node nasłuchuje tylko na localhost i działa jako użytkownik bez uprawnień z systemem plików tylko do odczytu.

## 19. Dźwięk i ścieżka dźwiękowa (public/audio.js, audio/)

### 19.1 Co słyszy gracz

- Adaptacyjna ścieżka dźwiękowa z trzema nastrojami: `menu` (lobby i menu), `calm` (rozbudowa kolonii) i `war` (walka). Klient przechodzi do `war`, gdy któryś budynek gracza bierze udział w pojedynku, przy zdarzeniach atak na budynek, utrata budynku, zdobycie budynku, utrata i zniszczenie kwatery oraz gdy gracz wyda rozkaz ataku. Wraca do `calm` 45 sekund po ostatnim takim zdarzeniu (sprawdzane co 2 sekundy).
- 9 utworów i 2 krótkie motywy, wszystkie instrumentalne:

| Nastrój | Tytuł | Plik | Długość |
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
| motyw | Victory | `sting_victory.mp3` | 14 s |
| motyw | Defeat | `sting_defeat.mp3` | 13 s |

- Lista w menu zawsze zaczyna się od motywu Kessaria IV, a potem sięga też po Dusk Over the Plains i Violet Crystal, żeby dłuższe czekanie w lobby nie zapętlało jednego utworu.
- Przeciw powtarzalności: każdy nastrój losuje utwory z worka, więc każdy utwór gra raz, zanim cokolwiek się powtórzy, a ostatni utwór nigdy nie otwiera kolejnego worka. W nastroju `calm` 30 % zmian utworu to oddech: muzyka wycisza się przez 6 sekund i przez kolejne 10 do 24 sekund gra tylko tło planety, zanim wejdzie następny utwór. Tytuł utworu pojawia się na kilka sekund u dołu ekranu.
- Pod muzyką w czasie rozgrywki gra zapętlone tło planety (wiatr, odległe maszyny, ciche trzaski).
- Efekty dźwiękowe interfejsu i zdarzeń w świecie, ustawione w stereo według miejsca na ekranie i cichsze, im dalej leżą poza widokiem.

### 19.2 Silnik

`public/audio.js` udostępnia `window.NXAudio` i korzysta wyłącznie z Web Audio API i elementów `<audio>`.

- Tor sygnału: odtwarzacze muzyki, szyna efektów i szyna tła spotykają się we wzmocnieniu głównym (0,9), za którym stoi `DynamicsCompressorNode` (próg -16 dB, kolano 12 dB, stosunek 3, atak 4 ms, zwolnienie 250 ms). Muzyka przechodzi przez wzmocnienie do przyciszania i filtr dolnoprzepustowy przed regulacją głośności. Efekty mają tor suchy i wysyłkę do `ConvolverNode`, którego odpowiedź impulsowa jest generowana w kodzie (2,4 s szumu stereo z wykładniczym wygaszaniem).
- Odtwarzanie muzyki: dwa odtwarzacze, każdy to element `<audio>` podłączony przez `createMediaElementSource`, więc długie utwory są strumieniowane, a nie dekodowane do pamięci. Następny utwór startuje 7 sekund przed końcem bieżącego. Przejścia są wykładnicze: 4 sekundy przy zmianie nastroju (2,5 sekundy przy wejściu w `war`), 6 sekund między utworami spokojnymi, 3 sekundy między utworami bitewnymi.
- Wytłumienie: gdy otwarte jest menu w grze albo baner pauzy, filtr dolnoprzepustowy muzyki schodzi do 700 Hz w 0,6 sekundy i wraca do 20 kHz po zamknięciu.
- Przyciszanie: głośne zdarzenia na ekranie ściszają muzykę na 1,4 sekundy: alarm o 6 dB, wybuch o 3 dB, wybuch kwatery lub twierdzy o 6 dB, zdobycie budynku o 4 dB.
- Położenie w stereo: zdarzenie w punkcie świata (x, y) jest przeliczane na ekran według kamery. Panorama to 0,7 poziomego odchylenia od środka, ograniczona do plus minus 0,85. Do 1,1 połowy ekranu od środka wzmocnienie wynosi 1, dalej `1 / (1 + 3·(d-1,1)²)`; poniżej 0,03 dźwięk jest pomijany. Dźwięki spoza widoku dostają 0,25 więcej pogłosu, więc brzmią z oddali.
- Limity: najwyżej 24 jednoczesne głosy syntezowane i minimalny odstęp dla każdego dźwięku (na przykład 55 ms dla laserów, 2,5 s dla alarmu).
- Zmienność: próbki grają z losową prędkością od 0,94 do 1,06 i losowym wariantem (trzy wybuchy), dźwięki syntezowane losują wysokość przy każdym wywołaniu.
- Odblokowanie: przeglądarki pozwalają na dźwięk dopiero po geście użytkownika, więc kontekst jest tworzony i wznawiany przy pierwszym `pointerdown`, `keydown` albo `touchstart`. Gdy karta jest ukryta, wzmocnienie główne schodzi do 0 w 0,6 sekundy i wraca po powrocie.

| Dźwięk | Wyzwalacz | Źródło |
|---|---|---|
| click | każdy przycisk, narzędzie, zakładka | syntezowany impuls sinusa z cichym trzaskiem szumu |
| hover | kursor nad przyciskiem budynku | syntezowany krótki wysoki sinus |
| select | zaznaczenie budynku, flagi albo drogi | syntezowany dwudźwięk trójkątny |
| place | przyjęte zlecenie budowy | syntezowane niskie uderzenie, wznoszący ton i krótki szum |
| road | przyjęta droga | syntezowany przestrajany szum pasmowy z glissandem piły |
| flag | postawiona flaga albo początek drogi | syntezowany metaliczny dźwięk FM |
| demolish | przyjęte burzenie | syntezowany szum dolnoprzepustowy z opadającym sinusem |
| err | odrzucona akcja | syntezowane dwa opadające, lekko rozstrojone prostokąty |
| newsite | pojawia się dowolny plac budowy | syntezowany wznoszący ton trójkątny |
| chime | ukończony własny budynek | `sfx_built.mp3`, zapasowo syntezowany akord dzwonków |
| laser | każdy strzał w widocznym pojedynku | syntezowana piła i prostokąt opadające przez filtr pasmowy |
| alarm | atak na własny budynek, jego utrata, utrata kwatery | `sfx_alarm.mp3`, zapasowo syntezowana syrena |
| boom | zniszczony budynek | `sfx_explosion1..3.mp3`, zapasowo syntezowany szum i opadający bas |
| bigboom | zniszczona kwatera albo twierdza | te same wybuchy spowolnione do 0,78 do 0,86, głośniej |
| capture | budynek zmienia właściciela, wysłany atak | `sfx_capture.mp3`, zapasowo syntezowane wznoszące arpeggio |
| chat | wiadomość od innego gracza | syntezowany dwudźwięk sinusa |
| win | zniszczona kwatera wroga | syntezowane wznoszące arpeggio trójkątne |

### 19.3 Sterowanie i ustawienia

- Przycisk ♪ na górnym pasku i w menu głównym oraz klawisz `M` włączają i wyłączają muzykę.
- Menu w grze ma przełączniki muzyki i efektów, każdy z suwakiem głośności.
- Klucze w pamięci lokalnej: `nx_music` (muzyka włączona albo nie), `nx_sound` (efekty włączone albo nie), `nx_mvol` (głośność muzyki, domyślnie 0,55), `nx_svol` (głośność efektów, domyślnie 0,8).

### 19.4 Produkcja

1. Prompty kompozycji (`audio/gen.py`): każdy opisuje nastrój, tempo, tonację, instrumenty, przebieg utworu i sposób, w jaki ma się zmieniać, a do tego wspólny opis świata (Kessaria IV, kolonia robotów, hipnotycznie, zmiana co 16 taktów, bez wokalu i tekstu). Nie pada żadne nazwisko artysty.
2. Generowanie w Higgsfield: Sonilo Music (`sonilo_music`, długość w sekundach, 7,5 kredytu za 120 s) dla utworów i motywów, Seed Audio (`seed_audio`, WAV 44,1 kHz) dla efektów i tła. Zadania idą po kolei, gotowe pliki są pomijane, JSON zadań zostaje w `audio/jobs/`.
3. Kontrola przed użyciem: lokalna transkrypcja whisper.cpp każdego utworu musi zwrócić wyłącznie znaczniki muzyki (żadnych słów), a spektrogramy z FFmpeg (`showspectrumpic`) zostały przejrzane pod kątem budowy, przerw, przesterowań i urwanych zakończeń. Najpierw powstał minutowy utwór testowy i cztery testowe efekty.
4. Obróbka (`audio/process.py`, FFmpeg): usunięcie ciszy na początku, normalizacja głośności EBU R128 (`loudnorm`, menu i utwory spokojne od -19 do -18 LUFS, bitewne -17, motywy od -16 do -17, szczyt rzeczywisty -1,5 dB), wejście 0,6 s i wyciszenie 5 s (2,5 s dla motywów), MP3 160 kb/s. Efekty są normalizowane do szczytu -1 dBFS z wyciszeniem 0,35 s, MP3 128 kb/s. Tło staje się pętlą bez szwu: jego ostatnie 3 sekundy są przenikane z początkiem i zapisywane jako WAV mono 24 kHz, bo wypełnienie kodera MP3 zostawiłoby przerwę w miejscu zapętlenia.
5. `public/assets/audio/manifest.json` wymienia utwory dla każdego nastroju z tytułem i długością, motywy i pliki efektów. nginx serwuje `/assets/audio/` prosto z dysku z obsługą żądań zakresu i tym samym 7-dniowym cache co inne zasoby.
