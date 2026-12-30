# NEXARA: zasady gry

Ten dokument opisuje zasady gry NEXARA: Kolonie Maszyn w takiej postaci, w jakiej są zaimplementowane w plikach `shared/defs.js`, `server/game.js`, `server/ai.js`, `server/index.js` i `public/app.js`. Każda liczba poniżej pochodzi z kodu. Jeśli kod i ten tekst się różnią, rozstrzyga kod.

Symulacja działa w tickach. Przy prędkości 1× jeden tick trwa 100 ms (`CFG.TICK_MS = 100`), więc 10 ticków to jedna sekunda, a 600 ticków to minuta. Czasy podajemy najpierw w tickach, a potem w sekundach przy prędkości 1×. Wyższa prędkość gry skraca tylko czas rzeczywisty, liczba ticków potrzebnych na każdą czynność pozostaje taka sama.

## 1. Jaka to gra

NEXARA to ekonomiczno-wojenna strategia czasu rzeczywistego w duchu The Settlers. Nie sterujesz jednostkami bezpośrednio. Stawiasz budynki, flagi i drogi, a resztą zajmują się autonomiczne drony: przewożą towary po odcinkach dróg, obsadzają budynki, eksploatują teren i składają place budowy. Roboty bojowe obsadzają budynki wojskowe, przesuwają granicę i szturmują wrogie budynki, gdy wydasz rozkaz ataku.

Serwer jest autorytatywny. Przeglądarka wysyła tylko komendy i rysuje to, co zgłasza serwer. Przeciwnicy komputerowi korzystają z tych samych funkcji gry co ludzie.

Wygrywasz, gdy wszystkie pozostałe kolonie zostaną wyeliminowane.

## 2. Czas i prędkość gry

| Prędkość | Odstęp między tickami | Ticki na sekundę rzeczywistą |
|---|---|---|
| 1× | 100 ms | 10 |
| 1,5× | 67 ms | 15 |
| 2× | 50 ms | 20 |
| 3× | 33 ms | 30 |

Odstęp wynosi `Math.round(100 / speed)` milisekund. Prędkość ustawia host pokoju na ekranie pokoju przed startem. Serwer wysyła snapshot co drugi tick, czyli 5 razy na sekundę przy 1×.

Zegar na górnym pasku i w dzienniku zdarzeń pokazuje czas gry wyliczony z licznika ticków (600 ticków na minutę), więc przy 3× biegnie trzy razy szybciej niż zegar ścienny.

Pauza działa tylko w pokoju z dokładnie jednym człowiekiem (gra solo przeciwko AI). Służy do tego klawisz P albo pozycja Pauza w menu. W pokojach z dwoma lub więcej ludźmi żądanie pauzy jest ignorowane.

## 3. Mapa

### 3.1 Rozmiar i teren

Mapa jest kwadratową siatką pól. Przy 2 graczach ma 52 × 52 pola, przy 3 do 6 graczach 68 × 68 pól. Skrajny pierścień pól to zawsze woda.

| Teren | Kod | Budynki | Flagi i drogi | Chodzenie | Uwagi |
|---|---|---|---|---|---|
| Trawa (regolit) | 0 | tak | tak | tak | jedyny teren pod zwykłe budynki |
| Woda | 1 | nie | nie | nie | potrzebna obok Pompy hydro |
| Góra | 2 | tylko kopalnie | tak | tak | zawiera rudę albo kryształ, 12 ładunków na pole |
| Skała | 3 | nie | nie | tak | złoże krzemianu, znika po wyczerpaniu |
| Drzewo | 4 | nie | nie | tak | biomasa, odrasta z sadzonek |

### 3.2 Generowanie mapy

Mapa powstaje z ziarna (seed). Serwer losuje je przez `crypto.randomInt(1, 2^31)` i przekazuje do generatora liczb losowych mulberry32. Powstaje pięć warstw szumu wartości (value noise) o skalach siatki 11, 5, 6, 4 i 3 pola. Dla każdego pola:

1. wysokość `h = 0.7 × szum11 + 0.3 × szum5`
2. `h < 0.20` daje wodę, `h > 0.76` daje górę
3. w pozostałych przypadkach szum lasu powyżej 0,62 daje drzewo, szum skał powyżej 0,82 daje skałę, reszta to trawa
4. pole górskie zawiera rudę, gdy szum minerałów przekracza 0,5, w przeciwnym razie kryształ, w obu przypadkach 12 ładunków
5. wygenerowane pole skalne ma 4, 5 albo 6 ładunków krzemianu, wygenerowane drzewo jest od razu w pełni wyrośnięte

### 3.3 Pozycje startowe

Starty leżą 11 pól od krawędzi. Sloty są obsadzane w tej kolejności:

| Slot | Mapa 52 × 52 | Mapa 68 × 68 |
|---|---|---|
| 1 | (11, 11) | (11, 11) |
| 2 | (40, 40) | (56, 56) |
| 3 | (40, 11) | (56, 11) |
| 4 | (11, 40) | (11, 56) |
| 5 | (26, 11) | (34, 11) |
| 6 | (26, 40) | (34, 56) |

Gra dwuosobowa zawsze używa mapy 52 × 52, więc sloty od 3 do 6 na tej mapie w praktyce nie występują.

### 3.4 Startowy zestaw surowców

Każdy start dostaje ten sam zestaw, rozmieszczony względem kwatery głównej i zwrócony w stronę środka mapy. `dx` i `dy` to znaki kierunku do środka (`dy` wynosi 1, gdy start leży na wysokości środka). Dwa starty na pionowej osi mapy nie mają poziomego kierunku do środka, więc dostają własny: start na górze ma `dx` = 1, a start na dole `dx` = -1. Ich zestawy są przez to ułożone po przekątnej i środkowo symetryczne względem siebie, tak jak zestawy w narożnikach. `test/rules.js` sprawdza dla 2 do 6 graczy i kilku ziaren, że każdy start ma w promieniu 10 pól od kwatery co najmniej 20 pól drzew, 5 pól skał, 10 pól rudy i 10 pól kryształu.

| Element | Przesunięcie środka | Promień |
|---|---|---|
| Oczyszczona trawa wokół kwatery | (0, 0) | 5 |
| Zagajnik A | (−4·dx, +5·dy) | 2,6 |
| Zagajnik B | (+5·dx, −4·dy) | 2,6 |
| Pole skał A | (−5·dx, −3·dy) | 1,6 |
| Pole skał B | (+3·dx, +6·dy) | 1,6 |
| Góra z rudą | (+9·dx, +2·dy) | 2,3 |
| Góra z kryształem | (+2·dx, +9·dy) | 2,3 |
| Małe jezioro | (−6·dx, +1·dy) | 1,5 |
| Ponownie oczyszczony środek | (0, 0) | 2,5 |

Pola skalne z zestawu mają po 5 ładunków. Góry z zestawu mają 12 ładunków na pole, jak wszystkie góry.

## 4. Stan początkowy

Każdy gracz zaczyna z:

- Kwaterą główną na polu startowym i jej flagą na polu poniżej
- terytorium o promieniu 9 wokół kwatery
- 40 wolnymi dronami roboczymi w kwaterze
- 10 robotami bojowymi w kwaterze: 2 na poziomie 1 i 8 na poziomie 0
- takim zapasem w kwaterze:

| Towar | Ilość |
|---|---|
| Polimer | 26 |
| Krzemian | 22 |
| Stop | 8 |
| Ogniwo energii | 8 |
| Chip AI | 2 |
| Biomasa, woda, ruda, kryształ, pakiet danych | 0 |

## 5. Towary

W grze jest 12 towarów. Dziesięć to materiały. Dwa to jednostki, które podróżują jako ładunek, dopóki nie dotrą do magazynu.

| Towar | Nazwa angielska | Produkuje | Zużywa |
|---|---|---|---|
| Biomasa | Biomass | Kombajn biomasy | Rafineria polimerów |
| Polimer | Polymer | Rafineria polimerów | budowa, Fabryka dronów |
| Krzemian | Silicate | Kamieniołom krzemianu | budowa |
| Woda | Water | Pompa hydro | Reaktor fuzyjny |
| Ogniwo energii | Energy cell | Farma solarna, Reaktor fuzyjny | kopalnie, Huta stopów, Fabryka chipów AI, Centrum danych AI |
| Ruda | Ore | Kopalnia rudy | Huta stopów |
| Kryształ | Crystal | Kopalnia kryształów | Fabryka chipów AI |
| Stop | Alloy | Huta stopów | budowa, Fabryka dronów, Odlewnia robotów AI |
| Chip AI | AI chip | Fabryka chipów AI | budowa Centrum danych AI, Odlewnia robotów AI, Centrum danych AI |
| Pakiet danych | Data pack | Centrum danych AI | awans robotów |
| Dron roboczy | Worker drone | Fabryka dronów | staje się wolnym dronem w magazynie |
| Robot bojowy | Combat robot | Odlewnia robotów AI | staje się robotem poziomu 0 w magazynie |

Polimer i krzemian to dwa materiały budowlane. Stop jest potrzebny do budowy Reaktora fuzyjnego, Fabryki chipów AI, Fabryki dronów, Odlewni robotów AI i Twierdzy. Centrum danych AI wymaga do budowy także jednego chipu AI.

## 6. Flagi i drogi

### 6.1 Flagi

Flaga to węzeł sieci dróg i punkt odkładania towarów. Każdy budynek ma swoją flagę na polu bezpośrednio pod nim.

Flagę można postawić na polu, które:

- leży na twoim terytorium
- jest trawą albo górą (nie wodą, drzewem ani skałą)
- nie ma budynku ani flagi
- nie sąsiaduje z inną flagą na żadnym z 8 sąsiednich pól (flagi nigdy się nie stykają, także po przekątnej)

Flaga postawiona na polu twojej drogi dzieli tę drogę na dwa odcinki. Na jednej fladze leży najwyżej 8 towarów (`CFG.FLAG_CAP`).

### 6.2 Drogi

Droga to ścieżka z kroków w pionie i poziomie, od jednej z twoich flag do innej flagi albo do nowej flagi.

- Ścieżka ma od 2 do 120 pól (od 1 do 119 kroków), każdy krok prowadzi do sąsiada z boku, żadne pole się nie powtarza.
- Musi zaczynać się na twojej fladze.
- Pola wewnętrzne muszą należeć do twojego terytorium, nie mogą być wodą, drzewem ani skałą i muszą być wolne od budynków, flag i innych dróg.
- Ostatnie pole to albo inna twoja flaga, albo pole, na którym można postawić flagę (także pole twojej drogi, która zostanie wtedy podzielona).

Po utworzeniu drogi długie odcinki są dzielone automatycznie, żeby dodać przewoźników. Dopóki odcinek ma więcej niż 6 pól, serwer stawia flagę na pierwszym dozwolonym polu, które leży co najmniej 3 kroki od początku i co najmniej 3 kroki od końca. Jeśli teren na to pozwala, odcinki mają więc od 3 do 5 kroków.

### 6.3 Drony transportowe

Każdy odcinek drogi między dwiema flagami dostaje jednego drona transportowego. Dron pochodzi z najbliższego magazynu, który ma wolnego drona roboczego i jest połączony z odcinkiem drogą, i dociera na miejsce po drogach. Droga bez przewoźnika jest rysowana blado i przerywaną linią, droga z przewoźnikiem pokazuje animowany przepływ energii w twoim kolorze.

Przewoźnik czeka na środku swojego odcinka. Podnosi towar, który ma przejechać jego odcinkiem, najpierw sprawdzając bliższy koniec, przewozi go na drugą flagę z prędkością 0,34 pola na tick (3,4 pola na sekundę) i tam odkłada. Gdy flaga docelowa jest pełna (8 towarów), przewoźnik zamienia swój ładunek na towar, który czeka tam na przejazd z powrotem tym samym odcinkiem. Jeśli takiego nie ma, czeka. Nie podnosi też towaru, gdy flaga na drugim końcu jest pełna i nic na niej nie chce wracać.

Więcej flag na długiej trasie oznacza więcej przewoźników i większą przepustowość. To główna dźwignia logistyki w tej grze.

### 6.4 Wyznaczanie tras

Towary przemieszczają się od flagi do flagi najtańszą trasą. Koszt odcinka to liczba jego kroków plus 1, więc każda dodatkowa flaga to niewielka kara. Trasy są liczone algorytmem Dijkstry od flagi docelowej i trzymane w pamięci podręcznej, która jest czyszczona przy każdej zmianie dowolnej drogi.

Towar, który ma cel, ale nie ma trasy, czeka na swojej fladze. Po 300 tickach (30 s) jego cel jest kasowany i najbliższe przejście ekonomii przydziela go od nowa.

### 6.5 Automatyczne łączenie drogą

Gdy opcja „Automatyczne drogi do nowych budynków” jest włączona (domyślnie tak), flaga nowego budynku jest łączona automatycznie. Ta sama funkcja działa po kliknięciu „Połącz drogą” w panelu zaznaczenia. Szuka ona od flagi przez wolne pola najbliższej twojej flagi, która ma już połączenie z magazynem, albo pola twojej połączonej drogi (dalej niż 1 pole od startu), na którym można wstawić flagę. Wynikowa droga może mieć najwyżej 120 pól. Jeśli ścieżki nie ma, pojawia się komunikat o nieudanym automatycznym poprowadzeniu drogi i trzeba połączyć budynek ręcznie (R).

### 6.6 Burzenie

- Usunięcie drogi zwraca jej przewoźnika do magazynu. Towar, który niósł, trafia na jedną z flag końcowych (jeśli leży na niej mniej niż 12 towarów) albo przepada.
- Usunięcie flagi usuwa wszystkie jej drogi, jej budynek i wszystkie leżące na niej towary. Flagi kwatery głównej nie można usunąć.
- Usunięcie budynku zostawia jego flagę na miejscu.

## 7. Budynki

### 7.1 Zasady stawiania

Budynek zajmuje jedno pole, a jego flaga pole pod nim. Budowa na polu (x, y) jest możliwa, gdy:

- oba pola leżą na twoim terytorium i na mapie, a pole flagi nie jest w dolnym rzędzie brzegowym
- pole budynku jest wolne od budynków, flag i dróg
- pole budynku jest trawą; kopalnie wymagają zamiast tego pola górskiego z właściwym złożem (rudą albo kryształem)
- pole flagi nie jest wodą, drzewem ani skałą i nie ma na nim budynku
- na polu flagi stoi już twoja flaga bez budynku albo można tam postawić nową flagę (może to być pole twojej drogi)
- bezpośrednio na lewo i na prawo od pola budynku nie stoi inny budynek
- Pompa hydro dodatkowo wymaga pola wody w kwadracie 5 × 5 wokół niej (2 pola w każdą stronę)

W trybie budowy klient podświetla na zielono każde dozwolone pole, pokazuje półprzezroczysty podgląd budynku pod kursorem, a dla budynków wojskowych także okrąg z promieniem terytorium.

### 7.2 Budowa

Nowy budynek zaczyna jako plac budowy. Potrzebuje:

1. swoich materiałów, dostarczonych drogami
2. drona budowlanego, który przychodzi z magazynu po drogach

Czas budowy wynosi `60 + 8 × (łączna liczba sztuk w koszcie)` ticków. Postęp rośnie o 1 na tick, gdy budowniczy jest na miejscu, ale nigdy nie przekracza udziału materiałów, które już dotarły. Gdy wszystkie materiały są na miejscu, budowa trwa dokładnie podany czas.

Po ukończeniu budynku produkcyjnego albo polowego budowniczy zostaje w środku jako jego pracownik. Budowniczy magazynu albo budynku wojskowego wraca do magazynu jako wolny dron.

### 7.3 Wszystkie budynki

| Budynek | Nazwa angielska | Menu | Koszt | Ticki budowy (s) | Rodzaj |
|---|---|---|---|---|---|
| Kwatera główna | Headquarters | nie do zbudowania | brak | brak | magazyn, wojsko |
| Magazyn | Storage depot | Podstawy | 3 polimer, 3 krzemian | 108 (10,8) | magazyn |
| Kombajn biomasy | Biomass harvester | Podstawy | 2 polimer | 76 (7,6) | polowy |
| Siewnik bio | Bio seeder | Podstawy | 2 polimer | 76 (7,6) | polowy |
| Kamieniołom krzemianu | Silicate quarry | Podstawy | 2 polimer | 76 (7,6) | polowy |
| Rafineria polimerów | Polymer refinery | Podstawy | 2 polimer, 2 krzemian | 92 (9,2) | produkcyjny |
| Farma solarna | Solar array | Przemysł | 1 polimer, 2 krzemian | 84 (8,4) | produkcyjny |
| Pompa hydro | Hydro pump | Przemysł | 2 polimer, 1 krzemian | 84 (8,4) | produkcyjny |
| Reaktor fuzyjny | Fusion reactor | Przemysł | 2 polimer, 3 krzemian, 1 stop | 108 (10,8) | produkcyjny |
| Kopalnia rudy | Ore mine | Przemysł | 3 polimer, 1 krzemian | 92 (9,2) | produkcyjny |
| Kopalnia kryształów | Crystal mine | Przemysł | 3 polimer, 1 krzemian | 92 (9,2) | produkcyjny |
| Huta stopów | Alloy smelter | Przemysł | 2 polimer, 3 krzemian | 100 (10,0) | produkcyjny |
| Fabryka chipów AI | AI chip fab | Przemysł | 3 polimer, 3 krzemian, 1 stop | 116 (11,6) | produkcyjny |
| Fabryka dronów | Drone factory | Przemysł | 3 polimer, 2 krzemian, 2 stop | 116 (11,6) | produkcyjny |
| Odlewnia robotów AI | AI robot foundry | Wojsko | 3 polimer, 4 krzemian, 2 stop | 132 (13,2) | produkcyjny |
| Centrum danych AI | AI datacenter | Wojsko | 3 polimer, 3 krzemian, 1 chip AI | 116 (11,6) | produkcyjny |
| Posterunek | Outpost | Wojsko | 1 polimer, 2 krzemian | 84 (8,4) | wojskowy |
| Bastion | Bastion | Wojsko | 3 polimer, 5 krzemian | 124 (12,4) | wojskowy |
| Twierdza | Fortress | Wojsko | 5 polimer, 8 krzemian, 1 stop | 172 (17,2) | wojskowy |

### 7.4 Budynki produkcyjne

Budynek produkcyjny potrzebuje w środku drona roboczego. Trzyma do 4 sztuk każdego surowca wejściowego (`CFG.INPUT_CAP`) i zamawia najwyżej 2 naraz. Cykl biegnie tylko wtedy, gdy wszystkie surowce są na miejscu, a na fladze jest miejsce na cały produkt. Licznik cyklu rośnie o 1 na tick i zachowuje postęp, gdy budynek czeka. Na koniec cyklu surowce są zużywane, a produkt pojawia się na fladze.

| Budynek | Wejście na cykl | Wyjście na cykl | Ticki cyklu (s) | Maksimum na minutę przy 1× |
|---|---|---|---|---|
| Rafineria polimerów | 1 biomasa | 1 polimer | 55 (5,5) | 10,9 |
| Farma solarna | brak | 1 ogniwo energii | 110 (11,0) | 5,5 |
| Pompa hydro | brak | 1 woda | 50 (5,0) | 12,0 |
| Reaktor fuzyjny | 1 woda | 2 ogniwa energii | 70 (7,0) | 17,1 |
| Kopalnia rudy | 1 ogniwo energii | 1 ruda | 80 (8,0) | 7,5 |
| Kopalnia kryształów | 1 ogniwo energii | 1 kryształ | 90 (9,0) | 6,7 |
| Huta stopów | 1 ruda, 1 ogniwo energii | 2 stopy | 90 (9,0) | 13,3 |
| Fabryka chipów AI | 1 kryształ, 1 ogniwo energii | 1 chip AI | 90 (9,0) | 6,7 |
| Fabryka dronów | 1 stop, 1 polimer | 1 dron roboczy | 100 (10,0) | 6,0 |
| Odlewnia robotów AI | 1 stop, 1 chip AI | 1 robot bojowy | 100 (10,0) | 6,0 |
| Centrum danych AI | 1 chip AI, 1 ogniwo energii | 1 pakiet danych | 120 (12,0) | 5,0 |

Kolumna z wydajnością na minutę to teoretyczny pułap przy nieprzerwanych dostawach. Wynikają z niej przydatne proporcje:

- Jedna Pompa hydro (12 wody na minutę) z zapasem pokrywa jeden Reaktor fuzyjny (8,6 wody na minutę).
- Jeden Reaktor fuzyjny (17,1 ogniwa na minutę) daje mniej więcej tyle, co trzy Farmy solarne (16,4).
- Huta stopów przy pełnej wydajności zużywa 6,7 rudy i 6,7 ogniwa na minutę. Jedna Kopalnia rudy dostarcza 7,5 rudy, ale sama zużywa 7,5 ogniwa.

### 7.5 Kopalnie

Kopalnie rudy i kryształów muszą stać na polu górskim z właściwym minerałem. Przed każdym cyklem kopalnia szuka w kwadracie 5 × 5 wokół siebie pola górskiego ze swoim minerałem, na którym został co najmniej jeden ładunek. Każdy ukończony cykl zabiera z tego pola jeden ładunek. Każde pole górskie ma na starcie 12 ładunków. Gdy w zasięgu nie ma już ładunków, kopalnia zgłasza „Złoża wyczerpane” i staje.

### 7.6 Budynki polowe

Budynki polowe wysyłają swojego pracownika w teren.

| Budynek | Zadanie | Zasięg (pola) | Czas pracy w tickach (s) | Produkt |
|---|---|---|---|---|
| Kombajn biomasy | ścina w pełni wyrośnięte drzewa | 6 | 30 (3,0) | 1 biomasa |
| Kamieniołom krzemianu | kruszy skały, a gdy w zasięgu nie ma skał, góry | 6 | 35 (3,5) na skale, 70 (7,0) na górze | 1 krzemian |
| Siewnik bio | sadzi sadzonki | 5 | 25 (2,5) | brak |

Przebieg cyklu:

1. Pracownik czeka w środku 15 ticków (1,5 s).
2. Budynek wybiera najbliższe odpowiednie pole w swoim okrągłym zasięgu i je rezerwuje, więc dwóch pracowników nigdy nie bierze tego samego pola. Pole docelowe musi należeć do właściciela budynku albo do nikogo: kombajny i kamieniołomy mogą pracować na własnym i neutralnym terenie, nigdy na terenie wroga, a siewniki sadzą tylko na własnym terenie. Warunek jest sprawdzany ponownie, gdy pracownik dojdzie na miejsce, więc jeśli granica przesunęła się w czasie marszu, wraca z pustymi rękami.
3. Pracownik idzie tam po dowolnych polach poza wodą z prędkością 0,3 pola na tick (3 pola na sekundę), pracuje przez podany czas i wraca.
4. Po powrocie produkt trafia na flagę, gdy tylko znajdzie się na niej miejsce.

Przykład: drzewo oddalone o 3 kroki daje około 15 + 10 + 30 + 10 + 1 = 66 ticków (6,6 s) na jedną biomasę.

Cele w szczegółach:

- Kombajn: pola drzew w pełni wyrośniętych (600 punktów wzrostu). Ścięcie zamienia pole w trawę.
- Kamieniołom: najpierw pola skalne. Każde kruszenie zabiera jeden ładunek, puste pole skalne zamienia się w trawę. Pola górskie bez budynku są używane tylko wtedy, gdy w zasięgu nie ma żadnej skały. Dla kamieniołomu nigdy się nie wyczerpują i nie tracą ładunków rudy ani kryształu, ale praca trwa dwa razy dłużej.
- Siewnik: wolne pola trawy bez flagi i budynku w kwadracie 3 × 3 wokół nich i bez drogi na polu poniżej. Wybór zawiera niewielki element losowy, dzięki czemu nasadzenia się rozkładają.

Jeśli celu nie ma, budynek zgłasza „Złoża wyczerpane” i sprawdza ponownie co 15 ticków.

### 7.7 Wzrost drzew

Posadzona sadzonka ma na starcie 1 punkt wzrostu. Co 10 ticków każde niewyrośnięte drzewo zyskuje 10 punktów, aż do 600. Sadzonka potrzebuje więc 600 ticków (60 s), żeby nadawać się do ścięcia. Poniżej 300 punktów drzewo jest małe, od 300 średnie, a przy 600 pełnej wielkości.

### 7.8 Magazyny

Kwatera główna i Magazyn to magazyny. Magazyny:

- przechowują towary, wolne drony robocze i roboty bojowe
- zaopatrują place budowy i budynki produkcyjne (towar wydany z magazynu pojawia się na jego fladze, na której musi leżeć mniej niż 8 towarów)
- przyjmują każdy towar, który nie ma innego celu; trafia on do najbliższego magazynu osiągalnego drogami
- wysyłają budowniczych, pracowników, przewoźników i żołnierzy

Drony zwolnione przez burzenie albo przez ukończenie budowy budynku wojskowego lub magazynu zawsze wracają do kwatery głównej, jeśli ją jeszcze masz, a w przeciwnym razie do dowolnego innego magazynu.

Kwatera główna ma dwie dodatkowe funkcje:

- Komora klonowania: co 400 ticków (40 s) kwatera dodaje jednego wolnego drona roboczego, dopóki twoja populacja jest mniejsza niż 90.
- Liczy się jako budynek wojskowy o promieniu 9. Jej roboty bojowe są jej garnizonem.

Magazyn, który ma w zapasie pakiety danych, co 50 ticków (5 s) podnosi poziom jednego przechowywanego robota, zawsze najsłabszego poniżej poziomu 4.

### 7.9 Budynki wojskowe

| Budynek | Promień terytorium | Pojemność garnizonu |
|---|---|---|
| Kwatera główna | 9 | wszystkie przechowywane roboty |
| Posterunek | 6 | 2 |
| Bastion | 8 | 5 |
| Twierdza | 11 | 9 |

Po ukończeniu budynek wojskowy zamawia roboty, dopóki się nie zapełni. W każdym przejściu ekonomii (co 5 ticków) najbliższy magazyn z wolnymi robotami wysyła najwyżej 2, najsilniejsze w pierwszej kolejności. Kwatera główna zawsze zatrzymuje 2 roboty (`CFG.HQ_KEEP`). Żołnierze idą drogami, więc budynek musi być połączony.

Budynek wojskowy zajmuje terytorium tylko wtedy, gdy ma w środku co najmniej jednego robota. Gdy dotrze pierwszy robot, terytorium jest przeliczane, a ty dostajesz zdarzenie „Garnizon zajął budynek”.

Dopóki którykolwiek z jego robotów ma poziom niższy niż 4, budynek wojskowy zamawia po jednym pakiecie danych. Pakiet danych w budynku wojskowym zostaje użyty w następnym ticku i podnosi o jeden poziom najsłabszego robota.

### 7.10 Wstrzymywanie i burzenie

Panel zaznaczenia oferuje przyciski Wstrzymaj i Wznów dla aktywnych budynków produkcyjnych i polowych. Wstrzymany budynek niczego nie zamawia i nie pracuje.

Możesz zburzyć każdy swój budynek oprócz kwatery głównej, narzędziem Burz (X) albo przyciskiem w panelu zaznaczenia.

- Materiały dostarczone na plac budowy i towary w budynku przepadają. Nic nie jest zwracane.
- Pracownik albo budowniczy wraca do magazynu jako wolny dron.
- Roboty z burzonego budynku wojskowego trafiają do najbliższego magazynu jako przechowywane roboty.
- Towary w drodze do budynku są kierowane gdzie indziej.

## 8. Przejście ekonomii

Co 5 ticków serwer wykonuje przejście ekonomii dla każdego żyjącego gracza:

1. Zbiera zamówienia. Place budowy zamawiają każdy brakujący materiał (priorytet 0). Niewstrzymane budynki produkcyjne zamawiają każdy surowiec, którego mają mniej niż 4, najwyżej 2 sztuki na surowiec (priorytet 1). Aktywne budynki wojskowe zamawiają jeden pakiet danych, gdy któryś robot ma poziom niższy niż 4, a żaden pakiet nie leży w budynku ani nie jest w drodze (priorytet 2).
2. Sortuje zamówienia według priorytetu, a potem w zmiennej kolejności zależnej od identyfikatora budynku i numeru ticku, żeby żaden budynek nie był pomijany na stałe.
3. Obsługuje najwyżej 40 sztuk na gracza w jednym przejściu. Dla każdej sztuki wybiera najbliższe źródło według kosztu trasy: luźny towar leżący na fladze (nieniesiony i albo bez celu, albo w drodze do magazynu) albo zapas magazynu (koszt trasy do magazynu plus 2, i tylko gdy na fladze magazynu leży mniej niż 8 towarów).
4. Wysyła jednostki: budowniczego na każdy plac budowy bez niego, pracownika do każdego aktywnego budynku produkcyjnego lub polowego bez niego, roboty do budynków wojskowych poniżej pojemności i przewoźnika na każdy odcinek drogi bez niego.
5. Każdy luźny towar bez celu kieruje do najbliższego magazynu osiągalnego drogami albo od razu składuje, jeśli leży już na fladze tego magazynu.

Wszystko porusza się po drogach. Budynek bez połączenia z magazynem ma czerwony znacznik i ostrzeżenie „Brak połączenia drogowego z magazynem!”. Nie dostaje budowniczego, pracownika, materiałów ani robotów.

## 9. Populacja

Wolne drony robocze to populacja kolonii. Każdy przewoźnik, budowniczy i pracownik to dron pobrany z magazynu. Twoja populacja to liczba wolnych dronów w magazynach plus wszyscy przewoźnicy, budowniczowie i pracownicy w terenie. Górny pasek pokazuje `wolne / populacja`.

Źródła nowych dronów:

- 40 na starcie
- komora klonowania kwatery głównej: 1 na 400 ticków (40 s), dopóki populacja jest mniejsza niż 90
- Fabryka dronów: 1 na 100 ticków (10 s) przy pełnych dostawach

Drony nigdy nie giną. Gdy budynek, flaga albo droga znika z dowolnego powodu, jej drony wracają do magazynu.

## 10. Roboty bojowe i poziomy

Roboty bojowe produkuje Odlewnia robotów AI. Robot trafia do magazynu z poziomem 0. Poziomy wynoszą od 0 do 4 (`MAX_LEVEL = 4`). Poziomy podnoszą pakiety danych: jeden poziom za jeden pakiet, w magazynach co 50 ticków na pakiet, w budynkach wojskowych w następnym ticku.

| Poziom | Punkty wytrzymałości | Obrażenia za trafienie |
|---|---|---|
| 0 | 100 | od 14 do 25 |
| 1 | 130 | od 20 do 31 |
| 2 | 160 | od 26 do 37 |
| 3 | 190 | od 32 do 43 |
| 4 | 220 | od 38 do 49 |

Punkty wytrzymałości to `100 + 30 × poziom`. Obrażenia to `14 + 6 × poziom` plus losowo od 0 do 11.

## 11. Terytorium

Terytorium należy do graczy pole po polu. Budynki zajmujące teren to kwatera główna i każdy aktywny budynek wojskowy z co najmniej jednym robotem.

Przy przeliczaniu terytorium:

1. Pole zachowuje obecnego właściciela, jeśli ten nadal żyje i wciąż pokrywa je jednym ze swoich budynków zajmujących teren. Zajęty teren nie przechodzi na nowszego sąsiada z nakładającym się promieniem.
2. Każde inne pole przypada właścicielowi najbliższego budynku zajmującego teren, którego promień je obejmuje (odległość euklidesowa), albo nikomu.
3. Pole każdego budynku zajmującego teren i pole jego flagi zawsze należą do jego właściciela.
4. Potem płonie wszystko, co zostało na obcej ziemi: odcinki dróg z polem wewnętrznym poza ziemią właściciela, budynki poza ziemią właściciela (z wyjątkiem aktywnych budynków wojskowych, które nadal mają roboty) i flagi poza ziemią właściciela.

Przeliczenie następuje, gdy budynek wojskowy dostaje pierwszego robota, gdy zostaje zniszczony aktywny budynek wojskowy, po zdobyciu budynku i po eliminacji gracza. Liczba terenu na liście graczy i na górnym pasku to liczba pól, które posiadasz.

## 12. Walka

### 12.1 Rozkaz ataku

Zaznacz ukończony wrogi budynek wojskowy (Posterunek, Bastion, Twierdzę albo Kwaterę główną). Panel pokazuje liczbę dostępnych atakujących i suwak. Domyślna wartość to garnizon celu plus 2, ograniczona dostępnością.

Atakujący wychodzą z twoich aktywnych budynków wojskowych i z kwatery głównej, których środek leży nie dalej niż 16 pól od celu (`CFG.ATTACK_RANGE`, w linii prostej). Każde źródło zatrzymuje jednego robota, kwatera główna dwa. Najpierw wysyłają najbliższe źródła, a każde z nich najpierw swoje najsilniejsze roboty. Jeden rozkaz wysyła od 1 do 40 robotów.

Atakujący nie potrzebują dróg. Idą po dowolnych polach poza wodą z prędkością 0,33 pola na tick (3,3 pola na sekundę), ruszając jeden po drugim, na jedno z 10 stanowisk wokół flagi celu. Obrońca dostaje zdarzenie „Jesteś atakowany!” z sygnałem na mapie.

### 12.2 Pojedynki

Przy każdym budynku toczy się naraz jeden pojedynek. Pierwszy atakujący w kolejce walczy z najsilniejszym robotem garnizonu, który wychodzi z budynku.

Co 6 ticków (0,6 s) rozstrzygana jest runda:

- atakujący trafia z prawdopodobieństwem `0.55 + 0.07 × (poziom atakującego − poziom obrońcy)` i zadaje `14 + 6 × poziom atakującego` plus od 0 do 11 obrażeń
- obrońca trafia z prawdopodobieństwem `0.53 + 0.07 × (poziom obrońcy − poziom atakującego)` i zadaje `14 + 6 × poziom obrońcy` plus od 0 do 11 obrażeń

Oba rzuty odbywają się w tej samej rundzie. Śmierć obrońcy jest sprawdzana jako pierwsza.

- Obrońca zniszczony: atakujący zalicza zniszczenie i wraca do kolejki z pozostałymi punktami wytrzymałości. Jeśli garnizon jest teraz pusty, budynek zostaje zdobyty.
- Atakujący zniszczony: obrońca zalicza zniszczenie i wraca do budynku. Wraca w pełni sił, bo garnizon przechowuje tylko poziomy, a nie obrażenia.

Przy równych poziomach atakujący trafia nieco częściej (55 % wobec 53 %), ale obrońcy w pełni regenerują się między pojedynkami, a atakujący nie.

Jeśli atakujący dotrze do aktywnego budynku wojskowego z pustym garnizonem, budynek zostaje zdobyty od razu.

Atakujący, których cel zniknął albo stał się ich własnością, wracają: do budynku, z którego wyszli, jeśli nadal należy do nich, a w przeciwnym razie do najbliższego własnego aktywnego budynku wojskowego. Dołączają do jego garnizonu, jeśli jest miejsce (w kwaterze głównej miejsce jest zawsze), a w przeciwnym razie trafiają do magazynu.

### 12.3 Zdobycie budynku

Gdy zostaje zdobyty Posterunek, Bastion albo Twierdza:

- wszystkie drogi przy jego fladze znikają, a towary na fladze przepadają
- jego zapas i oczekujące dostawy są kasowane
- zmienia właściciela; atakujący na miejscu wchodzą do środka do wyczerpania pojemności, reszta wraca
- terytorium jest przeliczane, więc wrogie budynki, drogi i flagi, które znalazły się na twojej ziemi, płoną

Zdobyta Kwatera główna zostaje zniszczona razem ze swoją flagą i całym zapasem. Przegrany dostaje komunikat „Twoja kwatera główna została zniszczona!”, zwycięzca „Zniszczyłeś kwaterę główną wroga!”. Atakujący wracają.

Oba przypadki liczą się w statystykach jako podbój.

## 13. Eliminacja i zwycięstwo

Co 20 ticków serwer sprawdza każdego żyjącego gracza. Gracz, któremu nie został żaden budynek zajmujący teren (ani kwatera główna, ani aktywny budynek wojskowy z robotami), zostaje wyeliminowany. Sama utrata kwatery głównej nie wystarcza, dopóki masz obsadzony budynek wojskowy.

Eliminacja usuwa z mapy wszystkie budynki, flagi, drogi, towary i jednostki tego gracza. Każdy gracz dostaje komunikat „<nazwa> został wyeliminowany”.

Poddanie się (w menu gry, z potwierdzeniem) eliminuje cię natychmiast.

Gra kończy się, gdy żyje najwyżej jeden gracz. Ostatni jest zwycięzcą. Jeśli nie został nikt, nie ma zwycięzcy, a obserwatorzy widzą „Remis”.

## 14. Statystyki i ranking

Serwer prowadzi dla każdego gracza:

| Statystyka | Znaczenie |
|---|---|
| Max teren | największa liczba posiadanych pól w dowolnym momencie |
| Budynki | ukończone budowy |
| Produkcja | towary wytworzone przez budynki produkcyjne i polowe |
| Zniszczone | wrogie roboty zniszczone w pojedynkach |
| Straty | własne roboty zniszczone w pojedynkach albo utracone razem z budynkiem wojskowym zniszczonym przez wroga |
| Podboje | zdobyte albo zniszczone wrogie budynki wojskowe i kwatery główne |

Ekran końca gry pokazuje tę tabelę dla wszystkich graczy wraz z długością gry w minutach.

Gdy gra kończy się normalnie, każdy gracz ludzki trafia do rankingu: gry, wygrane, zniszczenia i podboje, zapisane pod pseudonimem (bez rozróżniania wielkości liter). Gracze AI nie są zapisywani. Ranking pokazuje 50 najlepszych, uporządkowanych według wygranych, a potem według liczby gier.

## 15. Przeciwnicy AI

Gracze AI korzystają z funkcji gry na serwerze: budowa, burzenie i atak przechodzą przez tę samą obsługę komend co komendy ludzi, a łączenie drogą używa tego samego automatycznego wyznaczania tras co przycisk „Połącz drogą”. Nie dostają dodatkowych surowców. W NEXARZE nie ma mgły wojny, więc AI i ludzie widzą tę samą mapę.

### 15.1 Poziomy trudności

| Parametr | Łatwy | Normalny | Trudny |
|---|---|---|---|
| Odstęp między decyzjami | 45 ticków (4,5 s) | 22 ticki (2,2 s) | 11 ticków (1,1 s) |
| Brak ataków przed | 9000 ticków (15 min) | 4500 ticków (7,5 min) | 2400 ticków (4 min) |
| Minimalny odstęp między atakami | 270 ticków (27 s) | 132 ticki (13,2 s) | 66 ticków (6,6 s) |
| Wymagana przewaga sił | 2,2 | 1,35 | 1,0 |
| Równoległe place budowy | 2 | 3 | 5 |
| Jeden dodatkowy budynek wojskowy co | 2600 ticków (4 min 20 s) | 1700 ticków (2 min 50 s) | 1100 ticków (1 min 50 s) |

Każde AI myśli według własnego harmonogramu, przesuniętego o 7 ticków na slot.

### 15.2 Jeden krok decyzji

1. Połącz budynki, których flaga nie dociera do sieci magazynów. Budynek, którego nie udało się połączyć więcej niż 4 razy, zostaje zburzony (nigdy kwatera główna).
2. Zburz wyczerpany budynek, gdy ponad 40 razy z rzędu zgłosił wyczerpanie złóż.
3. Usuń flagi bez budynku i bez dróg.
4. Rozważ atak (opis niżej), jeśli minął okres ochronny i czas od ostatniego ataku.
5. Zakończ krok, jeśli liczba placów budowy osiągnęła limit (dozwolony jest jeden więcej, gdy jeden z nich jest wojskowy).
6. Ekspansja wojskowa: AI chce mieć `1 + floor(tick / odstęp)` budynków wojskowych, plus 2, gdy w kwaterze głównej jest ponad 12 robotów. Jeśli ma mniej i nie ma otwartego wojskowego placu budowy, stawia jeden. Przed tickiem 5000 jest to zawsze Posterunek. Później Twierdza, gdy kwatera ma ponad 14 robotów i jest dostępny stop, Bastion, gdy ma ponad 6 robotów (albo z szansą 40 %), a w pozostałych przypadkach Posterunek.
7. Plan ekonomii: AI przechodzi tę listę po kolei i stawia pierwszą pozycję, której jeszcze nie ma. Liczba to docelowa ilość.

kombajn 1, kamieniołom 1, rafineria 1, posterunek 1, kombajn 2, siewnik 1, farma solarna 1, kopalnia rudy 1, huta 1, kopalnia kryształów 1, fabryka chipów 1, odlewnia robotów 1, pompa 1, reaktor fuzyjny 1, kamieniołom 2, siewnik 2, rafineria 2, farma solarna 2, fabryka dronów 1, centrum danych 1, kopalnia rudy 2, kombajn 3, reaktor fuzyjny 2, huta 2, kopalnia kryształów 2, fabryka chipów 2, odlewnia robotów 2, magazyn 1

Fabryka dronów trafia na początek listy, gdy AI ma mniej niż 6 wolnych dronów, nie ma Fabryki dronów i ma co najmniej jedną hutę. Druga trafia na początek, gdy po ticku 12000 AI ma mniej niż 3 wolne drony. Sprawdzenie, czy AI stać na budynek, dotyczy tylko stopu i chipów AI; polimer i krzemian według założenia zawsze dotrą. Gdy nie da się postawić kopalni, pompy albo budynku polowego, AI stawia zamiast tego Posterunek w stronę brakującego surowca.

### 15.3 Wybór miejsca

AI ocenia każde dozwolone pole swojego terytorium (dla budynków niewojskowych tylko co drugie pole, we wzorze przesuwającym się z każdym tickiem).

- Budynki polowe: ocena to minus odległość od kwatery głównej plus 1,5 × surowce w zasięgu. Kombajn wymaga co najmniej 4 drzew, kamieniołom co najmniej 5 ładunków skał w zasięgu. Siewnik liczy drzewa po 0,5, a każdy kombajn w zasięgu jako 6.
- Budynki wojskowe: pole musi leżeć nie dalej niż 4,5 pola od granicy. Ocena premiuje bliskość granicy, odległość od własnych budynków wojskowych (do 10 pól), niezajęte surowce w pobliżu (góry, drzewa, skały, wodę i wolny teren, ważone według tego, czego AI szuka) oraz bliskość wrogich kwater głównych w promieniu 30 pól.
- Budynki produkcyjne: jak najbliżej kwatery głównej. Magazyny: jak najdalej od niej.
- Wszystkie rodzaje: niewielka premia za bliskość istniejących flag i dróg oraz niewielki składnik losowy.

### 15.4 Wybór celu ataku

Dla każdego wrogiego budynku wojskowego w zasięgu AI sumuje siły: każdy robot liczy się jako `1 + 0.35 × poziom`. Atakuje tylko wtedy, gdy dostępna siła wynosi co najmniej `obrona × przewaga + 0.5`. Najlepszy cel maksymalizuje `atak − obrona × przewaga`, z premią 3 za kwaterę główną. AI wysyła `min(dostępne, ceil(garnizon × przewaga) + 2)` robotów.

## 16. Pokoje i gra online

- Pseudonim: do 18 znaków. Bez niego klient wybiera „Kolonista” z trzycyfrową liczbą.
- Szybka gra: prywatny pokój nazwany twoim pseudonimem, z 1 do 3 przeciwników AI (serwer przyjmuje do 5) na jednym poziomie trudności. Startuje od razu.
- Lobby online: pokazuje wszystkie publiczne pokoje z graczami, prędkością i stanem. Do pokoi w stanie lobby można dołączyć, trwające gry można oglądać.
- Tworzenie pokoju: nazwa do 32 znaków, od 2 do 6 graczy (domyślnie 4).
- W pokoju host może dodawać graczy AI z poziomem trudności, usuwać graczy, ustawiać prędkość (1×, 1,5×, 2×, 3×) i rozpocząć grę, gdy są co najmniej 2 sloty. Każdy gracz może wybrać wolny kolor spośród sześciu kolorów graczy.
- Zaproszenie: „Kopiuj zaproszenie” kopiuje link `/play?room=<id>`.
- Obserwatorzy widzą całą mapę, ale nie mogą wydawać komend.
- Opuszczenie trwającej gry zachowuje twój slot. Twoja kolonia zostaje na mapie i może zostać zaatakowana.
- Powrót do gry: przeglądarka przechowuje token. Gdy połączenie się zerwie albo strona zostanie odświeżona, wracasz do tej samej gry, jeśli zrobisz to w ciągu 5 minut.
- Serwer obsługuje najwyżej 60 pokoi. Pokój zamyka się, gdy nie został w nim żaden połączony gracz ludzki.
- Czat: globalny czat lobby (serwer trzyma ostatnie 100 wiadomości i wysyła nowym osobom ostatnie 30) oraz czat pokoju, który działa także w grze (Enter). Wiadomość ma do 200 znaków.

## 17. Sterowanie

| Wejście | Działanie |
|---|---|
| Lewy przycisk myszy | zaznacza budynek, flagę albo drogę lub wykonuje aktywne narzędzie |
| Prawy przycisk myszy | anuluje aktywne narzędzie, a w przeciwnym razie czyści zaznaczenie |
| Przeciąganie myszą albo jednym palcem | przesuwa mapę (po ruchu o 6 pikseli) |
| W A S D albo strzałki | przesuwają mapę |
| Kółko myszy | przybliżenie (mnożnik 1,12 na krok, zakres od 0,4 do 2,5) |
| Uszczypnięcie dwoma palcami | przybliżenie na ekranach dotykowych |
| Kliknięcie albo przeciągnięcie na minimapie | przesuwa kamerę |
| Spacja | centruje widok na kwaterze głównej |
| R | narzędzie Droga |
| F | narzędzie Flaga |
| X albo Delete | narzędzie Burz |
| Shift + kliknięcie w trybie budowy | stawianie kolejnych budynków tego samego typu |
| Esc | zamyka okno, wychodzi z narzędzia, czyści zaznaczenie albo otwiera menu, w tej kolejności |
| Enter | pisanie na czacie gry |
| P | pauza albo wznowienie (tylko gra solo) |
| M | muzyka włączona albo wyłączona (także przycisk ♪ na górnym pasku) |

Narzędzie Droga: kliknij flagę początkową (albo swój budynek, co oznacza jego flagę, albo wolne pole lub pole drogi, na którym najpierw powstanie nowa flaga), a potem cel: flagę, drogę albo wolne pole. Klient pokazuje podgląd najkrótszej dozwolonej ścieżki na zielono (na czerwono, gdy ścieżki nie ma). Po każdej drodze następna zaczyna się od jej końca. Esc kończy budowanie dróg.

Panel budowy ma trzy zakładki: Podstawy, Przemysł i Wojsko. Każda pozycja pokazuje koszt; pozycje, na które nie wystarcza zapasów w magazynach, są przygaszone. Na wąskich ekranach panel się zwija i otwiera przyciskiem z dźwigiem.

Górny pasek pokazuje sumy magazynowe polimeru, krzemianu, biomasy, energii, wody, rudy, kryształu, stopu, chipów AI i pakietów danych (polimer i krzemian są wyróżnione poniżej 3), a dalej wolne drony i populację, roboty, teren i czas gry. Kliknięcie wpisu w dzienniku zdarzeń, który ma położenie, centruje na nim kamerę.

## 18. Cele

Panel celów śledzi dziewięć kroków i pokazuje kilka najbliższych:

1. Zbuduj Kombajn biomasy
2. Zbuduj Kamieniołom krzemianu
3. Zbuduj Rafinerię polimerów
4. Poszerz teren Posterunkiem (liczy się każdy aktywny budynek wojskowy)
5. Kopalnia rudy i Huta stopów
6. Kopalnia kryształów i Fabryka chipów
7. Uruchom Odlewnię robotów AI
8. Zdobądź budynek wroga
9. Wyeliminuj wszystkich rywali

## 19. Błędy komend

| Kod | Komunikat |
|---|---|
| territory | Poza twoim terytorium |
| occupied | Miejsce zajęte |
| terrain | Nieodpowiedni teren |
| needmineral | Wymaga góry z właściwym złożem |
| flagspace | Brak miejsca na flagę (flagi nie mogą się stykać) |
| crowded | Za blisko innego budynku |
| needwater | Wymaga wody w promieniu 2 pól |
| bounds | Poza mapą |
| path | Nieprawidłowa trasa |
| start | Droga musi zaczynać się na twojej fladze |
| end | Nieprawidłowy koniec drogi |
| blocked | Droga zablokowana |
| target | Nieprawidłowy cel |
| nosoldiers | Brak robotów w zasięgu |
| dead | Jesteś wyeliminowany |
| full | Pokój jest pełny |
| noroom | Pokój nie istnieje |
| busy | Serwer jest pełny, spróbuj za chwilę |
