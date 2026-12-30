#!/usr/bin/env bash
# Look stills for the NEXARA promo: Nano Banana 3 over the gray-box guide stills (same composition).
set -u
cd "$(dirname "$0")"
mkdir -p looks
STYLE="High-end Unreal Engine 5 video game cinematic still of NEXARA, a futuristic robot colony on the cold alien planet Kessaria IV at dusk in 2207. Dark slate-teal regolith ground instead of the checker floor, glowing roads of light, bioluminescent mint-green alien trees, jagged violet mountains, a huge ringed gas giant low in a teal and violet sky, volumetric haze. Machines in brushed gunmetal, white ceramic armour panels, dark glass and cyan emissive strips. Keep the exact composition, camera angle, lens and object positions of the reference image; the gray shapes are placeholders for the real objects. No text, no letters, no numbers, no logos, no watermark, no UI."
gen() { # name still prompt
  [ -f "looks/$1.png" ] && { echo "skip $1"; return; }
  higgsfield generate create nano_banana_3 --image "stills/$2.png" --aspect_ratio 16:9 --resolution 2k \
    --prompt "$3 $STYLE" --wait --wait-timeout 15m --json > "looks/$1.json" 2>&1
  url=$(grep -o 'https://[^"]*/hf_[^"]*' "looks/$1.json" | grep -v _min | head -1)
  [ -n "$url" ] && curl -sfo "looks/$1.png" "$url" && echo "ok $1 $url" || echo "FAIL $1"
}
gen colony hq "The tall cylinder with the ball on top is the hexagonal colony headquarters citadel with a glowing cyan core dome and an antenna mast; the small balls near the top are two hovering quadcopter transport drones still docked on the citadel roof, not yet flying away; the boxes and cylinders around are landing pads, alien trees and factories."
gen factories chain "Road level next to the alloy smelter: the box with the tall thin cylinder is a heavy foundry with glowing orange molten metal inside and a tall smokestack; the round cylinder with a ball on the left is a fusion reactor with a bright yellow plasma ring; the flat low box is an AI chip fab with emerald circuit light; a glowing road of light in the foreground."
gen army march "Low angle behind four bipedal combat robots with red visors and cyan shoulder lights standing on a glowing road; the rotated box far ahead is an enemy armoured bastion with a turret, two shield pylons and magenta lights, its energy shield dome intact; factories on the left."
