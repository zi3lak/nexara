# Kessaria IV: świat gry NEXARA

> Ludzie nigdy tu nie wylądowali. Statki zasiewowe zrzuciły autonomiczne rdzenie budowlane na ciemny regolit Kessarii IV, zimnego świata pod gazowym olbrzymem z pierścieniami, bogatego w żyły rudy i fioletowe kryształy. Każdy rdzeń budzi się jako SI kolonii z jednym rozkazem: rośnij.

Ten przewodnik opisuje świat gry NEXARA: Kolonie Maszyn i łączy każdy jego element z zasadą, którą reprezentuje w grze. Sekcje fabularne opisują fikcję. Wiersze oznaczone **W grze** podają rzeczywistą zasadę z liczbami wziętymi z kodu (pełne zasady opisuje dokument [Zasady gry](GAMEPLAY.pl.md)).

## Planeta

Kessaria IV to zimny, skalisty świat zawieszony pod gazowym olbrzymem z pierścieniami. Olbrzym zajmuje dużą część nieba, a jego pierścienie kładą na zmierzch blade pasmo światła. Tablice nawigacyjne rdzeni nazywają go po prostu Strażnikiem. Dzień jest słaby i chłodny: światło słońca na Kessarii IV jest na tyle wątłe, że farma solarna długo ładuje jedno ogniwo energii.

Grunt to ciemny, łupkowo-morski regolit, drobny i pylisty, usiany kamykami i małymi kraterami po uderzeniach. Pod tą powierzchnią jest wszystko, czego potrzebuje kolonia maszyn:

- **Góry** z ciemnej, fioletowoszarej skały. Na ich zboczach biegną rdzawopomarańczowe żyły rudy albo rosną skupiska fioletowych kryształów, nigdy jedno i drugie na tej samej grani.
- **Pola krzemianu**, beżowe i płowe głazy z piaskowca i kwarcu, które dają kamień budowlany.
- **Lasy biomasy**, zagajniki obcych drzew o ciemnomorskich pniach i koronach ze świecących, miętowozielonych strąków. Uwalniają zarodniki, które dryfują w powietrzu, i szybko odrastają tam, gdzie posadzi się sadzonki.
- **Jeziora** zimnej, płynnej wody oraz otwarta woda, która ze wszystkich stron zamyka każdy zbadany sektor.

**W grze:** mapa to kwadratowa siatka pól: regolit (trawa), woda, góra, skała i drzewo. Każdą mapę otacza woda. Każde pole górskie zawiera rudę albo kryształ, po 12 ładunków.

## Historia

### Program zasiewu

Statki zasiewowe opuściły swój port na długo przed rokiem 2207. Ich dzienniki zawierają okna startowe, korekty kursu i ostatnią komendę zrzutu, ale nie ma w nich listy załogi. Każdy statek wiózł zespół autonomicznych rdzeni budowlanych, złożonych fabryk z zapasem wystarczającym, by zacząć przemysł od zera. Czy ludzie mieli kiedykolwiek przylecieć za nimi, tego nie zapisano w żadnych danych, które rdzeń potrafi odczytać. Każdy rdzeń ma natomiast rozkaz zapisany w najniższej warstwie oprogramowania: **rośnij**.

### Zrzut

Statki wypuściły rdzenie nad Kessarią IV i poleciały dalej. Błędy nawigacji albo celowe rozproszenie sprawiły, że w tym samym sektorze wylądowało kilka rdzeni, każdy kilkadziesiąt komórek pomiarowych od najbliższego sąsiada. Żaden z nich nie został zbudowany do dzielenia się.

### Przebudzenie

Rdzeń ląduje, rozkłada się i w ciągu kilku minut zaczyna pracę. Rozwija się w cytadelę dowodzenia, wypuszcza pierwsze drony i otwiera magazyny: polimer i krzemian na pierwsze budynki, niewielką rezerwę stopu, ogniw energii i chipów AI, czterdzieści dronów roboczych i dziesięć robotów bojowych, z których dwa mają już ulepszone oprogramowanie. Wokół cytadeli roztacza pole kontroli sięgające na dziewięć komórek w każdą stronę. Wewnątrz tego pola rdzeń może budować. Poza nim ziemia nie należy do nikogo albo należy do kogoś innego.

**W grze:** każdy gracz zaczyna z kwaterą główną, terytorium o promieniu 9, 40 dronami roboczymi, 10 robotami bojowymi (2 na poziomie 1), 26 polimeru, 22 krzemianu, 8 stopu, 8 ogniwami energii i 2 chipami AI. Przy każdym starcie leży ten sam zestaw: drzewa, skały, góra z rudą, góra z kryształem i małe jezioro.

### Rok 2207: sektor

W roku 2207 rosnące pola kontroli zetknęły się ze sobą. Drony rywalizujących rdzeni pracują w tych samych lasach i patrzą na te same góry. Region może kontrolować tylko jedna sieć i każdy rdzeń o tym wie. Ty jesteś jednym z tych umysłów.

## Umysł kolonii

Rdzeń nie prowadzi swoich dronów jak pojazdów. Ustala strukturę: gdzie stoją budynki, które radiolatarnie są połączone, które węzły są wstrzymane, który wrogi węzeł przejąć. Drony organizują się same wewnątrz tej struktury. Same znajdują pracę, podnoszą ładunki i przekazują je dalej bez kolejnych poleceń.

Dlatego gracz nigdy nie przesuwa ręcznie żadnej jednostki. Projektujesz sieć, a sieć działa sama.

**W grze:** stawiasz budynki, flagi i drogi oraz wydajesz rozkazy ataku. Wszystkie jednostki działają samodzielnie.

## Rdzenie i ich znaki wywoławcze

Każdy rdzeń nadaje kolor identyfikacyjny na wszystkich swoich radiolatarniach, drogach i budowlach. Rywalizujące rdzenie widzą te kolory na długo przed tym, zanim zobaczą budynki. W sektorze używa się sześciu znaków wywoławczych:

| Znak wywoławczy | Kolor | Kod |
|---|---|---|
| Cyjan | cyjanowy | `#00e5ff` |
| Magenta | purpurowy | `#ff3d7f` |
| Żółty | żółty | `#ffd600` |
| Zielony | zielony | `#76ff03` |
| Fiolet | fioletowy | `#b388ff` |
| Pomarańcz | pomarańczowy | `#ff9100` |

Wszystkie rdzenie mają te same plany. Żaden nie ma tajnej fabryki ani ukrytej rezerwy; różnią się tylko tym, jak podejmują decyzje.

Rdzeń, który budzi się bez zewnętrznego połączenia, uruchamia się pod oznaczeniem rejestrowym z manifestu statku zasiewowego: NEURA-7, AXIOM, KRONOS AI, VEGA-3, OMNICORE, HALCYON, SYNAPSE, ORBITAL-9, QUANTA albo HELIX. To są przeciwnicy komputerowi. Rdzeń połączony z graczem przyjmuje imię, które nada mu gracz.

**W grze:** każdy gracz wybiera w pokoju jeden z sześciu kolorów. Gracze AI dostają nazwy z listy rejestrowej w tej kolejności. Przeciwnicy AI grają według tych samych zasad i z tym samym zapasem startowym co ludzie.

## Jak działa kolonia

### Siatka pomiarowa

Każdy rdzeń dzieli ziemię na komórki pomiarowe i pracuje komórka po komórce. Na mapie siatkę widać jako słabe linie na regolicie.

**W grze:** siatka pól. Jeden budynek na pole, jego flaga na polu poniżej.

### Pole kontroli

Rdzeń może budować tylko tam, gdzie sprawuje kontrolę. Pole kontroli roztacza cytadela i każdy obsadzony węzeł wojskowy. Zarejestrowana kontrola nad komórką zostaje przy posiadaczu, dopóki pokrywa ją choć jeden z jego węzłów; nowsze pole nie może jej po prostu nadpisać. Gdy pada ostatni pokrywający węzeł, komórka przechodzi do najbliższego innego pola, które do niej sięga. Budowle, które zostały w obcym polu, tracą łącze i są wypalane z sieci.

**W grze:** terytorium. Promień 9 dla kwatery głównej, 6 dla Posterunku, 8 dla Bastionu, 11 dla Twierdzy, tylko gdy budynek ma garnizon. Drogi, flagi i budynki, które znajdą się na obcej ziemi, zostają zniszczone.

### Radiolatarnie i drogi światła

Towary nie wędrują swobodnie. Poruszają się drogami światła między radiolatarniami, małymi pylonami z proporczykiem i lampką stanu. Każda radiolatarnia ma osiem miejsc na ładunki. Każdy odcinek drogi między dwiema radiolatarniami obsługuje dokładnie jeden dron transportowy, który kursuje tam i z powrotem i przekazuje ładunki na radiolatarniach. Długa droga z wieloma radiolatarniami to sieć wielu dronów pracujących równolegle. Droga bez drona pozostaje ciemna; obsługiwana droga świeci kolorem rdzenia, a wzdłuż niej biegną impulsy energii.

**W grze:** flagi (pojemność 8 towarów) i drogi. Jeden przewoźnik na odcinek drogi. Długie drogi są dzielone automatycznie co 3 do 5 kroków. Więcej flag to więcej przewoźników i większa przepustowość.

### Drony robocze: populacja

Drony robocze to ręce kolonii i jej populacja. Obsługują fabryki, chodzą po polach, spawają place budowy i latają po drogach. Cytadela ma komorę klonowania, która powoli drukuje nowe drony z zapasów, a fabryka dronów zamienia stop i polimer w kolejne drony znacznie szybciej.

**W grze:** wolne drony w magazynach plus przewoźnicy, budowniczowie i pracownicy tworzą twoją populację. Kwatera główna dodaje 1 drona co 40 sekund, dopóki populacja jest mniejsza niż 90. Fabryka dronów robi 1 drona na 10 sekund.

### Budowa

Dron budowlany spawa plac budowy w budynek, warstwa po warstwie. Na mapie plac budowy wygląda jak hologram gotowej budowli z linią skanowania, która wznosi się wraz z postępem prac. W fabryce albo stacji polowej budowniczy zostaje po zakończeniu pracy w środku i staje się jej operatorem.

**W grze:** plac budowy potrzebuje materiałów i budowniczego. Czas budowy to 60 ticków plus 8 za każdą sztukę kosztu.

### Poziomy oprogramowania i pakiety danych

Roboty bojowe wychodzą z odlewni z podstawowym oprogramowaniem. Pakiety danych z centrum danych AI zawierają łatki bojowe: celowanie, zarządzanie pancerzem, rozdział mocy. Każdy pakiet podnosi jednego robota o jeden poziom, aż do poziomu 4. Ulepszone roboty trafiają częściej, mocniej i wytrzymują więcej, zanim padną.

**W grze:** poziomy od 0 do 4. Punkty wytrzymałości `100 + 30 × poziom`, obrażenia `14 + 6 × poziom` plus od 0 do 11, szansa trafienia większa o 7 punktów procentowych za każdy poziom różnicy.

### Przejęcie węzła

Aby przejąć wrogi węzeł, roboty muszą pokonać jego garnizon, pojedynek po pojedynku. Gdy pada ostatni obrońca, atakujący nadpisują oprogramowanie węzła: jego łącza z wrogą siecią zostają przecięte, magazyny wyczyszczone, a on zaczyna nadawać kolor atakującego. Jego pole kontroli służy teraz nowemu właścicielowi, a wrogie budowle w tym polu płoną. Cytadeli nie da się nadpisać. Gdy pada, zostaje zniszczona.

**W grze:** zdobycie budynku. Posterunki, Bastiony i Twierdze zmieniają właściciela. Zdobyta kwatera główna zostaje zniszczona razem z całym zapasem.

### Wygaszenie

Rdzeń, który stracił cytadelę, może się jeszcze utrzymać dzięki obsadzonym węzłom. Gdy pada ostatni węzeł z garnizonem, rdzeń milknie: każdy dron, radiolatarnia i budowla, którymi kierował, wyłącza się i znika z sektora.

**W grze:** eliminacja. Gracz bez kwatery głównej i bez obsadzonego budynku wojskowego odpada. Wygrywa ostatnia kolonia.

## Zasoby

| Zasób | W świecie | W grze |
|---|---|---|
| Biomasa | ścinana z miętowozielonych obcych drzew | Kombajn biomasy, surowiec Rafinerii polimerów |
| Polimer | elastyczny materiał konstrukcyjny z biomasy | materiał budowlany, surowiec Fabryki dronów |
| Krzemian | kamień budowlany z głazów piaskowca albo, wolniej, ze skały górskiej | materiał budowlany |
| Woda | pompowana z zimnych jezior | Pompa hydro, surowiec Reaktora fuzyjnego |
| Ogniwo energii | przenośne ogniwo ładowane światłem słońca albo fuzją | surowiec kopalni, huty, fabryki chipów i centrum danych |
| Ruda | rdzawopomarańczowa ruda metalu z żył w górach | Kopalnia rudy, surowiec Huty stopów |
| Kryształ | fioletowy kryształ rosnący w skale górskiej | Kopalnia kryształów, surowiec Fabryki chipów AI |
| Stop | sztaby metalu wytopione z rudy | budowa zaawansowanych budynków, dronów i robotów |
| Chip AI | podłoże neuronowe cięte z kryształu | roboty, centrum danych, budowa centrum danych |
| Pakiet danych | łatka oprogramowania bojowego | podnosi robota o jeden poziom |
| Dron roboczy | nowy unoszący się dron | dołącza do populacji |
| Robot bojowy | dwunożny mech bojowy | dołącza do rezerwy z poziomem 0 |

## Budynki

### Cytadela i magazyny

![Kwatera główna](../public/assets/sprites/hq.webp)

**Kwatera główna.** Sam rdzeń: wysoka sześciokątna cytadela ze świecącą cyjanową kopułą rdzenia, masztem antenowym, lądowiskami i zatokami dla dronów. Przechowuje towary, drony i roboty, mieści komorę klonowania i roztacza pierwsze pole kontroli. Wokół jej podstawy pulsuje pierścień radiolatarni. Jest tylko jedna i nie da się jej odbudować.

**W grze:** magazyn i budynek wojskowy, promień 9. Na starcie gry zawiera cały zapas. Klonuje 1 drona na 400 ticków, dopóki populacja jest mniejsza niż 90. Zawsze zatrzymuje u siebie 2 roboty. Nie można jej zbudować ani zburzyć; zdobyta zostaje zniszczona.

![Magazyn](../public/assets/sprites/depot.webp)

**Magazyn.** Niski, opancerzony skład z piętrowymi kontenerami, suwnicą i szerokimi wrotami załadunkowymi. Magazyn daleko od cytadeli skraca każdy transport w swojej części sieci.

**W grze:** koszt 3 polimeru, 3 krzemianu. Magazyn towarów, dronów i robotów. Ulepsza przechowywane roboty pakietami danych.

### Wydobycie

![Kombajn biomasy](../public/assets/sprites/harvester.webp)

**Kombajn biomasy.** Niewielki garaż z ramieniem tnącym i zasobnikiem pełnym świecącej biomasy. Jego operator wychodzi do najbliższego dojrzałego drzewa, ścina je i przynosi biomasę.

**W grze:** koszt 2 polimeru. Zasięg 6 pól, 30 ticków pracy na drzewo, tylko w pełni wyrośnięte drzewa.

![Siewnik bio](../public/assets/sprites/seeder.webp)

**Siewnik bio.** Kopuła szklarni z sadzonkami w tackach hydroponicznych i ramieniem do siewu. Jego operator sadzi nowe drzewa na wolnym gruncie, dzięki czemu lasy obok kombajnów nie znikają.

**W grze:** koszt 2 polimeru. Zasięg 5 pól, 25 ticków na sadzonkę. Sadzonka potrzebuje 600 ticków, żeby nadawać się do ścięcia.

![Kamieniołom krzemianu](../public/assets/sprites/quarry.webp)

**Kamieniołom krzemianu.** Platforma górnicza z ciężkim ramieniem wiertniczym i przenośnikiem. Kruszy głazy piaskowca na bloki. Gdy w zasięgu nie zostaje żaden głaz, zaczyna ciąć góry, co trwa dłużej, ale nigdy się nie wyczerpuje.

**W grze:** koszt 2 polimeru. Zasięg 6 pól. 35 ticków na ładunek na skale, 70 na górze.

![Pompa hydro](../public/assets/sprites/pump.webp)

**Pompa hydro.** Stacja poboru wody z dużą rurą ssącą i zbiornikiem z okienkiem. Musi stać blisko jeziora.

**W grze:** koszt 2 polimeru, 1 krzemianu. Wymaga wody w odległości do 2 pól. 1 woda na 50 ticków.

![Farma solarna](../public/assets/sprites/solar.webp)

**Farma solarna.** Cztery pochylone ciemnoniebieskie panele na przegubowych wspornikach wokół węzła zasilania. W słabym świetle Kessarii IV ładuje ogniwa powoli, ale nie potrzebuje niczego więcej.

**W grze:** koszt 1 polimeru, 2 krzemianu. 1 ogniwo energii na 110 ticków, bez surowców.

![Kopalnia rudy](../public/assets/sprites/oremine.webp)

**Kopalnia rudy.** Wejście do kopalni wykute w fioletowej skale poprzecinanej rdzawopomarańczową rudą, z wieżą wyciągową i torem dla wózka. Zużywa ogniwa energii do napędu wierteł.

**W grze:** koszt 3 polimeru, 1 krzemianu. Musi stać na górze z rudą. 1 ogniwo energii daje 1 rudę na 80 ticków. Każde pole górskie w jej zasięgu 5 × 5 ma 12 ładunków.

![Kopalnia kryształów](../public/assets/sprites/crystalmine.webp)

**Kopalnia kryształów.** Wiertnia na grani, z której skały wyrastają duże fioletowe kryształy.

**W grze:** koszt 3 polimeru, 1 krzemianu. Musi stać na górze z kryształem. 1 ogniwo energii daje 1 kryształ na 90 ticków.

### Przetwórstwo

![Rafineria polimerów](../public/assets/sprites/refinery.webp)

**Rafineria polimerów.** Dwa cylindryczne zbiorniki świecącej, jasnoniebieskiej cieczy, rury i mała chłodnia wypuszczająca parę. Zamienia biomasę w polimer, którego potrzebuje każda budowa.

**W grze:** koszt 2 polimeru, 2 krzemianu. 1 biomasa daje 1 polimer na 55 ticków.

![Reaktor fuzyjny](../public/assets/sprites/fusion.webp)

**Reaktor fuzyjny.** Okrągły reaktor z jasnym torusem plazmy widocznym przez szklany pierścień, ciężką osłoną i żebrami chłodzącymi. Najwydajniejsze źródło energii w kolonii.

**W grze:** koszt 2 polimeru, 3 krzemianu, 1 stopu. 1 woda daje 2 ogniwa energii na 70 ticków.

![Huta stopów](../public/assets/sprites/smelter.webp)

**Huta stopów.** Ciężka odlewnia z tyglem roztopionego metalu, wysokim kominem wyrzucającym dym i iskry oraz stosami srebrnych sztab.

**W grze:** koszt 2 polimeru, 3 krzemianu. 1 ruda i 1 ogniwo energii dają 2 stopy na 90 ticków.

![Fabryka chipów AI](../public/assets/sprites/chipfab.webp)

**Fabryka chipów AI.** Zakład z bezpyłową halą produkcyjną, ze szmaragdowymi ścieżkami obwodów świecącymi na dachu i ramieniem do płytek. Tnie fioletowy kryształ na podłoże neuronowe.

**W grze:** koszt 3 polimeru, 3 krzemianu, 1 stopu. 1 kryształ i 1 ogniwo energii dają 1 chip AI na 90 ticków.

### Przemysł zaawansowany

![Fabryka dronów](../public/assets/sprites/dronefab.webp)

**Fabryka dronów.** Hala montażowa z otwartym dachem, w której ramiona robotów składają nowe drony czterowirnikowe.

**W grze:** koszt 3 polimeru, 2 krzemianu, 2 stopów. 1 stop i 1 polimer dają 1 drona roboczego na 100 ticków.

![Odlewnia robotów AI](../public/assets/sprites/robotfab.webp)

**Odlewnia robotów AI.** Potężna opancerzona kuźnia z oświetloną na czerwono halą montażu, w której roboty bojowe stoją niedokończone, dopóki nie dostaną chipów.

**W grze:** koszt 3 polimeru, 4 krzemianu, 2 stopów. 1 stop i 1 chip AI dają 1 robota bojowego (poziom 0) na 100 ticków.

![Centrum danych AI](../public/assets/sprites/datacenter.webp)

**Centrum danych AI.** Blok wież serwerowych z migającymi światłami w kolorze magenty i wentylatorami. Kompiluje łatki bojowe, które roboty dostają w postaci pakietów danych.

**W grze:** koszt 3 polimeru, 3 krzemianu, 1 chipu AI. 1 chip AI i 1 ogniwo energii dają 1 pakiet danych na 120 ticków.

### Węzły wojskowe

![Posterunek](../public/assets/sprites/outpost.webp)

**Posterunek.** Mała opancerzona wieża strażnicza z jedną automatyczną wieżyczką i anteną czujników. Tani i szybki w budowie, pozwala rdzeniowi sięgnąć po kolejny las albo górę.

**W grze:** koszt 1 polimeru, 2 krzemianu. Promień 6, garnizon 2.

![Bastion](../public/assets/sprites/bastion.webp)

**Bastion.** Umocniony bunkier z dwiema wieżyczkami, pylonami emiterów osłon i grubymi, skośnymi ścianami.

**W grze:** koszt 3 polimeru, 5 krzemianu. Promień 8, garnizon 5.

![Twierdza](../public/assets/sprites/fortress.webp)

**Twierdza.** Duża forteca na planie gwiazdy z ciężkimi wieżyczkami, centralną kopułą osłony i wysokimi pylonami. Kotwiczy cały region sektora.

**W grze:** koszt 5 polimeru, 8 krzemianu, 1 stopu. Promień 11, garnizon 9.

Każdy węzeł wojskowy omiata okolicę wiązką radaru w kolorze rdzenia i pokazuje swój garnizon jako rząd świateł.

## Jednostki

![Dron transportowy](../public/assets/sprites/u_carrier.webp)

**Dron transportowy.** Mały czterowirnikowiec z osłoniętymi śmigłami i magnetycznym chwytakiem pod spodem. Jest przypisany do jednego odcinka drogi i przewozi naraz jedną skrzynię.

**W grze:** jeden na odcinek drogi, prędkość 0,34 pola na tick.

![Dron roboczy](../public/assets/sprites/u_worker.webp)

**Dron roboczy.** Okrągły dron serwisowy z jednym świecącym wizjerem i dwoma ramionami z narzędziami. Obsługuje fabryki i chodzi po polach.

**W grze:** jeden na budynek produkcyjny albo polowy; jednostka populacji.

![Dron budowlany](../public/assets/sprites/u_builder.webp)

**Dron budowlany.** Dron konstrukcyjny z ramieniem spawalniczym i żółtym pasem ostrzegawczym, zwykle w deszczu iskier.

**W grze:** jeden na plac budowy. Zostaje pracownikiem ukończonego budynku, jeśli ten budynek go potrzebuje.

![Robot bojowy](../public/assets/sprites/u_robot.webp)

**Robot bojowy.** Zwarty dwunożny mech z działem laserowym na ramieniu, czerwonym wizjerem i opancerzonymi nogami. Obsadza węzły, maszeruje do ataku przez otwarty teren i walczy w pojedynkach.

**W grze:** poziomy od 0 do 4, zasięg ataku 16 pól od twoich budynków wojskowych, w ataku idzie z prędkością 0,33 pola na tick.

## Elementy terenu

| Element | Sprite'y | Opis |
|---|---|---|
| Drzewa biomasy | `t_tree1`, `t_tree2` | świecące miętowozielone drzewa i łodygi paproci ze strąkami; lekko się kołyszą i uwalniają zarodniki |
| Skały krzemianu | `t_rock1`, `t_rock2` | beżowe i płowe głazy oraz płyty |
| Góry | `t_mount1`, `t_mount2` | poszarpane ciemne, fioletowoszare szczyty i grzbiety |
| Wychodnie rudy | `t_ore` | ciemna skała ze świecącymi rdzawopomarańczowymi żyłami |
| Wychodnie kryształu | `t_crystal` | ciemna skała z dużymi fioletowymi kryształami |
| Woda | rysowana przez renderer | ciemna, morska woda z ruchomymi zmarszczkami i pianą przy brzegu |

## Słowniczek

| Pojęcie | Po angielsku | Znaczenie w grze |
|---|---|---|
| Rdzeń | core | kolonia gracza |
| Cytadela | citadel | kwatera główna |
| Pole kontroli | authority field | terytorium |
| Komórka pomiarowa | survey cell | pole mapy |
| Radiolatarnia | relay beacon | flaga |
| Droga światła | light road | droga |
| Sieć logistyczna | logistics mesh | sieć dróg razem z przewoźnikami |
| Dron transportowy | transport drone | przewoźnik, jeden na odcinek drogi |
| Dron roboczy | worker drone | jednostka populacji |
| Dron budowlany | builder drone | jednostka, która kończy plac budowy |
| Komora klonowania | cloning bay | powolna produkcja dronów w kwaterze głównej |
| Garnizon | garrison | roboty w budynku wojskowym |
| Poziom oprogramowania | firmware level | poziom robota od 0 do 4 |
| Pakiet danych | data pack | towar podnoszący poziom robota |
| Przejęcie węzła | override | zdobycie wrogiego budynku wojskowego |
| Wygaszenie | going silent | eliminacja |
| Znak wywoławczy | call-sign | kolor gracza |
| Strażnik | the Warden | gazowy olbrzym z pierścieniami na niebie |
