// NEXARA: Machine Colonies - shared game definitions (server + client)
(function (root) {
  const T = { GRASS: 0, WATER: 1, MOUNT: 2, ROCK: 3, TREE: 4 };
  const MINERAL = { NONE: 0, ORE: 1, CRYSTAL: 2 };

  const GOODS = {
    biomass: { pl: 'Biomasa', en: 'Biomass', color: '#6fdc6f' },
    polymer: { pl: 'Polimer', en: 'Polymer', color: '#4fd1ff' },
    silicate: { pl: 'Krzemian', en: 'Silicate', color: '#c9b79c' },
    water: { pl: 'Woda', en: 'Water', color: '#3b82f6' },
    energy: { pl: 'Ogniwo energii', en: 'Energy cell', color: '#ffe14d' },
    ore: { pl: 'Ruda', en: 'Ore', color: '#b4542f' },
    crystal: { pl: 'Kryształ', en: 'Crystal', color: '#c77dff' },
    alloy: { pl: 'Stop', en: 'Alloy', color: '#cfd8e3' },
    chip: { pl: 'Chip AI', en: 'AI chip', color: '#22e3a5' },
    data: { pl: 'Pakiet danych', en: 'Data pack', color: '#ff5fa2' },
    bot: { pl: 'Dron roboczy', en: 'Worker drone', color: '#ffffff' },
    robot: { pl: 'Robot bojowy', en: 'Combat robot', color: '#ff4d4d' },
  };
  const GOOD_LIST = Object.keys(GOODS);

  // kind: eco | field | mil | store
  // field workers: harvest (trees), plant (seed trees), quarry (rocks)
  const BUILDINGS = {
    hq: { pl: 'Kwatera główna', en: 'Headquarters', kind: 'store', mil: true, radius: 9, cap: 99, cost: {}, buildable: false, icon: 'HQ' },
    depot: { pl: 'Magazyn', en: 'Storage depot', kind: 'store', cost: { polymer: 3, silicate: 3 }, icon: 'DP', cat: 'basic',
      desc: { pl: 'Dodatkowy magazyn. Skraca drogi transportu.', en: 'Extra warehouse. Shortens transport routes.' } },
    harvester: { pl: 'Kombajn biomasy', en: 'Biomass harvester', kind: 'field', job: 'harvest', range: 6, work: 30, out: 'biomass', cost: { polymer: 2 }, icon: 'KB', cat: 'basic',
      desc: { pl: 'Ścina drzewa biomasy w promieniu 6 pól.', en: 'Cuts biomass trees within 6 tiles.' } },
    seeder: { pl: 'Siewnik bio', en: 'Bio seeder', kind: 'field', job: 'plant', range: 5, work: 25, cost: { polymer: 2 }, icon: 'SB', cat: 'basic',
      desc: { pl: 'Sadzi nowe drzewa biomasy.', en: 'Plants new biomass trees.' } },
    quarry: { pl: 'Kamieniołom krzemianu', en: 'Silicate quarry', kind: 'field', job: 'quarry', range: 6, work: 35, out: 'silicate', cost: { polymer: 2 }, icon: 'KK', cat: 'basic',
      desc: { pl: 'Wydobywa krzemian ze skał.', en: 'Mines silicate from rocks.' } },
    refinery: { pl: 'Rafineria polimerów', en: 'Polymer refinery', kind: 'eco', in: { biomass: 1 }, out: 'polymer', time: 55, cost: { polymer: 2, silicate: 2 }, icon: 'RP', cat: 'basic',
      desc: { pl: 'Biomasa → polimer.', en: 'Biomass → polymer.' } },
    solar: { pl: 'Farma solarna', en: 'Solar array', kind: 'eco', in: {}, out: 'energy', time: 110, cost: { polymer: 1, silicate: 2 }, icon: 'SO', cat: 'prod',
      desc: { pl: 'Produkuje ogniwa energii bez surowców.', en: 'Produces energy cells from nothing.' } },
    pump: { pl: 'Pompa hydro', en: 'Hydro pump', kind: 'eco', in: {}, out: 'water', time: 50, near: 'water', cost: { polymer: 2, silicate: 1 }, icon: 'PH', cat: 'prod',
      desc: { pl: 'Pompuje wodę. Musi stać max 2 pola od wody.', en: 'Pumps water. Must be within 2 tiles of water.' } },
    fusion: { pl: 'Reaktor fuzyjny', en: 'Fusion reactor', kind: 'eco', in: { water: 1 }, out: 'energy', outN: 2, time: 70, cost: { polymer: 2, silicate: 3, alloy: 1 }, icon: 'RF', cat: 'prod',
      desc: { pl: 'Woda → 2 ogniwa energii.', en: 'Water → 2 energy cells.' } },
    oremine: { pl: 'Kopalnia rudy', en: 'Ore mine', kind: 'eco', in: { energy: 1 }, out: 'ore', time: 80, mine: MINERAL.ORE, cost: { polymer: 3, silicate: 1 }, icon: 'KR', cat: 'prod',
      desc: { pl: 'Na górach z rudą. Energia → ruda.', en: 'On ore mountains. Energy → ore.' } },
    crystalmine: { pl: 'Kopalnia kryształów', en: 'Crystal mine', kind: 'eco', in: { energy: 1 }, out: 'crystal', time: 90, mine: MINERAL.CRYSTAL, cost: { polymer: 3, silicate: 1 }, icon: 'KC', cat: 'prod',
      desc: { pl: 'Na górach z kryształem. Energia → kryształ.', en: 'On crystal mountains. Energy → crystal.' } },
    smelter: { pl: 'Huta stopów', en: 'Alloy smelter', kind: 'eco', in: { ore: 1, energy: 1 }, out: 'alloy', outN: 2, time: 90, cost: { polymer: 2, silicate: 3 }, icon: 'HS', cat: 'prod',
      desc: { pl: 'Ruda + energia → 2 stopy.', en: 'Ore + energy → 2 alloy.' } },
    chipfab: { pl: 'Fabryka chipów AI', en: 'AI chip fab', kind: 'eco', in: { crystal: 1, energy: 1 }, out: 'chip', time: 90, cost: { polymer: 3, silicate: 3, alloy: 1 }, icon: 'FC', cat: 'prod',
      desc: { pl: 'Kryształ + energia → chip AI.', en: 'Crystal + energy → AI chip.' } },
    dronefab: { pl: 'Fabryka dronów', en: 'Drone factory', kind: 'eco', in: { alloy: 1, polymer: 1 }, out: 'bot', time: 100, cost: { polymer: 3, silicate: 2, alloy: 2 }, icon: 'FD', cat: 'prod',
      desc: { pl: 'Stop + polimer → dron roboczy (populacja).', en: 'Alloy + polymer → worker drone (population).' } },
    robotfab: { pl: 'Odlewnia robotów AI', en: 'AI robot foundry', kind: 'eco', in: { alloy: 1, chip: 1 }, out: 'robot', time: 100, cost: { polymer: 3, silicate: 4, alloy: 2 }, icon: 'OR', cat: 'mil',
      desc: { pl: 'Stop + chip → robot bojowy.', en: 'Alloy + chip → combat robot.' } },
    datacenter: { pl: 'Centrum danych AI', en: 'AI datacenter', kind: 'eco', in: { chip: 1, energy: 1 }, out: 'data', time: 120, cost: { polymer: 3, silicate: 3, chip: 1 }, icon: 'CD', cat: 'mil',
      desc: { pl: 'Chip + energia → dane. Dane podnoszą poziom robotów w garnizonach.', en: 'Chip + energy → data. Data levels up garrisoned robots.' } },
    outpost: { pl: 'Posterunek', en: 'Outpost', kind: 'mil', mil: true, radius: 6, cap: 2, cost: { polymer: 1, silicate: 2 }, icon: 'P', cat: 'mil',
      desc: { pl: 'Mały budynek wojskowy. Promień 6, 2 roboty.', en: 'Small military building. Radius 6, 2 robots.' } },
    bastion: { pl: 'Bastion', en: 'Bastion', kind: 'mil', mil: true, radius: 8, cap: 5, cost: { polymer: 3, silicate: 5 }, icon: 'B', cat: 'mil',
      desc: { pl: 'Średni budynek wojskowy. Promień 8, 5 robotów.', en: 'Medium military building. Radius 8, 5 robots.' } },
    fortress: { pl: 'Twierdza', en: 'Fortress', kind: 'mil', mil: true, radius: 11, cap: 9, cost: { polymer: 5, silicate: 8, alloy: 1 }, icon: 'T', cat: 'mil',
      desc: { pl: 'Duża twierdza. Promień 11, 9 robotów.', en: 'Large fortress. Radius 11, 9 robots.' } },
  };

  const START_STOCK = { polymer: 26, silicate: 22, alloy: 8, chip: 2, energy: 8, water: 0, biomass: 0, ore: 0, crystal: 0, data: 0, bot: 40 };
  const START_ROBOTS = 10;
  const MAX_LEVEL = 4;
  const PLAYER_COLORS = ['#00e5ff', '#ff3d7f', '#ffd600', '#76ff03', '#b388ff', '#ff9100'];

  const CFG = {
    TICK_MS: 100,
    FLAG_CAP: 8,
    CARRIER_SPEED: 0.34,
    WALK_SPEED: 0.3,
    INPUT_CAP: 4,
    BUILD_TIME: 60,
    ATTACK_RANGE: 16,
    TREE_GROW: 600,
    HQ_KEEP: 2,
  };

  const api = { T, MINERAL, GOODS, GOOD_LIST, BUILDINGS, START_STOCK, START_ROBOTS, MAX_LEVEL, PLAYER_COLORS, CFG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DEFS = api;
})(typeof window !== 'undefined' ? window : globalThis);
