"""Generate Juz 14 learner morphology from Quranic Arabic Corpus v0.4.
Source: Kais Dukes (2011), GPL, https://corpus.quran.com/download/.
Usage: python scripts/build-word-explanations.py occurrences.json morphology.txt
The input morphology is preserved unchanged. Output contains derived teaching labels.
"""
import collections
import json
import re
import sys
from pathlib import Path

rows = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
morphology = collections.defaultdict(list)
for line in Path(sys.argv[2]).read_text(encoding="utf-8").splitlines():
    match = re.match(r"^\((\d+:\d+:\d+):\d+\)\t([^\t]+)\t([^\t]+)\t(.*)$", line)
    if match and match[1].startswith(("15:", "16:")):
        morphology[match[1]].append((match[2], match[3], match[4].split("|")))
assert len(rows) == len(morphology) == 2499
assert {row["location"] for row in rows} == set(morphology)

BW = dict(zip("AbtvjHxd*rzs$SDTZEgfqklmnhwy", "أبتثجحخدذرزسشصضطظعغفقكلمنهوي"))
TAGS = {
    "N": ("Noun", "اسم"), "PN": ("Proper noun", "اسم علم"), "ADJ": ("Adjective", "صفة"),
    "PRON": ("Pronoun", "ضمير"), "DEM": ("Demonstrative", "اسم إشارة"), "REL": ("Relative pronoun", "اسم موصول"),
    "P": ("Preposition", "حرف جر"), "CONJ": ("Conjunction", "حرف عطف"),
    "NEG": ("Negation particle", "حرف نفي"), "RES": ("Restriction particle", "حرف حصر"),
    "ACC": ("Accusative particle", "حرف نصب"), "EMPH": ("Emphatic particle", "حرف توكيد"),
    "COND": ("Conditional", "أداة شرط"), "INTG": ("Interrogative", "أداة استفهام"),
    "T": ("Time expression", "ظرف زمان"), "LOC": ("Location expression", "ظرف مكان"),
    "REM": ("Resumption particle", "حرف استئناف"), "PREV": ("Preventive particle", "حرف كاف"),
    "CERT": ("Particle of certainty", "حرف تحقيق"), "PRO": ("Prohibitive particle", "حرف نهي"),
    "PRP": ("Purpose particle", "حرف تعليل"), "SUB": ("Subordinating particle", "حرف مصدري"),
    "SUP": ("Supplemental particle", "حرف زائد"), "CIRC": ("Circumstantial particle", "واو الحال"),
    "AMD": ("Amendment particle", "حرف استدراك"), "RET": ("Retraction particle", "حرف إضراب"),
    "FUT": ("Future particle", "حرف استقبال"), "VOC": ("Vocative", "حرف نداء"),
    "INC": ("Inceptive particle", "حرف ابتداء"), "ANS": ("Answer particle", "حرف جواب"),
    "INT": ("Interpretive particle", "حرف تفسير"), "INL": ("Disconnected letters", "حروف مقطعة"),
    "SUR": ("Particle of surprise", "حرف فجاءة"), "RSLT": ("Result particle", "فاء جواب"),
    "CAUS": ("Causal particle", "فاء سببية"), "DET": ("Definite article", "أل التعريف"),
}
VERB_PATTERNS = {"II":"فَعَّلَ","III":"فَاعَلَ","IV":"أَفْعَلَ","V":"تَفَعَّلَ","VI":"تَفَاعَلَ","VII":"اِنْفَعَلَ","VIII":"اِفْتَعَلَ","IX":"اِفْعَلَّ","X":"اِسْتَفْعَلَ"}
ACTIVE_PATTERNS = {"I":"فَاعِل","II":"مُفَعِّل","III":"مُفَاعِل","IV":"مُفْعِل","V":"مُتَفَعِّل","VI":"مُتَفَاعِل","VII":"مُنْفَعِل","VIII":"مُفْتَعِل","IX":"مُفْعَلّ","X":"مُسْتَفْعِل"}
PASSIVE_PATTERNS = {"I":"مَفْعُول","II":"مُفَعَّل","III":"مُفَاعَل","IV":"مُفْعَل","V":"مُتَفَعَّل","VI":"مُتَفَاعَل","VII":"مُنْفَعَل","VIII":"مُفْتَعَل","X":"مُسْتَفْعَل"}
# Exact, vowelled broken-plural and lexical patterns for sound triliteral roots.
PLURALS = {"1a2aA}i3":"فَعَائِل",">a1o2aA3":"أَفْعَال","1u2uw3":"فُعُول","1i2aA3":"فِعَال","1u2a3aA'":"فُعَلَاء","1a2a3ap":"فَعَلَة","1awaA2i3":"فَوَاعِل","1u2~aA3":"فُعَّال","1u2o3":"فُعْل","1a2o3aAn":"فَعْلَان",">a1o2i3ap":"أَفْعِلَة","1u2a3":"فُعَل","1i2a3":"فِعَل",">a1o2u3":"أَفْعُل"}
NOMINALS = {"1a2o3":"فَعْل","1i2o3":"فِعْل","1u2o3":"فُعْل","1a2a3":"فَعَل","1i2a3":"فِعَل","1u2u3":"فُعُل","1a2o3ap":"فَعْلَة","1i2aA3ap":"فِعَالَة","1a2iy3":"فَعِيل","1a2uw3":"فَعُول","ta1o2iy3":"تَفْعِيل",">i1o2aA3":"إِفْعَال","{isota1o2aA3":"اِسْتِفْعَال"}
CASES = {"NOM": "Nominative (مرفوع)", "ACC": "Accusative (منصوب)", "GEN": "Genitive (مجرور)"}
MOODS = {"IND":"indicative (مرفوع)","SUBJ":"subjunctive (منصوب)","JUS":"jussive (مجزوم)"}
PERSON = {"1":"first", "2":"second", "3":"third"}
NUMBER = {"S":"singular", "D":"dual", "P":"plural"}
GENDER = {"M":"masculine", "F":"feminine"}

def feature(flags, name):
    return next((f.split(":",1)[1] for f in flags if f.startswith(name+":")), "")

def person(code):
    m = re.fullmatch(r"([123])([MF]?)([SDP])", code)
    if not m:
        return ""
    return " ".join(x for x in (PERSON[m[1]]+" person", GENDER.get(m[2],""), NUMBER[m[3]]) if x)

def number_gender(flags):
    for f in flags:
        if re.fullmatch(r"[MF][SDP]?", f):
            return " ".join(x for x in (GENDER[f[0]], NUMBER.get(f[1:], "")) if x)
    return ""

def exact_pattern(stem, root, patterns):
    if len(root)!=3 or any(x in root for x in "Awy") or len(set(root))!=3:
        return None
    stem = re.sub(r"[\^\[\]#_.,@]", "", stem)
    stem = re.sub(r"^[~]", "", stem)
    # Ignore only the terminal case ending (not internal vowels).
    stem = re.sub(r"[aiuFNK]$", "", stem)
    for template, ar in patterns.items():
        expected = re.sub(r"[123]", lambda m: root[int(m[0])-1], template)
        if stem == expected:
            return ar
    return None

def analyse(row):
    segments = morphology[row["location"]]
    stems = [item for item in segments if "STEM" in item[2]]
    stem, tag, flags = next((item for item in stems if feature(item[2], "ROOT")), stems[0])
    root = feature(flags, "ROOT")
    label, ar = TAGS.get(tag, ("Grammatical expression", ""))
    form = next((f[1:-1] for f in flags if re.fullmatch(r"\([IVX]+\)",f)), None)
    pattern = None
    pattern_note = ""
    grammar = []
    classification = label
    if tag == "V":
        form = form or ("I" if len(root)==3 else None)
        tense = "Perfect (past form)" if "PERF" in flags else "Imperfect" if "IMPF" in flags else "Imperative"
        label, ar = tense+" verb", {"PERF":"فعل ماض", "IMPF":"فعل مضارع","IMPV":"فعل أمر"}[next(f for f in ("PERF","IMPF","IMPV") if f in flags)]
        if "PASS" in flags:
            label += " · passive voice"
        classification = label
        if form == "I":
            lemma = feature(flags,"LEM")
            pattern = exact_pattern(lemma, root, {"1a2a3":"فَعَلَ","1a2i3":"فَعِلَ","1a2u3":"فَعُلَ"})
            if not pattern:
                pattern_note = "Form I family; the exact stem vowel pattern is not established here."
            else:
                pattern_note = "Base perfect active pattern; the actual inflection may differ."
        elif form in VERB_PATTERNS:
            pattern = VERB_PATTERNS[form]
            pattern_note = "Base perfect active template; the actual inflection may differ."
        grammar += [p for p in [next((person(f) for f in flags if person(f)), ""), MOODS.get(feature(flags,"MOOD"), "")] if p]
    elif "PCPL" in flags:
        active = "ACT" in flags
        label, ar = ("Active participle", "اسم فاعل") if active else ("Passive participle", "اسم مفعول")
        classification = label
        form = form or ("I" if len(root)==3 else None)
        pattern = (ACTIVE_PATTERNS if active else PASSIVE_PATTERNS).get(form)
        if pattern:
            pattern_note = "Singular base pattern; prefixes, plural endings or weak radicals can change the surface form."
    elif "VN" in flags:
        label, ar = "Verbal noun (masdar)", "مصدر"
        classification = label
        pattern = exact_pattern(stem, root, NOMINALS)
    else:
        pattern = exact_pattern(stem, root, NOMINALS) if tag in ("N","ADJ") else None
    ng = number_gender(flags)
    if ng:
        grammar.append(ng.capitalize())
    if tag in ("N","ADJ","PN") and any(f in flags for f in ("MP","FP")):
        cleaned = re.sub(r"[\^\[\]#_.,@]", "", stem)
        if "MP" in flags and re.search(r"(?:uwna?|iyna?)$", cleaned):
            classification += " · sound masculine plural"
            grammar.append("Plural ending -ūn/-īn (جمع مذكر سالم).")
        elif "FP" in flags and re.search(r"aAt[aiuFNK]?$", cleaned):
            classification += " · sound feminine plural"
            grammar.append("Plural ending -āt (جمع مؤنث سالم).")
        else:
            broken = exact_pattern(stem, root, PLURALS)
            if broken:
                classification += " · broken plural"
                if "PCPL" not in flags:
                    pattern = broken
                    pattern_note = "Broken plural (جمع تكسير)."
                else:
                    grammar.append("Broken plural pattern: "+broken+".")
    grammar += [CASES[f] for f in flags if f in CASES]
    for part, part_tag, part_flags in segments:
        if "PREFIX" in part_flags:
            if part_tag == "DET":
                grammar.append("Prefixed definite article al- (أل).")
            elif part_tag == "P":
                grammar.append("Prefixed preposition ("+({"bi":"بِـ","ka":"كَـ","l":"لِـ","li":"لِـ"}.get(part,"حرف جر"))+").")
        if "SUFFIX" in part_flags and part_tag == "PRON":
            value = person(feature(part_flags,"PRON"))
            if value:
                # Corpus suffixes may mark either the subject or an object of a verb.
                grammar.append(("Attached possessive pronoun: " if tag in ("N","PN","ADJ") else "Attached pronoun: ")+value+".")
    root_ar = " ".join(BW[c] for c in root) if root and all(c in BW for c in root) else None
    return {"arabic":row["arabic"],"root":root_ar,"rootKey":root,"lemma":feature(flags,"LEM"),"tag":tag,
            "classification":classification,"arabicClassification":ar,"form":form,"pattern":pattern,
            "patternNote":pattern_note,"grammar":grammar}

result = {row["location"]: analyse(row) for row in rows}
# Individually checked exceptions and contextual notes are maintained separately.
corrections = json.loads(Path("data/juz14/word-morphology-corrections.json").read_text(encoding="utf-8"))
for location, correction in corrections.items():
    result[location].update(correction)
out = Path("data/juz14/word-morphology.json")
out.write_text("{\n"+",\n".join("  "+json.dumps(loc)+": "+json.dumps(value,ensure_ascii=False,separators=(",",":")) for loc,value in result.items())+"\n}\n",encoding="utf8")
print({"occurrences":len(result),"rootAnnotated":sum(bool(x["root"]) for x in result.values()),"patternCount":sum(bool(x["pattern"]) for x in result.values())})
