#!/usr/bin/env python3
"""audio/raw/* -> public/assets/audio/{music,sfx}/ + manifest.json
music: trim leading silence, EBU R128 loudness normalisation per mood, fades, MP3 160 kbps
sfx: trim leading silence, peak normalise to -1 dBFS, short fade out, MP3 128 kbps
ambience: seamless loop (tail crossfaded into the head), mono 24 kHz WAV so it loops without MP3 encoder gaps"""
import json, os, re, subprocess, wave, array

R = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(R, 'raw')
OUT = os.path.join(R, '..', 'public', 'assets', 'audio')
MUS, SFX = os.path.join(OUT, 'music'), os.path.join(OUT, 'sfx')
os.makedirs(MUS, exist_ok=True); os.makedirs(SFX, exist_ok=True)

TITLES = {
    'menu_kessaria': ('menu', 'Kessaria IV', -18), 'calm_drift': ('calm', 'Regolith Drift', -19), 'calm_regolith': ('calm', 'Dusk Over the Plains', -19),
    'calm_mesh': ('calm', 'Logistics Mesh', -19), 'calm_crystal': ('calm', 'Violet Crystal', -19), 'calm_fusion': ('calm', 'Fusion Core', -18.5),
    'calm_seedship': ('calm', 'Seed Ship Memory', -19), 'war_override': ('war', 'Override Protocol', -17), 'war_shield': ('war', 'Shield Breaker', -17),
    'sting_victory': ('stings', 'Victory', -16), 'sting_defeat': ('stings', 'Defeat', -17),
}
SFXMAP = {'sfx_explosion1': 'explosion', 'sfx_explosion2': 'explosion', 'sfx_explosion3': 'explosion', 'sfx_capture': 'capture',
          'sfx_built': 'built', 'sfx_alarm': 'alarm'}

def ff(*a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)
def dur(p): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout)
def peak(p):
    e = subprocess.run(['ffmpeg', '-i', p, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.search(r'max_volume: (-?[\d.]+) dB', e).group(1))

man = {'music': {'menu': [], 'calm': [], 'war': [], 'stings': {}}, 'sfx': {}}
TRIM = 'silenceremove=start_periods=1:start_duration=0:start_threshold=-55dB'
for f in sorted(os.listdir(RAW)):
    name, ext = os.path.splitext(f); src = os.path.join(RAW, f)
    if name in TITLES:
        mood, title, lufs = TITLES[name]
        d = dur(src); fo = 2.5 if mood == 'stings' else 5
        dst = os.path.join(MUS, name + '.mp3')
        ff('-i', src, '-af', f'{TRIM},loudnorm=I={lufs}:TP=-1.5:LRA=11,afade=t=in:d=0.6,afade=t=out:st={max(0, d - fo - 0.3)}:d={fo}',
           '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '160k', dst)
        item = {'file': name + '.mp3', 'title': title, 'sec': round(dur(dst))}
        if mood == 'stings': man['music']['stings'][name.split('_')[1]] = item
        else: man['music'][mood].append(item)
        print('music', name, item['sec'], 's')
    elif name in SFXMAP:
        tmp = os.path.join(SFX, name + '.tmp.wav')
        ff('-i', src, '-af', TRIM + ',areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse', tmp)
        g = -1.0 - peak(tmp); d = dur(tmp)
        dst = os.path.join(SFX, name + '.mp3')
        ff('-i', tmp, '-af', f'volume={g:.2f}dB,afade=t=out:st={max(0, d - 0.35):.2f}:d=0.35', '-c:a', 'libmp3lame', '-b:a', '128k', dst)
        os.remove(tmp)
        man['sfx'].setdefault(SFXMAP[name], []).append(name + '.mp3'); print('sfx', name, round(d, 2), 's')
    elif name == 'sfx_ambience':
        tmp = os.path.join(SFX, 'amb.tmp.wav')
        ff('-i', src, '-af', TRIM + ',highpass=f=40', '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', tmp)
        w = wave.open(tmp); sr = w.getframerate(); a = array.array('h', w.readframes(w.getnframes())); w.close(); os.remove(tmp)
        X = int(sr * 3)  # crossfade length
        body, tail = a[:len(a) - X], a[len(a) - X:]
        for i in range(X):  # equal-power-ish crossfade of the tail into the head
            k = i / X; body[i] = int(body[i] * k ** 0.5 + tail[i] * (1 - k) ** 0.5)
        pk = max(1, max(abs(v) for v in body)); sc = 0.7 * 32767 / pk
        body = array.array('h', (max(-32767, min(32767, int(v * sc))) for v in body))
        o = wave.open(os.path.join(SFX, 'ambience.wav'), 'wb'); o.setnchannels(1); o.setsampwidth(2); o.setframerate(sr); o.writeframes(body.tobytes()); o.close()
        man['sfx']['ambience'] = ['ambience.wav']; print('ambience loop', round(len(body) / sr, 1), 's')
# the menu theme always opens; two quiet colony tracks keep longer lobby waits from looping one piece
man['music']['menu'] += [t for t in man['music']['calm'] if t['file'] in ('calm_regolith.mp3', 'calm_crystal.mp3')]
json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print(json.dumps({k: len(v) for k, v in man['music'].items()}), list(man['sfx']))
