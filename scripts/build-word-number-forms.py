"""Index Quran-attested nominal number forms from Quranic Arabic Corpus v0.4."""
import collections
import json
import re
import sys
from pathlib import Path

# Convert corpus Buckwalter to Arabic, retaining vowel and shadda marks.
BW = dict(zip("'|> <&}AbtvjHxd*rzs$SDTZEgfqklmnhwYypF N K a u i ~ o ` {".replace(" ", ""),
              "ءآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهوييةًٌٍَُِّْٰٱ"))
# Explicit mapping avoids any ambiguity in the alif maqsura / ya sequence.
BW.update({"Y":"ى","y":"ي","p":"ة","A":"ا","'":"ء","|":"آ",">":"أ","<":"إ","&":"ؤ","}":"ئ","F":"ً","N":"ٌ","K":"ٍ","a":"َ","u":"ُ","i":"ِ","~":"ّ","o":"ْ","`":"ٰ","{":"ٱ"})

def arabic(stem):
    return "".join(BW.get(c, "") for c in stem)

def feature(flags, prefix):
    return next((f.split(":",1)[1] for f in flags if f.startswith(prefix+":")), "")

entries = collections.defaultdict(lambda: collections.defaultdict(dict))
targets = {}
for line in Path(sys.argv[1]).read_text(encoding="utf8").splitlines():
    m = re.match(r"^\((\d+:\d+:\d+):\d+\)\t([^\t]+)\t(N|ADJ)\t(.*)$", line)
    if not m: continue
    location, stem, tag, raw = m.groups()
    flags = raw.split("|")
    if "STEM" not in flags: continue
    lemma, root = feature(flags,"LEM"), feature(flags,"ROOT")
    number = next((f[-1] for f in flags if re.fullmatch(r"[MF][SDP]",f)), "")
    if not lemma or not root or not number: continue
    key = (root, lemma, tag, "ACT" in flags, "PASS" in flags, "VN" in flags)
    # Case endings can differ: deduplicate equivalent spellings by final case vowel.
    form = arabic(stem)
    if not form: continue
    distinct = re.sub(r"[ًٌٍَُِ]$", "", form)
    entries[key][number].setdefault(distinct, {"arabic": form, "location": location})
    if location.startswith(("15:", "16:")): targets[location] = (key, number)

index = {}
for location, (key, number) in targets.items():
    groups = entries[key]
    # Do not conflate distinct lexemes merely because their roots match.
    index[location] = {"number": number, "singular": list(groups["S"].values())[:2], "dual": list(groups["D"].values())[:2], "plural": list(groups["P"].values())[:3]}
Path("data/juz14/word-number-forms.json").write_text("{\n"+",\n".join("  "+json.dumps(k)+": "+json.dumps(v,ensure_ascii=False,separators=(",",":")) for k,v in index.items())+"\n}\n",encoding="utf8")
print("Nominal occurrences:",len(index),"with more than one number:",sum(sum(bool(v[n]) for n in ("singular","dual","plural"))>1 for v in index.values()))
