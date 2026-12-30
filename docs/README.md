# NEXARA documentation / dokumentacja

NEXARA: Machine Colonies (Kolonie Maszyn) is a real-time online economy and conquest strategy game in the browser. Live game: [nexara.cssltd.ai](https://nexara.cssltd.ai), play at [/play](https://nexara.cssltd.ai/play), web version of these documents at [/docs/](https://nexara.cssltd.ai/docs/).

NEXARA: Kolonie Maszyn to ekonomiczno-wojenna strategia czasu rzeczywistego online w przeglądarce. Gra działa pod adresem [nexara.cssltd.ai](https://nexara.cssltd.ai), rozgrywka pod [/play](https://nexara.cssltd.ai/play), a wersja WWW tych dokumentów pod [/docs/](https://nexara.cssltd.ai/docs/).

## Documents / Dokumenty

| Topic | English | Polski |
|---|---|---|
| World and lore / Świat i fabuła | [WORLD.en.md](WORLD.en.md) | [WORLD.pl.md](WORLD.pl.md) |
| Gameplay rules with exact numbers / Zasady gry z dokładnymi liczbami | [GAMEPLAY.en.md](GAMEPLAY.en.md) | [GAMEPLAY.pl.md](GAMEPLAY.pl.md) |
| Technology, protocol, pipelines, hosting / Technologia, protokół, potoki, hosting | [TECHNOLOGY.en.md](TECHNOLOGY.en.md) | [TECHNOLOGY.pl.md](TECHNOLOGY.pl.md) |

## Web page / Strona WWW

`public/docs/index.html` is generated from the six Markdown files by `docs/build.py` (Python 3, standard library only):

`public/docs/index.html` powstaje z sześciu plików Markdown przez `docs/build.py` (Python 3, tylko biblioteka standardowa):

```
python3 docs/build.py
```

Run it after every change to a document. The game server serves the page at `/docs/`.

Uruchom go po każdej zmianie dokumentu. Serwer gry udostępnia stronę pod `/docs/`.

## Sources / Źródła

All rules and numbers are taken from `shared/defs.js`, `server/game.js`, `server/ai.js`, `server/index.js`, `public/app.js` and `public/render.js`. If code and documents disagree, the code is correct and the documents need an update.

Wszystkie zasady i liczby pochodzą z plików `shared/defs.js`, `server/game.js`, `server/ai.js`, `server/index.js`, `public/app.js` i `public/render.js`. Jeśli kod i dokumenty się różnią, rację ma kod, a dokumenty wymagają aktualizacji.
