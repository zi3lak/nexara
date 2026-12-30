#!/usr/bin/env python3
"""Copy lint: flags AI typography markers in user-visible text (em/en dashes, spaced hyphen used as a dash,
double spaces, stray CJK/Cyrillic). Scans string literals in JS, text in HTML and Markdown prose.
usage: python3 tools/copycheck.py [files...]   exit 1 when something is found"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT = ['public/app.js', 'public/landing.js', 'shared/defs.js', 'public/play.html', 'public/index.html', 'README.md',
           *map(str, ROOT.glob('docs/*.md')), 'public/docs/index.html']
BAD = [(re.compile('[\u2014\u2013]'), 'em/en dash'), (re.compile(r'\S - \S'), 'spaced hyphen as dash'),
       (re.compile(r'(?<=\S)  +(?=\S)'), 'double space'), (re.compile('[\u4e00-\u9fff\u0400-\u04FF]'), 'CJK/Cyrillic')]
STR = re.compile(r"'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|\"((?:[^\"\\\n]|\\.)*)\"")

def texts(path, src):
    ext = path.suffix
    if ext == '.js':
        for i, line in enumerate(src.split('\n'), 1):
            code = line.split('//')[0] if not line.strip().startswith('//') else ''
            for m in STR.finditer(code):
                s = next(g for g in m.groups() if g is not None)
                s = re.sub(r'\$\{[^}]*\}', 'X', s)
                if '<' in s: s = ' '.join(re.split(r'<[^>]+>', s))
                if '${' in s or not re.search(r'[A-WYZa-zĄąĆćĘęŁłŃńÓóŚśŹźŻż]{3,} ', s): continue
                if re.search(r'[A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż]{3,} ', s): yield i, s
    elif ext == '.html':
        body = re.sub(r'<(script|style)[^>]*>.*?</\1>', lambda m: '\n' * m.group(0).count('\n'), src, flags=re.S)
        body = re.sub(r'<pre[^>]*>.*?</pre>', lambda m: '\n' * m.group(0).count('\n'), body, flags=re.S)
        for i, line in enumerate(body.split('\n'), 1):
            for chunk in re.split(r'<[^>]+>', line):
                if chunk.strip(): yield i, chunk.strip()
            for a in re.findall(r'(?:content|alt|title|aria-label)="([^"]*)"', line): yield i, a
    else:
        fence = False
        for i, line in enumerate(src.split('\n'), 1):
            if line.strip().startswith('```'): fence = not fence; continue
            if fence or line.startswith('    ') or line.lstrip().startswith('|-'): continue
            yield i, re.sub(r'`[^`]*`', 'X', line).rstrip()

bad = 0
for f in (sys.argv[1:] or DEFAULT):
    p = ROOT / f if not pathlib.Path(f).is_absolute() else pathlib.Path(f)
    if not p.exists(): continue
    for i, s in texts(p, p.read_text(encoding='utf-8')):
        for rx, why in BAD:
            if rx.search(s.strip() if why == 'double space' else s):
                bad += 1; print(f'{p.relative_to(ROOT)}:{i}: {why}: {s.strip()[:140]}')
print('copycheck:', 'OK' if not bad else f'{bad} issue(s)')
sys.exit(1 if bad else 0)
