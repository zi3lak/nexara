#!/usr/bin/env python3
"""Build public/docs/index.html from the six Markdown documents in docs/.

Usage: python3 docs/build.py
Python 3 standard library only. The converter supports the Markdown subset used
by the NEXARA documents: headings, paragraphs, unordered and ordered lists,
tables, fenced code blocks, block quotes, images, bold, italic, links and
inline code.
"""
import html
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'docs', 'index.html')

SECTIONS = [('world', 'WORLD'), ('gameplay', 'GAMEPLAY'), ('technology', 'TECHNOLOGY')]
LANGS = ['pl', 'en']
UI = {
    'pl': {'title': 'Dokumentacja', 'toc': 'Spis treści', 'play': 'Graj', 'home': 'Strona główna',
           'switch': 'English', 'world': 'Świat', 'gameplay': 'Zasady gry', 'technology': 'Technologia',
           'lead': 'Przewodnik po świecie, pełne zasady gry z liczbami z kodu i opis technologii NEXARA: Kolonie Maszyn.',
           'foot': 'Dokumentacja generowana z plików Markdown w katalogu docs/ skryptem docs/build.py.'},
    'en': {'title': 'Documentation', 'toc': 'Contents', 'play': 'Play', 'home': 'Home',
           'switch': 'Polski', 'world': 'World', 'gameplay': 'Gameplay', 'technology': 'Technology',
           'lead': 'World guide, complete gameplay rules with numbers from the code, and the technology behind NEXARA: Machine Colonies.',
           'foot': 'Generated from the Markdown files in docs/ with docs/build.py.'},
}
LINK_MAP = {'WORLD': '#world', 'GAMEPLAY': '#gameplay', 'TECHNOLOGY': '#technology', 'README': '#top'}

TRANS = str.maketrans('ąćęłńóśźżĄĆĘŁŃÓŚŹŻéÉ', 'acelnoszzACELNOSZZeE')


def slugify(text):
    s = re.sub(r'<[^>]+>', '', text).translate(TRANS).lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s or 'section'


def rewrite_url(url):
    if url.startswith('../public/assets/'):
        return '/' + url[len('../public/'):]
    m = re.match(r'^([A-Z]+)\.(?:en|pl)\.md(#.*)?$', url) or re.match(r'^(README)\.md$', url)
    if m and m.group(1) in LINK_MAP:
        return LINK_MAP[m.group(1)]
    return url


def inline(text):
    """Convert inline Markdown to HTML. Code spans are protected first."""
    codes = []

    def keep_code(m):
        codes.append('<code>' + html.escape(m.group(1), quote=False) + '</code>')
        return '\x00%d\x00' % (len(codes) - 1)

    text = re.sub(r'`([^`]+)`', keep_code, text)
    text = html.escape(text, quote=False)

    def img(m):
        alt, src = m.group(1), rewrite_url(m.group(2))
        return ('<img src="%s" alt="%s" loading="lazy" decoding="async">' % (html.escape(src), html.escape(alt)))

    def link(m):
        label, url = m.group(1), rewrite_url(m.group(2))
        ext = url.startswith('http')
        return '<a href="%s"%s>%s</a>' % (html.escape(url), ' rel="noopener"' if ext else '', label)

    text = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)\)', img, text)
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<em>\1</em>', text)
    return re.sub(r'\x00(\d+)\x00', lambda m: codes[int(m.group(1))], text)


def split_row(line):
    line = line.strip()
    if line.startswith('|'):
        line = line[1:]
    if line.endswith('|'):
        line = line[:-1]
    return [c.strip() for c in line.split('|')]


def convert(md, prefix, headings):
    """Markdown to HTML. Heading ids get the prefix; (level, id, text) go to headings."""
    lines = md.replace('\r\n', '\n').split('\n')
    out, i, used = [], 0, set()
    entry_open = False

    def close_entry():
        nonlocal entry_open
        if entry_open:
            out.append('</div>')
            entry_open = False

    def heading_id(text, level):
        if level == 1:
            return prefix
        base = prefix + '-' + slugify(text)
        hid, n = base, 2
        while hid in used:
            hid = '%s-%d' % (base, n)
            n += 1
        used.add(hid)
        return hid

    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        if line.startswith('```'):
            close_entry()
            buf = []
            i += 1
            while i < len(lines) and not lines[i].startswith('```'):
                buf.append(lines[i])
                i += 1
            i += 1
            out.append('<pre><code>' + html.escape('\n'.join(buf), quote=False) + '</code></pre>')
            continue
        m = re.match(r'^(#{1,4})\s+(.*)$', line)
        if m:
            close_entry()
            level, text = len(m.group(1)), m.group(2).strip()
            hid = heading_id(text, level)
            body = inline(text)
            headings.append((level, hid, re.sub(r'<[^>]+>', '', body)))
            out.append('<h%d id="%s">%s</h%d>' % (level, hid, body, level))
            i += 1
            continue
        if line.lstrip().startswith('|') and i + 1 < len(lines) and re.match(r'^\s*\|?\s*:?-{3,}', lines[i + 1]):
            head = split_row(line)
            i += 2
            rows = []
            while i < len(lines) and lines[i].lstrip().startswith('|'):
                rows.append(split_row(lines[i]))
                i += 1
            t = ['<div class="table"><table><thead><tr>']
            t += ['<th>%s</th>' % inline(c) for c in head]
            t.append('</tr></thead><tbody>')
            for r in rows:
                t.append('<tr>' + ''.join('<td>%s</td>' % inline(c) for c in r) + '</tr>')
            t.append('</tbody></table></div>')
            out.append(''.join(t))
            continue
        if line.startswith('>'):
            buf = []
            while i < len(lines) and lines[i].startswith('>'):
                buf.append(lines[i][1:].strip())
                i += 1
            out.append('<blockquote><p>%s</p></blockquote>' % inline(' '.join(buf)))
            continue
        if re.match(r'^- ', line):
            items = []
            while i < len(lines) and re.match(r'^- ', lines[i]):
                items.append(lines[i][2:].strip())
                i += 1
            out.append('<ul>' + ''.join('<li>%s</li>' % inline(x) for x in items) + '</ul>')
            continue
        m = re.match(r'^(\d+)\.\s+', line)
        if m:
            start = int(m.group(1))
            items = []
            while i < len(lines) and re.match(r'^\d+\.\s+', lines[i]):
                items.append(re.sub(r'^\d+\.\s+', '', lines[i]).strip())
                i += 1
            attr = '' if start == 1 else ' start="%d"' % start
            out.append('<ol%s>' % attr + ''.join('<li>%s</li>' % inline(x) for x in items) + '</ol>')
            continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r'^(#{1,4}\s|```|>|- |\d+\.\s|\|)', lines[i]):
            buf.append(lines[i].strip())
            i += 1
        if not buf:
            buf.append(line.strip())
            i += 1
        para = ' '.join(buf)
        im = re.match(r'^!\[([^\]]*)\]\(([^)\s]+)\)$', para)
        if im:
            close_entry()
            src = html.escape(rewrite_url(im.group(2)))
            alt = html.escape(im.group(1))
            out.append('<div class="entry"><img class="sprite" src="%s" alt="%s" width="150" height="150" '
                       'loading="lazy" decoding="async" onerror="this.remove()">' % (src, alt))
            entry_open = True
            continue
        out.append('<p>%s</p>' % inline(para))
    close_entry()
    return '\n'.join(out)


def toc_html(lang, sec_headings):
    parts = ['<nav class="toc l-%s" aria-label="%s"><p class="toc-h">%s</p><ol>' % (lang, UI[lang]['toc'], UI[lang]['toc'])]
    for sid, heads in sec_headings:
        parts.append('<li class="t1"><a href="#%s">%s</a><ol>' % (sid, html.escape(UI[lang][sid])))
        for level, hid, text in heads:
            if level == 2:
                parts.append('<li class="t2"><a href="#%s">%s</a></li>' % (hid, html.escape(text, quote=False)))
            elif level == 3:
                parts.append('<li class="t3"><a href="#%s">%s</a></li>' % (hid, html.escape(text, quote=False)))
        parts.append('</ol></li>')
    parts.append('</ol></nav>')
    return ''.join(parts)


CSS = """
:root{--bg:#04060b;--panel:rgba(12,18,32,.62);--line:rgba(120,200,255,.16);--txt:#e6eefb;--mut:#8ea0bd;--cy:#00e5ff;--mg:#ff3d7f;--disp:'Oxanium','Exo 2',system-ui,sans-serif;--body:'Exo 2',system-ui,-apple-system,'Segoe UI',sans-serif}
*{box-sizing:border-box}
html{background:var(--bg);scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;color:var(--txt);font:400 16.5px/1.7 var(--body);background:radial-gradient(1200px 800px at 85% -10%,rgba(0,229,255,.08),transparent 60%),radial-gradient(1000px 700px at -10% 40%,rgba(255,61,127,.06),transparent 60%),var(--bg)}
html[data-lang=pl] .l-en,html[data-lang=en] .l-pl{display:none!important}
a{color:var(--cy);text-decoration:none}a:hover{text-decoration:underline}
.nav{position:sticky;top:0;z-index:10;display:flex;align-items:center;gap:20px;padding:12px clamp(16px,4vw,40px);background:rgba(4,6,11,.78);backdrop-filter:blur(16px) saturate(1.3);-webkit-backdrop-filter:blur(16px) saturate(1.3);border-bottom:1px solid var(--line)}
.brand{font:800 20px var(--disp);letter-spacing:.18em;color:var(--txt)}.brand:hover{text-decoration:none}
.mark{color:var(--cy);text-shadow:0 0 14px var(--cy)}
.nav .sub{font:600 13px var(--disp);letter-spacing:.2em;text-transform:uppercase;color:var(--mut)}
.links{display:flex;gap:18px;flex-wrap:wrap}.links a{color:var(--mut);font-weight:500}.links a:hover{color:var(--txt);text-decoration:none}
.spacer{flex:1}
.btn{display:inline-flex;align-items:center;padding:8px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(14,22,38,.6);color:var(--txt);font:700 13px var(--disp);letter-spacing:.08em;cursor:pointer}
.btn:hover{border-color:var(--cy);text-decoration:none}
.btn.primary{border:0;color:#031018;background:linear-gradient(110deg,#5ff3ff,#00e5ff 40%,#8b7dff)}
.hero{max-width:1320px;margin:0 auto;padding:46px clamp(16px,4vw,40px) 10px}
.hero h1{margin:0;font:800 clamp(38px,6vw,72px)/1 var(--disp);letter-spacing:.04em;background:linear-gradient(180deg,#fff 30%,#a9bfdc);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p{color:#c2cfe3;max-width:760px;font-size:18px}
.chips{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.chips a{padding:8px 14px;border-radius:99px;border:1px solid var(--line);background:var(--panel);color:var(--txt);font:600 13px var(--disp);letter-spacing:.1em;text-transform:uppercase}
.chips a:hover{border-color:var(--mg);text-decoration:none}
.layout{max-width:1320px;margin:0 auto;padding:20px clamp(16px,4vw,40px) 60px;display:grid;grid-template-columns:280px minmax(0,1fr);gap:28px;align-items:start}
.toc{position:sticky;top:76px;max-height:calc(100vh - 92px);overflow:auto;padding:16px 14px;border-radius:16px;background:var(--panel);border:1px solid var(--line);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-size:13.5px;line-height:1.45}
.toc-h{margin:0 0 8px;font:700 12px var(--disp);letter-spacing:.24em;text-transform:uppercase;color:var(--cy)}
.toc ol{list-style:none;margin:0;padding:0}
.toc .t1>a{display:block;margin:12px 0 4px;font:700 15px var(--disp);color:var(--txt)}
.toc .t2 a{display:block;padding:3px 0 3px 10px;color:var(--mut);border-left:2px solid transparent}
.toc .t3 a{display:block;padding:2px 0 2px 22px;color:#6f819d;font-size:12.5px;border-left:2px solid transparent}
.toc a.on{color:var(--txt);border-left-color:var(--cy)}
.doc{min-width:0}
.part{margin:0 0 34px;padding:clamp(18px,3vw,40px);border-radius:20px;background:var(--panel);border:1px solid var(--line);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.part h1{margin:0 0 18px;font:800 clamp(30px,4vw,48px)/1.1 var(--disp);background:linear-gradient(90deg,#fff,#9ff6ff 55%,#ffb3cc);-webkit-background-clip:text;background-clip:text;color:transparent}
.part h2{margin:42px 0 12px;padding-top:14px;border-top:1px solid var(--line);font:700 clamp(23px,2.6vw,30px)/1.2 var(--disp);color:#fff;clear:both}
.part h3{margin:28px 0 8px;font:700 19px/1.3 var(--disp);color:#bdf6ff;clear:both}
.part h4{margin:22px 0 6px;font:600 16px var(--disp);color:var(--mut)}
.part p,.part li{color:#c9d6ea}
.part strong{color:#fff}
.part ul,.part ol{padding-left:24px}.part li{margin:4px 0}
.part li::marker{color:var(--cy)}
blockquote{margin:0 0 20px;padding:16px 22px;border-left:3px solid var(--mg);border-radius:0 14px 14px 0;background:linear-gradient(90deg,rgba(255,61,127,.08),transparent);font-size:18px}
blockquote p{margin:0;color:#e6eefb!important;font-style:italic}
code{font:13.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:1px 6px;border-radius:6px;background:rgba(0,229,255,.08);border:1px solid rgba(0,229,255,.14);color:#bff7ff;overflow-wrap:anywhere}
pre{margin:14px 0 20px;padding:16px 18px;border-radius:14px;background:rgba(2,4,9,.85);border:1px solid var(--line);overflow:auto}
pre code{padding:0;border:0;background:none;color:#cfe8ff;font-size:12.5px;white-space:pre;overflow-wrap:normal}
.table{overflow-x:auto;margin:12px 0 20px;border-radius:14px;border:1px solid var(--line)}
table{border-collapse:collapse;width:100%;font-size:14.5px}
th{text-align:left;font:700 13px var(--disp);letter-spacing:.06em;color:var(--cy);background:rgba(0,229,255,.06)}
th,td{padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}
tr:last-child td{border-bottom:0}
tbody tr:hover{background:rgba(255,255,255,.025)}
.entry{display:flow-root;margin:18px 0;padding:14px 16px;border-radius:16px;background:radial-gradient(120% 90% at 100% 0%,rgba(0,229,255,.08),transparent 60%),rgba(255,255,255,.02);border:1px solid rgba(120,200,255,.1)}
.entry p{margin:6px 0}
.sprite{float:right;width:150px;height:150px;object-fit:contain;margin:0 0 8px 16px;filter:drop-shadow(0 12px 14px rgba(0,0,0,.6))}
.foot{max-width:1320px;margin:0 auto;padding:24px clamp(16px,4vw,40px) 40px;border-top:1px solid var(--line);color:var(--mut);font-size:14px;display:flex;flex-wrap:wrap;gap:12px 28px;justify-content:space-between}
@media (max-width:980px){.layout{grid-template-columns:1fr}.toc{position:static;max-height:none}.links{display:none}}
@media (max-width:560px){.sprite{width:96px;height:96px}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
"""

HEAD_JS = """(function(){var q=new URLSearchParams(location.search).get('lang'),s=null;try{s=localStorage.getItem('nx_lang')}catch(e){}
var l=(q==='pl'||q==='en')?q:(s||((navigator.language||'en').toLowerCase().indexOf('pl')===0?'pl':'en'));
document.documentElement.setAttribute('data-lang',l);document.documentElement.lang=l;})();"""

BODY_JS = """(function(){var d=document.documentElement,b=document.getElementById('lang');
function cur(){return d.getAttribute('data-lang')}
function label(){b.textContent=cur()==='pl'?'English':'Polski';document.title=cur()==='pl'?'NEXARA: dokumentacja':'NEXARA: documentation'}
var spy=null;function watch(){if(spy)spy.disconnect();if(!('IntersectionObserver' in window))return;
var links={};document.querySelectorAll('.toc.l-'+cur()+' a').forEach(function(a){links[a.getAttribute('href').slice(1)]=a});
spy=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var a=links[e.target.id];if(a){document.querySelectorAll('.toc a.on').forEach(function(x){x.classList.remove('on')});a.classList.add('on')}}})},{rootMargin:'-80px 0px -70% 0px'});
document.querySelectorAll('.l-'+cur()+' h2[id], .l-'+cur()+' h3[id]').forEach(function(h){spy.observe(h)})}
b.onclick=function(){var sec=null;document.querySelectorAll('section.sec').forEach(function(s){if(s.getBoundingClientRect().top<120)sec=s});
var n=cur()==='pl'?'en':'pl';var go=function(){d.setAttribute('data-lang',n);d.lang=n;try{localStorage.setItem('nx_lang',n)}catch(e){}label();watch();if(sec)sec.scrollIntoView()};
if(document.startViewTransition)document.startViewTransition(go);else go()};
label();watch();})();"""


def build():
    data = {}
    for lang in LANGS:
        secs = []
        for sid, base in SECTIONS:
            path = os.path.join(HERE, '%s.%s.md' % (base, lang))
            with open(path, encoding='utf-8') as f:
                md = f.read()
            heads = []
            body = convert(md, '%s-%s' % (lang, sid), heads)
            secs.append((sid, body, heads))
        data[lang] = secs

    tocs = ''.join(toc_html(lang, [(sid, heads) for sid, _, heads in data[lang]]) for lang in LANGS)
    parts = []
    for idx, (sid, _) in enumerate(SECTIONS):
        inner = ''.join('<article class="part l-%s" lang="%s">%s</article>' % (lang, lang, data[lang][idx][1]) for lang in LANGS)
        parts.append('<section class="sec" id="%s">%s</section>' % (sid, inner))

    def both(key):
        return ''.join('<span class="l-%s">%s</span>' % (lang, html.escape(UI[lang][key])) for lang in LANGS)

    chips = ''.join('<a href="#%s">%s</a>' % (sid, both(sid)) for sid, _ in SECTIONS)
    page = """<!doctype html>
<html lang="en" data-lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>NEXARA: documentation</title>
<meta name="description" content="NEXARA: Machine Colonies documentation in English and Polish: world guide, gameplay rules with exact numbers, and technology.">
<meta name="theme-color" content="#04060b">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<script>%(head_js)s</script>
<style>%(css)s</style>
</head>
<body id="top">
<header class="nav">
<a class="brand" href="/"><span class="mark">&#9672;</span> NEXARA</a>
<span class="sub">%(title)s</span>
<nav class="links"><a href="/">%(home)s</a><a href="#world">%(world)s</a><a href="#gameplay">%(gameplay)s</a><a href="#technology">%(technology)s</a><a href="https://github.com/zi3lak/nexara" rel="noopener">GitHub</a></nav>
<span class="spacer"></span>
<button class="btn" id="lang" type="button" aria-label="Language">English</button>
<a class="btn primary" href="/play">%(play)s</a>
</header>
<div class="hero">
<h1>NEXARA %(title)s</h1>
<p>%(lead)s</p>
<div class="chips">%(chips)s</div>
</div>
<div class="layout">
%(tocs)s
<main class="doc">
%(parts)s
</main>
</div>
<footer class="foot"><div><span class="mark">&#9672;</span> NEXARA &middot; %(foot)s</div><div><a href="/">nexara.cssltd.ai</a> &middot; <a href="/play">%(play)s</a> &middot; <a href="https://github.com/zi3lak/nexara" rel="noopener">GitHub</a></div></footer>
<script>%(body_js)s</script>
</body>
</html>
""" % {
        'head_js': HEAD_JS, 'css': CSS.strip(), 'body_js': BODY_JS,
        'title': both('title'), 'home': both('home'), 'world': both('world'), 'gameplay': both('gameplay'),
        'technology': both('technology'), 'play': both('play'), 'lead': both('lead'), 'foot': both('foot'),
        'chips': chips, 'tocs': tocs, 'parts': '\n'.join(parts),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(page)
    n = sum(len(h) for lang in LANGS for _, _, h in data[lang])
    print('wrote %s (%d bytes, %d headings)' % (os.path.relpath(OUT, ROOT), len(page.encode('utf-8')), n))


if __name__ == '__main__':
    sys.exit(build())
