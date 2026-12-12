#!/usr/bin/env python3
"""Mode clair de l'élève et du visiteur (Leni 12/12/2026) : génère, entre les marqueurs
/*CLAIR-AUTO-DEBUT*/ et /*CLAIR-AUTO-FIN*/ de app/index.html, la version claire de chaque règle CSS
qui a une couleur du thème sombre écrite en dur (crème, pétrole foncé, accents pâles).
Les couleurs sont permutées (crème <-> pétrole, etc.). Les zones qui restent foncées en clair
(barre du bas, en-tête, photo de couverture, cartes mises en avant) sont exclues. Le coach n'est pas touché.
Usage : python3 -I outils/theme-clair.py   (à relancer après tout ajout de CSS à couleurs en dur)."""
import re, sys, os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'index.html')
s = open(P, encoding='utf8').read()
D, F = '/*CLAIR-AUTO-DEBUT*/', '/*CLAIR-AUTO-FIN*/'
s0 = re.sub(re.escape(D) + '.*?' + re.escape(F), '', s, flags=re.S)
SOMBRES = '.tabs,.top,.cover,.card.cream,.line.feat,.apercu-barre,.banner,.cpp-nav,.splash,#splash'
EXCL = ':where(:not(:is(' + SOMBRES + ') *))'
PREF = ':where(body.clair:not([data-role=coach])) '
# :where() : la règle claire garde la spécificité de la règle d'origine (placée après, elle la remplace, sans écraser les règles plus précises)
# permutations (valeurs sombres -> valeurs claires), appliquées en une passe
SW = [(r'rgba\(\s*235\s*,\s*227\s*,\s*208\s*,', 'rgba(25,46,51,'),
      (r'rgba\(\s*16\s*,\s*33\s*,\s*31\s*,', 'rgba(235,227,208,'),
      (r'rgba\(\s*25\s*,\s*46\s*,\s*51\s*,', 'rgba(235,227,208,'),
      (r'#EBE3D0\b', '#192E33'), (r'#192E33\b', '#EBE3D0'), (r'#10211F\b', '#E5DDC7'), (r'#0B1517\b', '#FBF8F1'),
      (r'#1F383E\b', '#FFFFFF'), (r'#26444B\b', '#FBF8F1'), (r'#B7B09E\b', '#4A5E5F'), (r'#D6D2C4\b', '#4A5E5F'),
      (r'#E8B48A\b', '#A4581C'), (r'#E8935A\b', '#A4581C'), (r'#7FD08B\b', '#2E7D4F'), (r'#9fd3a8\b', '#2E7D4F'), (r'#E07A6A\b', '#B23A2A'),
      (r'rgba\(\s*10\s*,\s*22\s*,\s*25\s*,', 'rgba(255,255,255,'), (r'#8DB8E8\b', '#3B6FB6'), (r'#9CCB8A\b', '#2E7D4F'), (r'#E3C26F\b', '#B7791F')]
RX = re.compile('|'.join('(' + a + ')' for a, _ in SW), re.I)
def perm(v):
    def f(m):
        for i, (_, b) in enumerate(SW):
            if m.group(i + 1): return b
    return RX.sub(f, v)
PROPS = re.compile(r'^(--m-[pgl]|color|background|background-color|border|border-(top|right|bottom|left)(-color)?|border-color|outline|outline-color|box-shadow|fill|stroke|caret-color|accent-color|text-decoration-color|-webkit-text-fill-color)$', re.I)
def split_top(t, ch):
    out, d, cur = [], 0, ''
    for c in t:
        if c in '([': d += 1
        elif c in ')]': d -= 1
        if c == ch and d == 0: out.append(cur); cur = ''
        else: cur += c
    out.append(cur); return out
def sel_clair(sel):
    sel = sel.strip()
    if not sel or re.search(r'cpp|data-role=coach|body\.clair|^(html|body|:root)\b|\b(tabs|cream|feat|cover|splash|apercu-barre|banner)\b|^\.top\b|\s\.top\b|@', sel): return None
    m = re.search(r'::?(before|after|placeholder|marker|-webkit-[\w-]+|selection|backdrop)\b', sel)
    base, pe = (sel[:m.start()], sel[m.start():]) if m else (sel, '')
    if not base.strip(): return None
    return PREF + base + EXCL + pe
out = []
def walk(css, media=None):
    i = 0
    while i < len(css):
        j = css.find('{', i)
        if j < 0: break
        head = css[i:j].strip()
        # bloc imbriqué
        d, k = 1, j + 1
        while k < len(css) and d:
            if css[k] == '{': d += 1
            elif css[k] == '}': d -= 1
            k += 1
        body = css[j + 1:k - 1]
        if head.startswith('@media') or head.startswith('@supports'):
            walk(body, head)
        elif not head.startswith('@'):
            decls = []
            for dcl in split_top(body, ';'):
                if ':' not in dcl: continue
                p, v = dcl.split(':', 1)
                if not PROPS.match(p.strip()): continue
                nv = perm(v)
                if nv != v: decls.append(p.strip() + ':' + nv.strip())
            if decls:
                sels = [x for x in (sel_clair(x) for x in split_top(head, ',')) if x]
                if sels:
                    r = ','.join(sels) + '{' + ';'.join(decls) + '}'
                    out.append((media + '{' + r + '}') if media else r)
        i = k
css = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', s0, re.S))
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
walk(css)
bloc = D + '\n' + '\n'.join(out) + '\n' + F
i = s0.rfind('</style>')
s1 = s0[:i] + bloc + '\n' + s0[i:]
open(P, 'w', encoding='utf8').write(s1)
print(len(out), 'règles claires générées')
