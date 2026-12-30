#!/usr/bin/env python3
"""Generate NEXARA game sprites + landing key art via Higgsfield (sequential, skips done files).
usage: gen.py [names...]   (no args = everything in order)
"""
import json, os, re, subprocess, sys, urllib.request, time

ROOT = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(ROOT, 'raw'); JOBS = os.path.join(ROOT, 'jobs')
os.makedirs(RAW, exist_ok=True); os.makedirs(JOBS, exist_ok=True)

STYLE = ("Premium AAA real-time-strategy game asset, a single isolated object, three-quarter top-down view "
         "from about 50 degrees above, camera looking north, soft key light from the upper left, crisp ambient occlusion, "
         "highly detailed hard-surface sci-fi design of a robotic colony on an alien planet in the year 2207. "
         "Materials: brushed gunmetal, white ceramic armour panels, dark tinted glass, small emissive light strips. "
         "Clean readable silhouette that still reads at small size. Object centred, fills about 85 percent of the frame, "
         "fully transparent background, no floor, no cast shadow outside the object, no text, no letters, no numbers, "
         "no logos, no watermark, no UI, no frame.")
PAD = " The building stands on its own compact square foundation pad of dark hexagonal metal tiles."

B = {
 'hq': "Colony headquarters: a tall hexagonal command citadel with a central glowing cyan core dome, antenna mast, landing pad ring and small drone bays, the most important and largest building.",
 'depot': "Storage depot: a low armoured warehouse with stacked cargo containers, a robotic gantry crane and wide loading doors.",
 'harvester': "Biomass harvester station: a compact garage with a mechanical cutting arm and a hopper full of glowing green alien plant biomass.",
 'seeder': "Bio seeder: a small greenhouse dome with glowing green alien seedlings in hydroponic trays and a seeding drone arm.",
 'quarry': "Silicate quarry: a mining rig with a heavy drill arm biting into beige sandstone rocks, conveyor belt and stone blocks.",
 'refinery': "Polymer refinery: industrial plant with two cylindrical tanks of glowing light-blue liquid, pipes and a small cooling tower.",
 'solar': "Solar array: a cluster of four tilted deep-blue photovoltaic panels on articulated mounts around a small power hub.",
 'pump': "Hydro pump: a water extraction station with a big intake pipe, blue water tank with glass window and pistons.",
 'fusion': "Fusion reactor: a round reactor with a bright yellow-white plasma torus core visible through a glass ring, heavy shielding and cooling fins.",
 'oremine': "Ore mine: a mine entrance cut into a dark purple rock outcrop with rust-orange ore veins, a headframe tower and an ore cart rail.",
 'crystalmine': "Crystal mine: a mining rig drilling into a dark rock outcrop with large glowing violet crystals growing out of it.",
 'smelter': "Alloy smelter: a heavy foundry with a glowing orange molten-metal crucible, a tall smokestack and stacked silver alloy ingots.",
 'chipfab': "AI chip fabrication plant: a clean-room factory with glowing emerald-green circuit patterns on the roof and a wafer robot arm.",
 'dronefab': "Drone factory: an assembly hangar with an open roof showing a small quadcopter drone being assembled by robot arms.",
 'robotfab': "AI robot foundry: a massive armoured forge with a red-lit assembly bay where a bipedal combat robot stands half-built.",
 'datacenter': "AI datacenter: a block of server towers with magenta-pink blinking lights, cooling fans on the roof and fibre cables.",
 'outpost': "Military outpost: a small armoured watchtower with one automated laser turret and a sensor dish.",
 'bastion': "Military bastion: a medium fortified bunker with two laser turrets, shield emitter pylons and thick angled armour walls.",
 'fortress': "Military fortress: a large star-shaped fortress with heavy railgun turrets, a central energy shield dome and tall pylons.",
}
U = {
 'u_carrier': "Transport drone: a small hovering quadcopter cargo drone with a magnetic cargo clamp underneath and four ducted rotors.",
 'u_worker': "Worker drone: a small friendly hovering maintenance drone, round body with a single glowing visor eye and two tool arms.",
 'u_builder': "Builder drone: a small hovering construction drone with a welding torch arm and a yellow hazard stripe.",
 'u_robot': "Combat robot: a compact bipedal combat mech with an arm-mounted laser cannon, red visor, armoured legs, standing pose.",
}
P = {
 't_tree1': "Alien biomass tree: a bioluminescent alien tree with a dark teal trunk and a round canopy of glowing mint-green bulbous leaves.",
 't_tree2': "Alien biomass plant: a cluster of tall alien fern stalks with glowing green pods, different shape from a normal tree.",
 't_rock1': "A cluster of three beige-tan silicate sandstone boulders, angular faceted rocks.",
 't_rock2': "A pile of pale beige silicate rock slabs and crystals of quartz, minable stone deposit.",
 't_mount1': "A jagged dark violet-grey alien mountain peak, rocky crags, seen from above.",
 't_mount2': "A wide dark violet-grey alien rocky ridge with two sharp peaks, seen from above.",
 't_ore': "A dark rock outcrop with glowing rust-orange metal ore veins and nuggets.",
 't_crystal': "A dark rock outcrop with several large glowing violet amethyst crystals sticking out.",
}
ART = {
 'k_hero': "Epic cinematic key art: an autonomous robotic colony at dusk on an alien planet in 2207, a glowing hexagonal command citadel in the centre, roads of light connecting factories, swarms of small transport drones, a ringed gas giant in a teal and violet sky, bioluminescent alien forest, combat mechs guarding the perimeter. Wide panoramic composition with empty calm sky in the upper left third for a headline.",
 'k_economy': "Cinematic close view of a futuristic production chain: a fusion reactor glowing yellow, pipes feeding an alloy smelter with molten orange metal, conveyor belts and transport drones carrying glowing cargo cubes between factories, alien planet colony, night, volumetric light.",
 'k_war': "Cinematic battle scene on an alien planet: bipedal combat robots with red visors and laser cannons assaulting a fortified energy-shielded bastion, laser beams, sparks and smoke, two rival colonies with cyan and magenta lights, dramatic low angle.",
 'k_ai': "Cinematic interior of an AI datacenter in a robotic colony, endless rows of server towers with magenta and cyan light, a holographic tactical map of the planet floating in the centre, drones flying through.",
 'k_online': "Cinematic orbital view of an alien planet at night with glowing colony networks of four rival factions in cyan, magenta, yellow and green, light trails of drones connecting cities, the planet surface with territories, stars and a ringed moon.",
 'k_drones': "Cinematic macro shot of a swarm of small transport quadcopter drones carrying glowing cargo cubes over a road of light at dawn, alien colony with factories in the background, shallow depth of field.",
}
ART_STYLE = (" Photorealistic high-end video game cinematic, Unreal Engine 5 quality, rich teal, violet and amber palette, "
             "volumetric haze, sharp detail. No text, no letters, no numbers, no logos, no watermark, no UI.")

def jobs():
    for k, v in B.items(): yield k, v + PAD + " " + STYLE, 'sprite'
    for k, v in U.items(): yield k, v + " " + STYLE, 'sprite'
    for k, v in P.items(): yield k, v + " " + STYLE, 'sprite'
    for k, v in ART.items(): yield k, v + ART_STYLE, 'art'

def run(name, prompt, kind, ref=None):
    out = os.path.join(RAW, name + '.png')
    if os.path.exists(out): print('skip', name); return out
    cmd = ['higgsfield', 'generate', 'create', 'gpt_image_2_6', '--prompt', prompt, '--quality', 'high', '--wait', '--wait-timeout', '15m', '--json']
    if kind == 'sprite': cmd += ['--background', 'transparent', '--resolution', '1k', '--aspect_ratio', '1:1']
    else: cmd += ['--resolution', '2k', '--aspect_ratio', '16:9']
    if ref and kind == 'sprite': cmd += ['--image', ref]
    for attempt in range(3):
        p = subprocess.run(cmd, capture_output=True, text=True)
        txt = p.stdout
        open(os.path.join(JOBS, name + '.json'), 'w').write(txt + '\n' + p.stderr[-2000:])
        urls = [u for u in re.findall(r'https://[^\s"\']+', txt) if '/hf_' in u and '_min' not in u]
        if urls:
            urllib.request.urlretrieve(urls[0], out); print('ok', name, urls[0]); return out
        print('fail', name, p.returncode, (p.stderr or txt)[-400:]); time.sleep(120 if '429' in (p.stderr + txt) else 10)
    return None

if __name__ == '__main__':
    want = set(sys.argv[1:])
    ref = os.environ.get('REF')
    for name, prompt, kind in jobs():
        if want and name not in want: continue
        if ref and kind == 'sprite': prompt = ("Match the exact art style, rendering, materials, lighting and camera angle of the reference image, "
                          "but draw a different object: ") + prompt
        run(name, prompt, kind, ref)
