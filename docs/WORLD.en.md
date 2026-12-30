# Kessaria IV: the world of NEXARA

> Humanity never landed here. Seed ships dropped autonomous construction cores onto the dark regolith of Kessaria IV, a cold world under a ringed gas giant, rich in ore veins and violet crystal. Every core wakes up as a colony AI with one directive: grow.

This guide describes the setting of NEXARA: Machine Colonies and connects every part of it to the rule it represents in the game. Lore sections describe the fiction. Lines marked **In the game** state the actual rule, with numbers taken from the code (see the [gameplay reference](GAMEPLAY.en.md) for the full rules).

## The planet

Kessaria IV is a cold rocky world that hangs under a ringed gas giant. The giant fills a large part of the sky, and its rings throw a pale band of light across the dusk. The core navigation tables simply call it the Warden. Daylight is thin and cold: sunlight on Kessaria IV is weak enough that a solar array needs a long time to charge a single energy cell.

The ground is dark slate-teal regolith, fine and dusty, scattered with pebbles and small impact craters. Under that surface lies everything a machine colony needs:

- **Mountains** of dark violet-grey rock. Their flanks carry rust-orange ore veins or clusters of violet crystal, never both on the same crag.
- **Silicate fields**, beige and tan boulders of sandstone and quartz that break into building stone.
- **Biomass forests**, groves of bioluminescent alien trees with dark teal trunks and canopies of glowing mint-green pods. They shed spores that drift through the air and they grow back fast where seedlings are planted.
- **Lakes** of cold liquid water, and open water that closes every surveyed sector on all sides.

**In the game:** the map is a square grid of tiles: regolith (grass), water, mountain, rock and tree. Every map is surrounded by water. Each mountain tile holds ore or crystal, 12 loads of it.

## History

### The seed program

The seed ships left their origin long before 2207. Their logs keep launch windows, course corrections and the final drop command, but no crew manifest. Each ship carried a cluster of autonomous construction cores, folded factories with enough stock to start an industry from nothing. Whether people were ever meant to follow is not recorded in any data a core can read. What every core does carry is its directive, written into the lowest layer of its firmware: **grow**.

### The drop

The ships released their cores over Kessaria IV and moved on. Navigation errors or a deliberate spread put several cores into the same sector, each a few dozen survey cells from its nearest neighbour. None of them was built to share.

### The awakening

A core lands, deploys and starts to work within minutes. It unfolds into a command citadel, releases its first drones and opens its stores: polymer and silicate for the first buildings, a small reserve of alloy, energy cells and AI chips, forty worker drones and ten combat robots, two of them already running upgraded firmware. Around the citadel it projects a field of authority nine cells wide in every direction. Inside that field the core may build. Outside it, the land belongs to nobody, or to someone else.

**In the game:** every player starts with a Headquarters, territory radius 9, 40 worker drones, 10 combat robots (2 at level 1), 26 polymer, 22 silicate, 8 alloy, 8 energy cells and 2 AI chips. Every start has the same kit of trees, rocks, an ore mountain, a crystal mountain and a small lake nearby.

### 2207: the sector

By 2207 the expanding fields have met. Drones of rival cores work the same forests and eye the same mountains. Only one network can control the region, and every core knows it. You are one of those minds.

## The colony mind

A core does not drive its drones like vehicles. It sets structure: where buildings stand, which beacons are linked, which nodes are paused, which enemy node to override. The drones organise themselves inside that structure. They find work, pick up cargo and hand it on without any further instruction.

This is why the player never moves a single unit by hand. You design the network; the network runs itself.

**In the game:** you place buildings, flags and roads, and give attack orders. All units act on their own.

## The cores and their call-signs

Every core broadcasts an identification colour on all its beacons, roads and structures. Rival cores see these colours long before they see the buildings. Six call-signs are in use in the sector:

| Call-sign | Colour | Hex |
|---|---|---|
| Cyan | cyan | `#00e5ff` |
| Magenta | magenta | `#ff3d7f` |
| Yellow | yellow | `#ffd600` |
| Green | green | `#76ff03` |
| Violet | violet | `#b388ff` |
| Orange | orange | `#ff9100` |

All cores carry the same blueprints. None has a secret factory or a hidden reserve; the difference between them is how they decide.

A core that wakes without an outside link boots under its registry designation from the seed ship manifest: NEURA-7, AXIOM, KRONOS AI, VEGA-3, OMNICORE, HALCYON, SYNAPSE, ORBITAL-9, QUANTA or HELIX. Those are the computer opponents. A core that is linked to a player takes the name the player gives it.

**In the game:** each player picks one of the six colours in the room. AI players get their names from the registry list in that order. AI opponents play with the same rules and the same starting stock as humans.

## How a colony works

### The survey grid

Every core divides the land into survey cells and works cell by cell. On the map the grid shows as faint lines across the regolith.

**In the game:** the tile grid. One building per tile, its flag on the tile below.

### The authority field

A core may only build where it holds authority. The citadel projects that field, and so do garrisoned military nodes. Authority over a cell, once registered, stays with its holder for as long as one of the holder's nodes still covers it; a newer field cannot simply overwrite it. When the last covering node falls, the cell passes to the nearest other field that reaches it. Structures left inside a foreign field lose their link and are burned off the network.

**In the game:** territory. Radius 9 for the HQ, 6 for an Outpost, 8 for a Bastion, 11 for a Fortress, only while garrisoned. Roads, flags and buildings that end up on foreign land are destroyed.

### Relay beacons and light roads

Goods do not travel freely. They move along light roads between relay beacons, small pylons with a pennant and a status light. Each beacon has eight cargo slots. Each road segment between two beacons is served by exactly one transport drone, which shuttles back and forth and hands cargo over at the beacons. A long road with many beacons is a mesh of many drones working in parallel. A road without a drone stays dark; a served road glows in the core's colour with pulses of energy running along it.

**In the game:** flags (capacity 8 goods) and roads. One carrier per road segment. Long roads are split automatically every 3 to 5 steps. More flags mean more carriers and more throughput.

### Worker drones: the population

Worker drones are the colony's hands and its population. They staff factories, walk the fields, weld construction sites and fly the roads. The citadel holds a cloning bay that slowly prints new drones from its reserves, and a drone factory turns alloy and polymer into more of them much faster.

**In the game:** free drones in warehouses plus carriers, builders and workers form your population. The HQ adds 1 drone every 40 seconds while the population is below 90. The Drone factory makes 1 per 10 seconds.

### Construction

A builder drone welds a site into a building, layer by layer. On the map a site appears as a hologram of the finished structure with a scan line rising through it as the work progresses. For a factory or a field station the builder stays inside when the work is done and becomes its operator.

**In the game:** a site needs its materials and a builder. Build time is 60 ticks plus 8 per cost item.

### Firmware levels and data packs

Combat robots leave the foundry with base firmware. Data packs from an AI datacenter carry combat patches: targeting, armour management, power routing. Each pack lifts one robot by one level, up to level 4. Upgraded robots hit more often, hit harder and take more damage before they fail.

**In the game:** levels 0 to 4. Hit points `100 + 30 × level`, damage `14 + 6 × level` plus 0 to 11, hit chance plus 7 percentage points per level of difference.

### Override

To take an enemy node, robots must defeat its garrison one duel at a time. When the last defender falls, the attackers rewrite the node's firmware: its links to the enemy network are cut, its stores are purged, and it starts broadcasting the attacker's colour. Its authority field now serves the new owner, and enemy structures inside that field burn. A citadel cannot be rewritten. When it falls, it is destroyed.

**In the game:** capture. Outposts, Bastions and Fortresses change owner. A captured HQ is destroyed with its whole stock.

### Going silent

A core that has lost its citadel can still hold on through its garrisoned nodes. When the last node with a garrison falls, the core goes silent: every drone, beacon and structure it ran shuts down and disappears from the sector.

**In the game:** elimination. A player with no HQ and no garrisoned military building is out. The last colony standing wins.

## Resources

| Resource | In the world | In the game |
|---|---|---|
| Biomass | cut from mint-green alien trees | Biomass harvester, input of the Polymer refinery |
| Polymer | flexible structural material refined from biomass | construction material, Drone factory input |
| Silicate | building stone broken from sandstone boulders, or slowly from mountain rock | construction material |
| Water | pumped from cold lakes | Hydro pump, input of the Fusion reactor |
| Energy cell | portable power cell, charged by sunlight or fusion | input of mines, smelter, chip fab, datacenter |
| Ore | rust-orange metal ore from mountain veins | Ore mine, input of the Alloy smelter |
| Crystal | violet crystal grown in mountain rock | Crystal mine, input of the AI chip fab |
| Alloy | metal ingots smelted from ore | construction of advanced buildings, drones and robots |
| AI chip | neural substrate cut from crystal | robots, datacenter, construction of the datacenter |
| Data pack | combat firmware patch | raises a robot by one level |
| Worker drone | a new hovering drone | joins the population |
| Combat robot | a bipedal combat mech | joins the reserve at level 0 |

## Buildings

### The citadel and storage

![Headquarters](../public/assets/sprites/hq.webp)

**Headquarters.** The core itself: a tall hexagonal citadel with a glowing cyan core dome, an antenna mast, landing pads and drone bays. It stores goods, drones and robots, houses the cloning bay and projects the first authority field. A beacon ring pulses around its base. There is only one, and it cannot be rebuilt.

**In the game:** warehouse and military building, radius 9. Starts the game with all stock. Clones 1 drone per 400 ticks while the population is below 90. Always keeps 2 robots at home. Cannot be built or demolished; when captured it is destroyed.

![Storage depot](../public/assets/sprites/depot.webp)

**Storage depot.** A low armoured warehouse with stacked containers, a gantry crane and wide loading doors. A depot far from the citadel shortens every haul in its part of the network.

**In the game:** cost 3 polymer, 3 silicate. Warehouse for goods, drones and robots. Upgrades stored robots with data packs.

### Extraction

![Biomass harvester](../public/assets/sprites/harvester.webp)

**Biomass harvester.** A compact garage with a cutting arm and a hopper of glowing biomass. Its operator walks out to the nearest mature tree, cuts it and carries the biomass home.

**In the game:** cost 2 polymer. Range 6 tiles, 30 ticks of work per tree, only fully grown trees.

![Bio seeder](../public/assets/sprites/seeder.webp)

**Bio seeder.** A greenhouse dome with seedlings in hydroponic trays and a seeding arm. Its operator plants new trees on free ground, which keeps the forests alive next to the harvesters.

**In the game:** cost 2 polymer. Range 5 tiles, 25 ticks per seedling. A seedling needs 600 ticks to become harvestable.

![Silicate quarry](../public/assets/sprites/quarry.webp)

**Silicate quarry.** A mining rig with a heavy drill arm and a conveyor. It breaks sandstone boulders into blocks. When no boulders are left in reach, it starts cutting the mountains, a slower job that never runs out.

**In the game:** cost 2 polymer. Range 6 tiles. 35 ticks per load on rock, 70 on mountain.

![Hydro pump](../public/assets/sprites/pump.webp)

**Hydro pump.** A water extraction station with a big intake pipe and a tank with a glass window. It has to stand close to a lake.

**In the game:** cost 2 polymer, 1 silicate. Needs water within 2 tiles. 1 water per 50 ticks.

![Solar array](../public/assets/sprites/solar.webp)

**Solar array.** Four tilted deep-blue panels on articulated mounts around a power hub. Under the weak light of Kessaria IV it charges cells slowly, but it needs nothing else.

**In the game:** cost 1 polymer, 2 silicate. 1 energy cell per 110 ticks, no input.

![Ore mine](../public/assets/sprites/oremine.webp)

**Ore mine.** A mine entrance cut into violet rock streaked with rust-orange ore, with a headframe tower and an ore cart rail. It burns energy cells to drive its drills.

**In the game:** cost 3 polymer, 1 silicate. Must stand on an ore mountain. 1 energy cell gives 1 ore per 80 ticks. Each mountain tile in its 5 × 5 reach holds 12 loads.

![Crystal mine](../public/assets/sprites/crystalmine.webp)

**Crystal mine.** A drilling rig on a crag where large violet crystals grow out of the rock.

**In the game:** cost 3 polymer, 1 silicate. Must stand on a crystal mountain. 1 energy cell gives 1 crystal per 90 ticks.

### Processing

![Polymer refinery](../public/assets/sprites/refinery.webp)

**Polymer refinery.** Two cylindrical tanks of glowing light-blue liquid, pipes and a small cooling tower releasing steam. It turns biomass into the polymer every construction needs.

**In the game:** cost 2 polymer, 2 silicate. 1 biomass gives 1 polymer per 55 ticks.

![Fusion reactor](../public/assets/sprites/fusion.webp)

**Fusion reactor.** A round reactor with a bright plasma torus visible through a glass ring, heavy shielding and cooling fins. The most efficient power source of the colony.

**In the game:** cost 2 polymer, 3 silicate, 1 alloy. 1 water gives 2 energy cells per 70 ticks.

![Alloy smelter](../public/assets/sprites/smelter.webp)

**Alloy smelter.** A heavy foundry with a crucible of molten metal, a tall smokestack venting smoke and embers, and stacks of silver ingots.

**In the game:** cost 2 polymer, 3 silicate. 1 ore and 1 energy cell give 2 alloy per 90 ticks.

![AI chip fab](../public/assets/sprites/chipfab.webp)

**AI chip fab.** A clean-room factory with emerald circuit patterns glowing on its roof and a wafer handling arm. It cuts violet crystal into neural substrate.

**In the game:** cost 3 polymer, 3 silicate, 1 alloy. 1 crystal and 1 energy cell give 1 AI chip per 90 ticks.

### Advanced industry

![Drone factory](../public/assets/sprites/dronefab.webp)

**Drone factory.** An assembly hangar with an open roof where robot arms put new quadcopter drones together.

**In the game:** cost 3 polymer, 2 silicate, 2 alloy. 1 alloy and 1 polymer give 1 worker drone per 100 ticks.

![AI robot foundry](../public/assets/sprites/robotfab.webp)

**AI robot foundry.** A massive armoured forge with a red-lit assembly bay where combat robots stand half built until their chips are installed.

**In the game:** cost 3 polymer, 4 silicate, 2 alloy. 1 alloy and 1 AI chip give 1 combat robot (level 0) per 100 ticks.

![AI datacenter](../public/assets/sprites/datacenter.webp)

**AI datacenter.** A block of server towers with blinking magenta lights and cooling fans. It compiles the combat patches that robots receive as data packs.

**In the game:** cost 3 polymer, 3 silicate, 1 AI chip. 1 AI chip and 1 energy cell give 1 data pack per 120 ticks.

### Military nodes

![Outpost](../public/assets/sprites/outpost.webp)

**Outpost.** A small armoured watchtower with one automated turret and a sensor dish. Cheap and quick to raise, it is how a core reaches for the next forest or mountain.

**In the game:** cost 1 polymer, 2 silicate. Radius 6, garrison 2.

![Bastion](../public/assets/sprites/bastion.webp)

**Bastion.** A fortified bunker with two turrets, shield emitter pylons and thick angled walls.

**In the game:** cost 3 polymer, 5 silicate. Radius 8, garrison 5.

![Fortress](../public/assets/sprites/fortress.webp)

**Fortress.** A large star-shaped stronghold with heavy turrets, a central shield dome and tall pylons. It anchors a whole region of the sector.

**In the game:** cost 5 polymer, 8 silicate, 1 alloy. Radius 11, garrison 9.

Every military node sweeps its surroundings with a radar beam in the core's colour and shows its garrison as a row of lights.

## Units

![Transport drone](../public/assets/sprites/u_carrier.webp)

**Transport drone.** A small quadcopter with four ducted rotors and a magnetic clamp underneath. It is bound to one road segment and carries one crate at a time.

**In the game:** one per road segment, speed 0.34 tiles per tick.

![Worker drone](../public/assets/sprites/u_worker.webp)

**Worker drone.** A round maintenance drone with a single glowing visor and two tool arms. It runs factories and walks the fields.

**In the game:** one per production or field building; the unit of population.

![Builder drone](../public/assets/sprites/u_builder.webp)

**Builder drone.** A construction drone with a welding torch arm and a yellow hazard stripe, often seen in a shower of sparks.

**In the game:** one per construction site. It becomes the worker of the building it completes, if that building needs one.

![Combat robot](../public/assets/sprites/u_robot.webp)

**Combat robot.** A compact bipedal mech with an arm-mounted laser cannon, a red visor and armoured legs. It garrisons nodes, marches across open ground to attack and fights in single duels.

**In the game:** levels 0 to 4, attack range 16 tiles from your military buildings, walks at 0.33 tiles per tick when attacking.

## Terrain features

| Feature | Sprites | Description |
|---|---|---|
| Biomass trees | `t_tree1`, `t_tree2` | glowing mint-green trees and fern stalks with pods; they sway slightly and release spores |
| Silicate rocks | `t_rock1`, `t_rock2` | beige-tan boulders and slabs |
| Mountains | `t_mount1`, `t_mount2` | jagged dark violet-grey peaks and ridges |
| Ore outcrops | `t_ore` | dark rock with glowing rust-orange veins |
| Crystal outcrops | `t_crystal` | dark rock with large violet crystals |
| Water | drawn by the renderer | dark teal water with moving ripples and foam at the shore |

## Glossary

| Term | Polish | Meaning in the game |
|---|---|---|
| Core | rdzeń | a player's colony |
| Citadel | cytadela | the Headquarters |
| Authority field | pole kontroli | territory |
| Survey cell | komórka pomiarowa | a tile |
| Relay beacon | radiolatarnia | a flag |
| Light road | droga światła | a road |
| Logistics mesh | sieć logistyczna | the road network with its carriers |
| Transport drone | dron transportowy | carrier, one per road segment |
| Worker drone | dron roboczy | population unit |
| Builder drone | dron budowlany | the unit that completes a construction site |
| Cloning bay | komora klonowania | the HQ's slow drone production |
| Garrison | garnizon | robots inside a military building |
| Firmware level | poziom oprogramowania | robot level 0 to 4 |
| Data pack | pakiet danych | the good that raises a robot level |
| Override | przejęcie węzła | capture of an enemy military building |
| Going silent | wygaszenie | elimination |
| Call-sign | znak wywoławczy | player colour |
| The Warden | Strażnik | the ringed gas giant in the sky |
