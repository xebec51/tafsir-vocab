"""Generate contextual quiz risk flags from a Juz 14 occurrence export and QAC v0.4.
Quranic Arabic Corpus morphology (2011 Kais Dukes), GPL, https://corpus.quran.com/download/.
Only derived risk flags and identifiers are exported; the source file stays unchanged.
Usage: python scripts/audit-contextual-words.py occurrences.json morphology.txt
"""
import collections
import json
import re
import sys
from pathlib import Path

rows = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
morph = collections.defaultdict(list)
for line in Path(sys.argv[2]).read_text(encoding='utf-8').splitlines():
    match = re.match(r'^\((\d+:\d+:\d+):\d+\)\t([^\t]+)\t([^\t]+)\t(.*)$', line)
    if match and match[1].startswith(('15:', '16:')):
        morph[match[1]].append((match[3], match[4]))

def feature(location, name):
    for _, features in morph[location]:
        match = re.search(r'(?:^|\|)' + name + r':([^|]+)', features)
        if match:
            return match[1]
    return ''

def gloss(value):
    return re.sub(r'[^a-z0-9 ]', '', (value or '').lower()).strip()

assert len(rows) == len(morph) == 2499 and {r['location'] for r in rows} == set(morph)
by_location = {r['location']: r for r in rows}
meanings = collections.defaultdict(set)
for row in rows:
    lemma = feature(row['location'], 'LEM')
    if lemma:
        meanings[lemma].add(gloss(row['sourceEnglish']))

# Conservative routing: verbs, particles, attached pronouns, constructions and
# polysemous lemmas need context. Simple nominal forms retain the compact prompt.
result = {}
for row in rows:
    loc = row['location']
    tags = {tag for tag, _ in morph[loc]}
    features = '|'.join(f for _, f in morph[loc])
    lemma, root = feature(loc, 'LEM'), feature(loc, 'ROOT')
    ref, pos = loc.rsplit(':', 1)
    following = morph.get(f'{ref}:{int(pos)+1}', [])
    previous = morph.get(f'{ref}:{int(pos)-1}', [])
    reason = ''
    if 'V' in tags:
        reason = 'verb-preposition' if any(t == 'P' for t, _ in following) else 'verb'
    elif 'P' in tags or tags - {'N', 'PN', 'ADJ', 'DET', 'CONJ', 'INL', 'PRON'}:
        reason = 'particle'
    elif 'PRON' in tags or 'PCPL' in features or 'VN' in features:
        reason = 'grammar'
    elif len(meanings[lemma]) > 1 and lemma:
        reason = 'polysemy'
    elif any(t == 'P' for t, _ in previous) or ('GEN' in features and 'PN' not in tags):
        reason = 'construction'
    elif row['sourceEnglish'] != row['lexeme']['englishPrimary'] or not row['sourceEnglish']:
        reason = 'polysemy'
    detail = ''
    if reason.startswith('verb'):
        verb = next(f for t, f in morph[loc] if t == 'V')
        form = next((label for key, label in [('PERF', 'perfect'), ('IMPF', 'imperfect'), ('IMPV', 'imperative')] if key in verb.split('|')), '')
        person = re.search(r'(?:^|\|)([123])([MF]?)([SDP])(?:\||$)', verb)
        if person:
            number = {'S': 'singular', 'D': 'dual', 'P': 'plural'}[person[3]]
            subject = {'1': 'first', '2': 'second', '3': 'third'}[person[1]]
            detail = f'This is a {subject}-person {number} {form} verb. '
        elif form:
            detail = f'This is a {form} verb. '
        if 'PASS' in verb.split('|'):
            detail += 'It is passive. '
        if reason == 'verb-preposition':
            detail += 'Read it with the following preposition to determine the sense. '
    elif 'PRON' in tags and 'SUFFIX' in features:
        detail = 'An attached pronoun identifies a participant or possessor. '
    elif 'P' in tags:
        detail = 'The preposition links the neighbouring expressions. '
    elif 'GEN' in features and reason:
        detail = 'The genitive form connects the noun to its governing expression. '
    result[loc] = [reason, root or lemma, detail.strip()]

out = Path('data/juz14/word-context-risk.json')
entries = [f'  {json.dumps(loc)}: {json.dumps(value, ensure_ascii=False)}' for loc, value in result.items()]
out.write_text('{\n' + ',\n'.join(entries) + '\n}\n', encoding='utf-8')
print(collections.Counter(v[0] or 'compact' for v in result.values()))
