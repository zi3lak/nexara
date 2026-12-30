#!/usr/bin/env python3
"""NEXARA soundtrack and sound effects via Higgsfield: Sonilo Music for tracks, Seed Audio for effects.
Sequential, skips files already in audio/raw/, keeps job JSON in audio/jobs/. usage: python3 audio/gen.py"""
import json, os, re, subprocess, sys, time, urllib.request

R = os.path.dirname(os.path.abspath(__file__))
RAW, JOBS = os.path.join(R, 'raw'), os.path.join(R, 'jobs')
os.makedirs(RAW, exist_ok=True); os.makedirs(JOBS, exist_ok=True)

WORLD = ('Original instrumental score for NEXARA, a sci-fi real-time strategy game: an autonomous robot colony on the cold '
         'alien planet Kessaria IV under a ringed gas giant, year 2207. Hypnotic, immersive, made for long play sessions, '
         'evolves every 16 bars so it never loops identically. Wide stereo, clean modern mix, no vocals, no lyrics, no spoken words.')

MUSIC = [
    # (name, seconds, prompt)
    ('menu_kessaria', 150, 'Main menu theme. 84 BPM, D minor. Opens with a vast low drone and a slow glassy arpeggio, then a majestic '
     'warm pad chord progression rises like the gas giant over the horizon, soft distant metallic pulses, gentle cinematic swell at '
     'the midpoint and a calm return to the drone. Awe, mystery, invitation.'),
    ('calm_drift', 180, 'Colony building music. 96 BPM, D minor. Pulsing analog arpeggio in sixteenth notes that slowly opens its '
     'filter, deep warm sub bass, soft glassy pads, distant mechanical percussion like machines working far away. Layers enter and '
     'leave gradually. Focused, calm, hypnotic flow state.'),
    ('calm_regolith', 180, 'Colony building music. 78 BPM, F minor. Slow ambient piece: granular evolving pads, metallic kalimba-like '
     'plucks in a repeating 5-note pattern that shifts over time, soft breathing noise textures, very low heartbeat pulse. Meditative, '
     'spacious, slightly melancholic, dusk light over dark rocky plains.'),
    ('calm_mesh', 180, 'Colony logistics music. 110 BPM, A minor. Minimal hypnotic electronica: soft muted kick, polyrhythmic synth '
     'sequences three against four that interlock like transport drones on roads, rubbery round bass, shimmering hi hats entering '
     'after a minute, warm chords every eight bars. Productive, forward moving, never aggressive.'),
    ('calm_crystal', 180, 'Colony building music. 90 BPM, E minor. Crystalline bell tones and a glistening arpeggiated harp-like synth '
     'over a slowly shifting four-chord pad, gentle brushed breakbeat that comes and goes, glowing sub bass, violet crystal caves '
     'atmosphere. Wonder and quiet optimism.'),
    ('calm_fusion', 180, 'Industrial colony music. 100 BPM, C minor. Deep hypnotic bass groove with rhythmic filtered synth stabs, '
     'mechanical percussion made of metal clanks and hydraulic hisses, fusion reactor hum, a soaring lead pad appears in the middle '
     'section and dissolves. Determined, powerful but restrained.'),
    ('calm_seedship', 180, 'Colony building music. 72 BPM, G minor. Cinematic and reflective: a cello-like analog synth melody over '
     'slow pulsing chords, soft tape-warm textures, sparse piano-like notes, distant wind. Memory of the seed ships that crossed the '
     'void. Emotional, slow, hypnotic.'),
    ('war_override', 150, 'Battle music. 128 BPM, D minor. Tense and driving: pounding taiko-like drums, distorted saw bass arpeggio, '
     'aggressive pulsing synth ostinato, dark brass-like synth hits, alarm-like risers every sixteen bars, short breakdown at the '
     'midpoint and a stronger return. Combat robots storming an enemy bastion.'),
    ('war_shield', 150, 'Battle music. 120 BPM, F minor. Epic dark electronic: heavy cinematic percussion, gritty sequenced bass, '
     'urgent sixteenth-note arpeggios, choir-like synth pads without words, laser-like zaps, rising tension and impacts. Shields '
     'breaking, territory being taken. Intense but not chaotic.'),
]
STINGS = [
    ('sting_victory', 14, 'Short victory fanfare sting for a sci-fi strategy game. Bright triumphant synth brass chord progression in D major '
     'rising to a radiant final chord with shimmering arpeggios and a big cinematic hit, then a long reverb tail. No vocals.'),
    ('sting_defeat', 14, 'Short defeat sting for a sci-fi strategy game. Slow descending dark synth chords in D minor, a power-down sweep '
     'like machines shutting off, low rumble and a fading lonely bell. Somber, no vocals.'),
]
SFX = [
    ('sfx_explosion1', 'heavy sci-fi building explosion, deep boom, metallic debris raining down, short crackling fire tail, 2 seconds, no music'),
    ('sfx_explosion2', 'futuristic structure collapsing in an explosion, punchy low impact, shattering armour plates, electric sparks, 2 seconds, no music'),
    ('sfx_explosion3', 'large energy core detonation, sub bass thump, plasma burst, distant echo, 2.5 seconds, no music'),
    ('sfx_capture', 'futuristic energy capture sound, rising digital shimmer and a powerful synth whoosh resolving into a bright chord, 2 seconds'),
    ('sfx_built', 'satisfying sci-fi construction complete sound, hydraulic clamps locking, servo whir, a soft confirming electronic chime, 1.5 seconds'),
    ('sfx_alarm', 'sci-fi base under attack alarm, two-tone synthetic klaxon repeating twice with a radio static burst, 1.5 seconds'),
    ('sfx_ambience', 'cold alien planet ambience, soft wind over rocky plains, very distant low machinery hum, faint electrical crackles, calm, steady, 30 seconds'),
]

def run(args):
    for attempt in range(3):
        p = subprocess.run(['higgsfield', 'generate', 'create', *args, '--wait', '--wait-timeout', '25m', '--json'], capture_output=True, text=True)
        if p.returncode == 0: return p.stdout
        print('  retry', attempt + 1, p.stderr.strip()[-200:]); time.sleep(120 if '429' in p.stderr else 10)
    return None

def fetch(name, out):
    urls = [u for u in re.findall(r'https://[^"\s]+/hf_[^"\s]+', out) if not u.endswith(('.webp', '.jpg', '.png'))]
    if not urls: print('NOURL', name); return False
    ext = urls[0].rsplit('.', 1)[-1]
    urllib.request.urlretrieve(urls[0], os.path.join(RAW, f'{name}.{ext}')); print('ok', name, urls[0]); return True

def exists(name): return any(f.startswith(name + '.') for f in os.listdir(RAW))

for name, sec, prompt in MUSIC + STINGS:
    if exists(name): print('skip', name); continue
    out = run(['sonilo_music', '--duration', str(sec), '--prompt', (prompt + ' ' + WORLD)])
    if out: open(os.path.join(JOBS, name + '.json'), 'w').write(out); fetch(name, out)
for name, prompt in SFX:
    if exists(name): print('skip', name); continue
    out = run(['seed_audio', '--prompt', prompt, '--format', 'wav', '--sample_rate', '44100'])
    if out: open(os.path.join(JOBS, name + '.json'), 'w').write(out); fetch(name, out)
print('ALL DONE')
