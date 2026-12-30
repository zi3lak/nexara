# NEXARA gameplay reference

This document describes the rules of NEXARA: Machine Colonies as they are implemented in `shared/defs.js`, `server/game.js`, `server/ai.js`, `server/index.js` and `public/app.js`. Every number below is taken from that code. When the code and this text disagree, the code wins.

The simulation runs in ticks. At game speed 1× one tick lasts 100 ms (`CFG.TICK_MS = 100`), so 10 ticks are one second and 600 ticks are one minute. All times are given in ticks first and in seconds at 1× second. Higher game speeds shorten real time only; the number of ticks for every action stays the same.

## 1. What kind of game this is

NEXARA is a real-time economy and conquest strategy in the tradition of The Settlers. You never steer a unit directly. You place buildings, flags and roads, and autonomous drones do the rest: they carry goods along road segments, staff buildings, harvest the land and assemble construction sites. Combat robots garrison military buildings, push the border outwards and storm enemy buildings when you order an attack.

The server is authoritative. The browser only sends commands and draws what the server reports. Computer opponents use the same game functions as human players.

You win when every other colony has been eliminated.

## 2. Time and game speed

| Speed | Tick interval | Ticks per real second |
|---|---|---|
| 1× | 100 ms | 10 |
| 1.5× | 67 ms | 15 |
| 2× | 50 ms | 20 |
| 3× | 33 ms | 30 |

The interval is `Math.round(100 / speed)` milliseconds. The room host chooses the speed in the room screen before the start. The server snapshot goes out every second tick, which is 5 times per second at 1×.

The clock in the top bar and in the event log shows game time computed from the tick counter (600 ticks per minute), so at 3× the clock runs three times faster than a wall clock.

Pause is available only in a room with exactly one human player (a solo game against AI). Use the P key or the Pause entry in the menu. In rooms with two or more humans the pause request is ignored.

## 3. The map

### 3.1 Size and terrain

The map is a square grid of tiles. With 2 players it is 52 × 52 tiles; with 3 to 6 players it is 68 × 68 tiles. The outermost ring of tiles is always water.

| Terrain | Code | Buildings | Flags and roads | Walking | Notes |
|---|---|---|---|---|---|
| Grass (regolith) | 0 | yes | yes | yes | the only terrain for normal buildings |
| Water | 1 | no | no | no | needed next to a Hydro pump |
| Mountain | 2 | mines only | yes | yes | holds ore or crystal, 12 loads per tile |
| Rock | 3 | no | no | yes | silicate deposit, removed when empty |
| Tree | 4 | no | no | yes | biomass, regrows from seedlings |

### 3.2 Map generation

The map comes from a seed. The server picks the seed with `crypto.randomInt(1, 2^31)` and feeds it to a mulberry32 random generator. Five value noise layers are built with grid scales 11, 5, 6, 4 and 3 tiles. For each tile:

1. height `h = 0.7 × noise11 + 0.3 × noise5`
2. `h < 0.20` gives water, `h > 0.76` gives mountain
3. otherwise forest noise above 0.62 gives a tree, rock noise above 0.82 gives rock, everything else is grass
4. a mountain tile holds ore when the mineral noise is above 0.5, crystal otherwise, with 12 loads
5. a generated rock tile holds 4, 5 or 6 loads of silicate; a generated tree starts fully grown

### 3.3 Start positions

Starts sit 11 tiles from the edges. Slots are filled in this order:

| Slot | 52 × 52 map | 68 × 68 map |
|---|---|---|
| 1 | (11, 11) | (11, 11) |
| 2 | (40, 40) | (56, 56) |
| 3 | (40, 11) | (56, 11) |
| 4 | (11, 40) | (11, 56) |
| 5 | (26, 11) | (34, 11) |
| 6 | (26, 40) | (34, 56) |

A 2 player game always uses the 52 tile map, so slots 3 to 6 on that map are not used in practice.

### 3.4 Starting resource kit

Every start receives the same kit, placed relative to the HQ and turned towards the map centre. `dx` and `dy` are the signs of the direction to the centre (`dy` is 1 when the start is level with the centre). The two starts on the vertical centre line have no horizontal direction to the centre, so they get one of their own: the top centre start uses `dx` = 1 and the bottom centre start `dx` = -1. Their kits are therefore diagonal and point-symmetric to each other, like the corner kits. `test/rules.js` checks for 2 to 6 players and several seeds that every start has at least 20 tree tiles, 5 rock tiles, 10 ore tiles and 10 crystal tiles within 10 tiles of its HQ.

| Feature | Centre offset | Radius |
|---|---|---|
| Cleared grass around the HQ | (0, 0) | 5 |
| Tree grove A | (−4·dx, +5·dy) | 2.6 |
| Tree grove B | (+5·dx, −4·dy) | 2.6 |
| Rock field A | (−5·dx, −3·dy) | 1.6 |
| Rock field B | (+3·dx, +6·dy) | 1.6 |
| Ore mountain | (+9·dx, +2·dy) | 2.3 |
| Crystal mountain | (+2·dx, +9·dy) | 2.3 |
| Small lake | (−6·dx, +1·dy) | 1.5 |
| Grass core, cleared again | (0, 0) | 2.5 |

Rock tiles created by the kit hold 5 loads each. Kit mountains hold 12 loads per tile like all mountains.

## 4. Starting state

Each player starts with:

- a Headquarters on the start tile, its flag on the tile below it
- territory with radius 9 around the HQ
- 40 free worker drones in the HQ
- 10 combat robots in the HQ: 2 at level 1 and 8 at level 0
- this stock in the HQ:

| Good | Amount |
|---|---|
| Polymer | 26 |
| Silicate | 22 |
| Alloy | 8 |
| Energy cell | 8 |
| AI chip | 2 |
| Biomass, water, ore, crystal, data pack | 0 |

## 5. Goods

There are 12 goods. Ten of them are materials. Two are units that travel as cargo until they reach a warehouse.

| Good | Polish name | Produced by | Used by |
|---|---|---|---|
| Biomass | Biomasa | Biomass harvester | Polymer refinery |
| Polymer | Polimer | Polymer refinery | construction, Drone factory |
| Silicate | Krzemian | Silicate quarry | construction |
| Water | Woda | Hydro pump | Fusion reactor |
| Energy cell | Ogniwo energii | Solar array, Fusion reactor | mines, Alloy smelter, AI chip fab, AI datacenter |
| Ore | Ruda | Ore mine | Alloy smelter |
| Crystal | Kryształ | Crystal mine | AI chip fab |
| Alloy | Stop | Alloy smelter | construction, Drone factory, AI robot foundry |
| AI chip | Chip AI | AI chip fab | construction of the AI datacenter, AI robot foundry, AI datacenter |
| Data pack | Pakiet danych | AI datacenter | robot level ups |
| Worker drone | Dron roboczy | Drone factory | becomes a free drone in a warehouse |
| Combat robot | Robot bojowy | AI robot foundry | becomes a level 0 robot in a warehouse |

Polymer and silicate are the two construction materials. Alloy is needed for the Fusion reactor, AI chip fab, Drone factory, AI robot foundry and Fortress. The AI datacenter also needs one AI chip to build.

## 6. Flags and roads

### 6.1 Flags

A flag is a node of the road network and a drop point for goods. Every building owns the flag on the tile directly below it.

A flag can be placed on a tile that:

- is inside your territory
- is grass or mountain (not water, tree or rock)
- has no building and no flag
- has no flag on any of the 8 neighbouring tiles (flags never touch, not even diagonally)

A flag placed on one of your road tiles splits that road into two segments. Each flag holds at most 8 goods (`CFG.FLAG_CAP`).

### 6.2 Roads

A road is a path of orthogonal steps from one of your flags to another flag or to a new flag.

- The path has 2 to 120 tiles (1 to 119 steps), every step goes to a side neighbour, no tile repeats.
- It must start on your own flag.
- Inner tiles must be your territory, must not be water, tree or rock, and must be free of buildings, flags and other roads.
- The last tile is either another of your flags, or a tile where a flag can be placed (including one of your own road tiles, which is then split).

After a road is created, long roads are cut automatically to add carriers. While a segment has more than 6 tiles, the server places a flag on the first valid tile that is at least 3 steps from the start and at least 3 steps from the end. Segments therefore end up 3 to 5 steps long when the terrain allows it.

### 6.3 Transport drones

Each road segment between two flags gets one transport drone. The drone comes from the nearest warehouse that has a free worker drone and is connected to the segment by road; it walks there along the roads. A road without a carrier is drawn faint and dashed; with a carrier it shows the animated energy flow in your colour.

The carrier waits in the middle of its segment. It picks up a good that has to travel along its segment, checking the nearer end first, carries it to the other flag at 0.34 tiles per tick (3.4 tiles per second) and drops it there. When the target flag is full (8 goods), the carrier swaps its cargo with a good waiting there to travel back along the same segment; if there is none, it waits. It also refuses to pick up when the far flag is full and nothing there wants to come back.

More flags on a long route mean more carriers and more throughput. This is the main logistics lever of the game.

### 6.4 Routing

Goods move from flag to flag along the cheapest route. The cost of a segment is its number of steps plus 1, so every extra flag adds a small penalty. Routes are computed with Dijkstra's algorithm from the destination flag and cached; the cache is cleared whenever any road changes.

A good that has a destination but no route waits on its flag. After 300 ticks (30 s) its destination is cleared and the next economy pass assigns it again.

### 6.5 Automatic road connection

With "Auto-connect new buildings with roads" enabled (default on), a new building's flag is connected automatically. The same function runs when you press "Connect by road" in the selection panel. It searches outwards from the flag over free road tiles to the nearest of your flags that already reaches a warehouse, or to one of your connected road tiles (more than 1 tile away from the start) where a flag can be inserted. The resulting road may have at most 120 tiles. If no path exists, you get the message "Could not auto-route a road" and must connect the building by hand (R).

### 6.6 Demolishing

- Removing a road returns its carrier to a warehouse. A good the carrier was holding is dropped on an end flag (if the flag holds fewer than 12 goods) or destroyed.
- Removing a flag removes all its roads, its building and all goods lying on it. The HQ flag cannot be removed.
- Removing a building leaves its flag in place.

## 7. Buildings

### 7.1 Placement rules

A building occupies one tile and its flag occupies the tile below. Placement at (x, y) is valid when:

- both tiles are inside your territory and inside the map, and the flag tile is not on the bottom border row
- the building tile is free of buildings, flags and roads
- the building tile is grass; mines instead need a mountain tile with the matching mineral (ore or crystal)
- the flag tile is not water, tree or rock and has no building
- the flag tile already holds your flag without a building, or a new flag can be placed there (it may be one of your road tiles)
- there is no building directly to the left or right of the building tile
- the Hydro pump additionally needs a water tile within the 5 × 5 square around it (2 tiles in each direction)

In build mode the client highlights every valid tile in green, shows a transparent preview of the building under the cursor and, for military buildings, a circle with the territory radius.

### 7.2 Construction

A new building starts as a construction site. It needs:

1. its materials, delivered by road
2. a builder drone, which walks from a warehouse along the roads

Construction time is `60 + 8 × (total number of cost items)` ticks. The site advances by 1 per tick while the builder is present, but never beyond the share of materials delivered so far. With all materials on site, construction takes exactly the listed time.

When the site is finished, the builder of a production or field building stays inside as its worker. The builder of a warehouse or military building returns to a warehouse as a free drone.

### 7.3 All buildings

| Building | Polish name | Menu | Cost | Build ticks (s) | Type |
|---|---|---|---|---|---|
| Headquarters | Kwatera główna | not buildable | none | none | warehouse, military |
| Storage depot | Magazyn | Basic | 3 polymer, 3 silicate | 108 (10.8) | warehouse |
| Biomass harvester | Kombajn biomasy | Basic | 2 polymer | 76 (7.6) | field |
| Bio seeder | Siewnik bio | Basic | 2 polymer | 76 (7.6) | field |
| Silicate quarry | Kamieniołom krzemianu | Basic | 2 polymer | 76 (7.6) | field |
| Polymer refinery | Rafineria polimerów | Basic | 2 polymer, 2 silicate | 92 (9.2) | production |
| Solar array | Farma solarna | Industry | 1 polymer, 2 silicate | 84 (8.4) | production |
| Hydro pump | Pompa hydro | Industry | 2 polymer, 1 silicate | 84 (8.4) | production |
| Fusion reactor | Reaktor fuzyjny | Industry | 2 polymer, 3 silicate, 1 alloy | 108 (10.8) | production |
| Ore mine | Kopalnia rudy | Industry | 3 polymer, 1 silicate | 92 (9.2) | production |
| Crystal mine | Kopalnia kryształów | Industry | 3 polymer, 1 silicate | 92 (9.2) | production |
| Alloy smelter | Huta stopów | Industry | 2 polymer, 3 silicate | 100 (10.0) | production |
| AI chip fab | Fabryka chipów AI | Industry | 3 polymer, 3 silicate, 1 alloy | 116 (11.6) | production |
| Drone factory | Fabryka dronów | Industry | 3 polymer, 2 silicate, 2 alloy | 116 (11.6) | production |
| AI robot foundry | Odlewnia robotów AI | Military | 3 polymer, 4 silicate, 2 alloy | 132 (13.2) | production |
| AI datacenter | Centrum danych AI | Military | 3 polymer, 3 silicate, 1 AI chip | 116 (11.6) | production |
| Outpost | Posterunek | Military | 1 polymer, 2 silicate | 84 (8.4) | military |
| Bastion | Bastion | Military | 3 polymer, 5 silicate | 124 (12.4) | military |
| Fortress | Twierdza | Military | 5 polymer, 8 silicate, 1 alloy | 172 (17.2) | military |

### 7.4 Production buildings

A production building needs a worker drone inside. It keeps up to 4 units of each input (`CFG.INPUT_CAP`) and orders at most 2 at a time. A cycle runs only while all inputs are present and the flag has room for the whole output. The cycle timer advances by 1 per tick and keeps its progress while the building waits. At the end of a cycle the inputs are consumed and the output appears on the flag.

| Building | Input per cycle | Output per cycle | Cycle ticks (s) | Maximum output per minute at 1× |
|---|---|---|---|---|
| Polymer refinery | 1 biomass | 1 polymer | 55 (5.5) | 10.9 |
| Solar array | none | 1 energy cell | 110 (11.0) | 5.5 |
| Hydro pump | none | 1 water | 50 (5.0) | 12.0 |
| Fusion reactor | 1 water | 2 energy cells | 70 (7.0) | 17.1 |
| Ore mine | 1 energy cell | 1 ore | 80 (8.0) | 7.5 |
| Crystal mine | 1 energy cell | 1 crystal | 90 (9.0) | 6.7 |
| Alloy smelter | 1 ore, 1 energy cell | 2 alloy | 90 (9.0) | 13.3 |
| AI chip fab | 1 crystal, 1 energy cell | 1 AI chip | 90 (9.0) | 6.7 |
| Drone factory | 1 alloy, 1 polymer | 1 worker drone | 100 (10.0) | 6.0 |
| AI robot foundry | 1 alloy, 1 AI chip | 1 combat robot | 100 (10.0) | 6.0 |
| AI datacenter | 1 AI chip, 1 energy cell | 1 data pack | 120 (12.0) | 5.0 |

The per minute column is the theoretical ceiling with uninterrupted supply. Useful ratios that follow from it:

- One Hydro pump (12 water per minute) more than covers one Fusion reactor (8.6 water per minute).
- One Fusion reactor (17.1 energy per minute) produces about as much as three Solar arrays (16.4).
- An Alloy smelter at full speed uses 6.7 ore and 6.7 energy per minute; one Ore mine supplies 7.5 ore but itself uses 7.5 energy.

### 7.5 Mines

Ore and crystal mines must stand on a mountain tile with their mineral. For each cycle the mine looks for a mountain tile with its mineral and at least one load left inside the 5 × 5 square around it. Each finished cycle removes one load from that tile. Every mountain tile starts with 12 loads. When no load is left in reach, the mine reports "Resources depleted" and stops.

### 7.6 Field buildings

Field buildings send their worker out onto the land.

| Building | Job | Range (tiles) | Work time ticks (s) | Output |
|---|---|---|---|---|
| Biomass harvester | cuts fully grown trees | 6 | 30 (3.0) | 1 biomass |
| Silicate quarry | breaks rock, or mountain if no rock is in range | 6 | 35 (3.5) on rock, 70 (7.0) on mountain | 1 silicate |
| Bio seeder | plants seedlings | 5 | 25 (2.5) | none |

The cycle:

1. The worker waits inside for 15 ticks (1.5 s).
2. The building picks the nearest suitable tile within its circular range and reserves it, so two workers never take the same tile. The target tile must belong to the building's owner or to nobody: harvesters and quarries may work on their own and on neutral land, never on enemy land, and seeders plant only on their own land. The check runs again when the worker arrives, so if the border moved while the worker was walking it returns empty handed.
3. The worker walks there over any non-water tiles at 0.3 tiles per tick (3 tiles per second), works for the listed time, and walks back.
4. Back inside, the output is placed on the flag as soon as the flag has room.

Example: a tree 3 steps away gives about 15 + 10 + 30 + 10 + 1 = 66 ticks (6.6 s) per biomass.

Targets in detail:

- Harvester: tree tiles at full growth (600 growth points). Cutting turns the tile into grass.
- Quarry: rock tiles first. Each break removes one load; an empty rock tile turns into grass. Mountain tiles without a building are used only when no rock is in range; they never run out for the quarry and do not lose ore or crystal loads, but the work takes twice as long.
- Seeder: free grass tiles with no flag or building on the 3 × 3 square around them and no road on the tile below. The choice has a small random element so plantings spread out.

If no target exists, the building reports "Resources depleted" and keeps checking every 15 ticks.

### 7.7 Tree growth

A planted seedling starts with 1 growth point. Every 10 ticks every tree that is not fully grown gains 10 points, up to 600. A seedling therefore needs 600 ticks (60 s) to become harvestable. Trees appear small below 300 points, medium from 300, and full size at 600.

### 7.8 Warehouses

The Headquarters and the Storage depot are warehouses. Warehouses:

- store goods, free worker drones and combat robots
- supply construction sites and production buildings with goods (a good taken from a warehouse appears on the warehouse flag, which must have fewer than 8 goods)
- receive every good that has no other destination; it goes to the nearest warehouse reachable by road
- send out builders, workers, carriers and soldiers

Drones released by demolition or by a finished military or warehouse construction always go to the HQ if you still have one, otherwise to any other warehouse.

The HQ has two extra functions:

- Cloning bay: every 400 ticks (40 s) the HQ adds one free worker drone while your population is below 90.
- It counts as a military building with radius 9. Its combat robots are its garrison.

A warehouse with data packs in stock raises the level of one stored robot every 50 ticks (5 s), always the lowest one below level 4.

### 7.9 Military buildings

| Building | Territory radius | Garrison capacity |
|---|---|---|
| Headquarters | 9 | all stored robots |
| Outpost | 6 | 2 |
| Bastion | 8 | 5 |
| Fortress | 11 | 9 |

After construction a military building requests robots until it is full. Every economy pass (every 5 ticks) the nearest warehouse with spare robots sends at most 2, strongest first; the HQ always keeps 2 robots (`CFG.HQ_KEEP`). Soldiers walk along the roads, so the building must be connected.

A military building claims territory only while it has at least one robot inside. When the first robot arrives, territory is recalculated and you get the event "Garrison occupied a building".

While any of its robots is below level 4, a military building orders one data pack at a time. A data pack inside a military building is used on the next tick to raise the lowest robot by one level.

### 7.10 Pause and demolition

The selection panel offers Pause and Resume for active production and field buildings. A paused building orders nothing and does not work.

You can demolish any of your buildings except the HQ, with the Demolish tool (X) or the button in the selection panel.

- Materials delivered to a site and goods stored inside a building are lost. Nothing is refunded.
- The worker or builder returns to a warehouse as a free drone.
- Robots of a demolished military building go to the nearest warehouse as stored robots.
- Goods on their way to the building are sent elsewhere.

## 8. The economy pass

Every 5 ticks the server runs an economy pass for each living player:

1. It collects requests. Construction sites ask for every missing material (priority 0). Production buildings that are not paused ask for each input below 4, at most 2 per input (priority 1). Active military buildings ask for one data pack when a robot is below level 4 and no data pack is present or on the way (priority 2).
2. It sorts requests by priority, then in a rotating order based on building id and tick, so no building starves permanently.
3. It serves at most 40 units per player per pass. For each unit it chooses the closest source by route cost: a loose good lying on a flag (not being carried, and either without a destination or on its way to a warehouse), or warehouse stock (warehouse route cost plus 2, and only when the warehouse flag has fewer than 8 goods).
4. It dispatches units: a builder to each site without one, a worker to each active production or field building without one, robots to military buildings below capacity, and a carrier to each road segment without one.
5. Every loose good without a destination is sent to the nearest warehouse reachable by road, or stored at once if it already lies on that warehouse flag.

Everything travels by road. A building that is not connected to a warehouse shows a red marker and the warning "Not connected to a warehouse by road!". It receives no builder, no worker, no materials and no robots.

## 9. Population

Free worker drones are the colony's population. Every carrier, builder and worker is a drone taken from a warehouse. Your population is the number of free drones in warehouses plus all carriers, builders and workers in the field. The top bar shows `free / population`.

Sources of new drones:

- 40 at the start
- the HQ cloning bay: 1 per 400 ticks (40 s) while population is below 90
- the Drone factory: 1 per 100 ticks (10 s) at full supply

Drones are never killed. When a building, flag or road disappears, for any reason, its drones go back to a warehouse.

## 10. Combat robots and levels

Combat robots come from the AI robot foundry. A robot arrives in a warehouse as level 0. Levels go from 0 to 4 (`MAX_LEVEL = 4`). Data packs raise levels: one level per data pack, in warehouses every 50 ticks per pack, in military buildings on the next tick.

| Level | Hit points | Damage per hit |
|---|---|---|
| 0 | 100 | 14 to 25 |
| 1 | 130 | 20 to 31 |
| 2 | 160 | 26 to 37 |
| 3 | 190 | 32 to 43 |
| 4 | 220 | 38 to 49 |

Hit points are `100 + 30 × level`. Damage is `14 + 6 × level` plus a random 0 to 11.

## 11. Territory

Territory belongs to players tile by tile. Claiming buildings are the HQ and every active military building with at least one robot.

When territory is recalculated:

1. A tile keeps its current owner if that owner is still alive and still covers it with one of its own claiming buildings. Established land is not lost to a newer neighbour with an overlapping radius.
2. Any other tile goes to the owner of the nearest claiming building whose radius covers it (Euclidean distance), or to nobody.
3. The tile of each claiming building and its flag tile always belong to its owner.
4. Then everything left on foreign land burns: road segments with an inner tile outside their owner's land, buildings outside their owner's land (except active military buildings that still have robots) and flags outside their owner's land.

Recalculation happens when a military building receives its first robot, when an active military building is destroyed, after a capture and after an elimination. The land count in the player list and the top bar is the number of tiles you own.

## 12. Combat

### 12.1 Ordering an attack

Select an enemy military building (Outpost, Bastion, Fortress or Headquarters) that is completed. The panel shows the number of available attackers and a slider. The default is the target's garrison plus 2, limited by availability.

Attackers come from your active military buildings and your HQ whose centre lies within 16 tiles of the target (`CFG.ATTACK_RANGE`, straight line). Each source keeps one robot, the HQ keeps 2. Closest sources send first, each sends its strongest robots first. One order sends 1 to 40 robots.

Attackers do not need roads. They walk over any non-water tiles at 0.33 tiles per tick (3.3 tiles per second), starting one after another, to one of 10 positions around the target's flag. The defender gets the event "You are under attack!" with a map ping.

### 12.2 Duels

Each target building hosts one duel at a time. The first attacker in the queue fights the strongest robot of the garrison, which steps out of the building.

Every 6 ticks (0.6 s) a round is resolved:

- the attacker hits with probability `0.55 + 0.07 × (attacker level − defender level)` and deals `14 + 6 × attacker level` plus 0 to 11 damage
- the defender hits with probability `0.53 + 0.07 × (defender level − attacker level)` and deals `14 + 6 × defender level` plus 0 to 11 damage

Both rolls happen in the same round. The defender's death is checked first.

- Defender destroyed: the attacker scores a kill and returns to the queue with the hit points it has left. If the garrison is now empty, the building is captured.
- Attacker destroyed: the defender scores a kill and goes back into the building. It returns at full strength, because a garrison stores only levels, not damage.

At equal levels the attacker hits slightly more often (55 % against 53 %), but defenders recover fully between duels and attackers do not.

If an attacker arrives at an active military building with an empty garrison, the building is captured at once.

Attackers whose target disappears or becomes theirs return home: to their source building if it still belongs to them, otherwise to the nearest of their own active military buildings. They rejoin its garrison if there is room (the HQ always has room), otherwise they go to a warehouse.

### 12.3 Capture

When an Outpost, Bastion or Fortress is captured:

- all roads at its flag are removed and the goods on the flag are destroyed
- its stock and pending deliveries are cleared
- it changes owner; attackers at the site move in up to its capacity, the rest go home
- territory is recalculated, so enemy buildings, roads and flags now on your land burn

When a Headquarters is captured it is destroyed together with its flag and its whole stock. The loser gets "Your headquarters was destroyed!", the winner gets "You destroyed an enemy headquarters!". The attackers go home.

Both cases count as a conquest in the statistics.

## 13. Elimination and victory

Every 20 ticks the server checks each living player. A player who has no claiming building left (no HQ and no active military building with robots) is eliminated. Losing the HQ alone is not enough while you still hold a garrisoned military building.

Elimination removes all of that player's buildings, flags, roads, goods and units from the map. Every player gets the message "<name> has been eliminated".

Surrender (in the game menu, with confirmation) eliminates you at once.

The game ends when at most one player is alive. The last one is the winner. If nobody is left, there is no winner and spectators see "Draw".

## 14. Statistics and leaderboard

The server tracks for every player:

| Statistic | Meaning |
|---|---|
| Max land | the largest number of tiles owned at any moment |
| Buildings | completed constructions |
| Produced | goods created by production and field buildings |
| Kills | enemy robots destroyed in duels |
| Losses | own robots destroyed in duels or lost with a military building destroyed by the enemy |
| Conquests | captured or destroyed enemy military buildings and HQs |

The end screen shows this table for all players together with the game length in minutes.

When a game ends normally, every human player is recorded in the leaderboard: games, wins, kills and conquests, keyed by nickname (case-insensitive). AI players are not recorded. The leaderboard lists the top 50, ordered by wins and then by games.

## 15. AI opponents

AI players use the server's own game functions: build, demolish and attack go through the same command handler as human commands, and road connection uses the same automatic routing as the "Connect by road" button. They receive no extra resources. There is no fog of war in NEXARA, so AI and humans see the same map.

### 15.1 Difficulty settings

| Setting | Easy | Normal | Hard |
|---|---|---|---|
| Decision interval | 45 ticks (4.5 s) | 22 ticks (2.2 s) | 11 ticks (1.1 s) |
| No attacks before | 9000 ticks (15 min) | 4500 ticks (7.5 min) | 2400 ticks (4 min) |
| Minimum time between attacks | 270 ticks (27 s) | 132 ticks (13.2 s) | 66 ticks (6.6 s) |
| Required strength ratio | 2.2 | 1.35 | 1.0 |
| Parallel construction sites | 2 | 3 | 5 |
| One extra military building every | 2600 ticks (4 min 20 s) | 1700 ticks (2 min 50 s) | 1100 ticks (1 min 50 s) |

Each AI thinks on its own schedule, offset by 7 ticks per slot.

### 15.2 One decision step

1. Connect buildings whose flag cannot reach the warehouse network. A building that fails to connect more than 4 times is demolished (never the HQ).
2. Demolish a depleted building once it has reported depletion more than 40 times in a row.
3. Remove flags without a building and without roads.
4. Consider an attack (see below), if the grace period is over and the cooldown has passed.
5. Stop if the number of construction sites has reached the limit (one more is allowed when one of them is military).
6. Military expansion: the AI wants `1 + floor(tick / interval)` military buildings, plus 2 when its HQ holds more than 12 robots. If it has fewer and no military site is open, it builds one. Before tick 5000 this is always an Outpost; later a Fortress when the HQ holds more than 14 robots and alloy is available, a Bastion when it holds more than 6 robots (or with 40 % chance), otherwise an Outpost.
7. Economy plan: the AI walks this list in order and builds the first entry it does not have yet. The number is the target count.

harvester 1, quarry 1, refinery 1, outpost 1, harvester 2, seeder 1, solar 1, ore mine 1, smelter 1, crystal mine 1, chip fab 1, robot foundry 1, pump 1, fusion 1, quarry 2, seeder 2, refinery 2, solar 2, drone factory 1, datacenter 1, ore mine 2, harvester 3, fusion 2, smelter 2, crystal mine 2, chip fab 2, robot foundry 2, depot 1

A Drone factory moves to the front when the AI has fewer than 6 free drones, no Drone factory and at least one smelter; a second one moves to the front when it has fewer than 3 free drones after tick 12000. The affordability check looks only at alloy and AI chips; polymer and silicate are assumed to arrive. When a mine, pump or field building cannot be placed, the AI builds an Outpost towards the missing resource instead.

### 15.3 Placement

The AI scores every valid tile in its territory (for non-military buildings only every second tile, in a pattern that shifts every tick).

- Field buildings: the score is minus the distance to the HQ plus 1.5 × the resources in range. Harvesters need at least 4 trees, quarries at least 5 rock loads in range. Seeders count trees as 0.5 and every harvester in range as 6.
- Military buildings: the tile must be within 4.5 tiles of the border. The score rewards closeness to the border, distance from its own military buildings (up to 10 tiles), unowned resources nearby (mountains, trees, rock, water and open land, weighted by what it is looking for) and closeness to enemy HQs within 30 tiles.
- Production buildings: as close to the HQ as possible. Depots: as far from the HQ as possible.
- All types: a small bonus for closeness to existing flags and roads and a small random term.

### 15.4 Attack choice

For every enemy military building it can reach, the AI adds up strength: each robot counts `1 + 0.35 × level`. It attacks only when its available strength is at least `defence × ratio + 0.5`. The best target maximises `attack − defence × ratio`, with a bonus of 3 for a Headquarters. It sends `min(available, ceil(garrison × ratio) + 2)` robots.

## 16. Rooms and online play

- Nickname: up to 18 characters. Without one the client picks "Kolonista" plus a three digit number.
- Quick game: a private room named after you with 1 to 3 AI opponents (the server accepts up to 5) at one difficulty. It starts immediately.
- Online lobby: lists all public rooms with players, speed and state. Rooms in the lobby state can be joined, running games can be watched.
- Creating a room: name up to 32 characters, 2 to 6 players (default 4).
- In the room the host can add AI players with a difficulty, remove players, set the speed (1×, 1.5×, 2×, 3×) and start the game once there are at least 2 slots. Every player can pick a free colour from the six player colours.
- Invite: "Copy invite" copies a `/play?room=<id>` link.
- Spectators see the whole map but cannot give commands.
- Leaving a running game keeps your slot. Your colony stays on the map and can be attacked.
- Reconnecting: the browser keeps a token. If the connection drops or the page is reloaded, you get back into the same game within 5 minutes.
- The server holds at most 60 rooms. A room closes when no connected human player is left in it.
- Chat: a global lobby chat (the server keeps the last 100 messages and sends the last 30 to newcomers) and a room chat that also works in game (Enter). Messages are up to 200 characters.

## 17. Controls

| Input | Action |
|---|---|
| Left click | select a building, flag or road, or perform the active tool |
| Right click | cancel the active tool, otherwise clear the selection |
| Drag with the mouse or one finger | pan the map (after 6 pixels of movement) |
| W A S D or arrow keys | pan the map |
| Mouse wheel | zoom (factor 1.12 per step, range 0.4 to 2.5) |
| Two finger pinch | zoom on touch screens |
| Click or drag on the minimap | move the camera |
| Space | centre on your HQ |
| R | road tool |
| F | flag tool |
| X or Delete | demolish tool |
| Shift + click in build mode | keep placing the same building |
| Esc | close a dialog, leave the tool, clear the selection, or open the menu, in that order |
| Enter | write in the game chat |
| P | pause or resume (solo games only) |
| M | music on or off (also the ♪ button in the top bar) |

Road tool: click a start flag (or your building, which uses its flag, or a free tile or road tile, which creates a new flag first), then click the target: a flag, a road or a free tile. The client previews the shortest valid path in green (red when there is none). After each road the next road starts from its end. Esc ends road building.

The build panel has three tabs: Basic, Industry and Military. Each entry shows the cost; entries you cannot afford from warehouse stock are dimmed. On narrow screens the panel collapses and opens with the crane button.

The top bar shows warehouse totals of polymer, silicate, biomass, energy, water, ore, crystal, alloy, AI chips and data packs (polymer and silicate are highlighted below 3), then free drones and population, robots, land and game time. Event log entries with a location centre the camera when clicked.

## 18. Objectives

The objectives panel tracks nine steps and shows the next few:

1. Build a Biomass harvester
2. Build a Silicate quarry
3. Build a Polymer refinery
4. Expand with an Outpost (any active military building counts)
5. Ore mine and Alloy smelter
6. Crystal mine and AI chip fab
7. Run an AI robot foundry
8. Capture an enemy building
9. Eliminate all rivals

## 19. Command errors

| Code | Message |
|---|---|
| territory | Outside your territory |
| occupied | Tile occupied |
| terrain | Unsuitable terrain |
| needmineral | Needs a mountain with the right deposit |
| flagspace | No room for a flag (flags cannot touch) |
| crowded | Too close to another building |
| needwater | Needs water within 2 tiles |
| bounds | Outside the map |
| path | Invalid route |
| start | Roads must start at your flag |
| end | Invalid road end |
| blocked | Road blocked |
| target | Invalid target |
| nosoldiers | No robots in range |
| dead | You have been eliminated |
| full | Room is full |
| noroom | Room does not exist |
| busy | Server is full, try again shortly |
