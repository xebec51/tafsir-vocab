"""Build a Juz 14 QuranMorph index with Quran-attested number examples.

QuranMorph v1.0 (Akra, Hammouda, Jarrar, 2025), CC BY 4.0.
Qabas v1.1 is read locally to verify lemma IDs and singular headwords; no
modified Qabas dictionary records are exported. Number of Quranic tokens
comes from Quranic Arabic Corpus v0.4, not from dictionary headword number.
"""
import collections
import csv
import json
import re
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
quran_dir, qabas_dir, corpus_path = map(Path, sys.argv[1:4])

def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))

def location(row):
    return ":".join(row[key] for key in ("surah_number", "verse_number", "word_position"))

def normalized(word):
    # Equivalent Uthmani hamza spellings, pause signs and vowel marks.
    word = word.replace("ـٔ", "ء").replace("ٱ", "ا")
    return re.sub(r"[^ء-غف-ي]", "", word)

quran = rows(quran_dir / "quran-dataset.csv")
assert len(quran) == 77429
by_location = {location(row): row for row in quran}
assert len(by_location) == len(quran)
qabas = {row["lemma_id"]: row for row in rows(qabas_dir / "Qabas-dataset.csv")}
tags = {row["pos_ar"]: row["pos_en"] for row in rows(quran_dir / "tagset_translation.csv")}
juz = json.loads((root / "data/juz14/word-morphology.json").read_text(encoding="utf8"))

numbers = {}
for line in corpus_path.read_text(encoding="utf8").splitlines():
    match = re.match(r"^\((\d+:\d+:\d+):\d+\)\t[^\t]+\t(?:N|ADJ)\t(.*)$", line)
    if not match:
        continue
    flags = match[2].split("|")
    if "STEM" not in flags:
        continue
    number = next((flag[-1] for flag in flags if re.fullmatch(r"[MF][SDP]", flag)), None)
    if number:
        numbers[match[1]] = number

# Use the manually assigned lemma identifier, not an approximate root match.
examples = collections.defaultdict(lambda: collections.defaultdict(dict))
for key, row in by_location.items():
    if key in juz and normalized(juz[key]["arabic"]) != normalized(row["word"]):
        continue
    number = numbers.get(key)
    if not number or not row["qabas_lemma_id"]:
        continue
    stem = normalized(row["word"])
    if stem:
        examples[row["qabas_lemma_id"]][number].setdefault(stem, {"arabic": row["word"], "location": key})

result = {}
mismatches = []
missing = []
for key, original in juz.items():
    row = by_location.get(key)
    if not row or normalized(original["arabic"]) != normalized(row["word"]):
        mismatches.append(key)
        continue
    lemma_id = row["qabas_lemma_id"]
    entry = qabas.get(lemma_id)
    if not entry:
        missing.append(key)
    # Qabas is used only for verification of the unchanged QuranMorph lemma.
    # A headword can have spelling variants with numerical sense identifiers.
    spellings = [re.sub(r"\d+$", "", item.strip()) for item in entry["lemma"].split("|")] if entry else []
    lemma_verified = any(normalized(item) == normalized(row["qabas_lemma"]) for item in spellings)
    singular_verified = bool(entry and lemma_verified and entry["number"] == "مفرد" and original["tag"] in ("N", "ADJ"))
    forms = examples[lemma_id]
    result[key] = {
        "lemma": row["qabas_lemma"],
        "lemmaId": lemma_id,
        "pos": row["POS"],
        "posCode": " | ".join(tags.get(tag.strip(), tag.strip()) for tag in row["POS"].split("|")),
        "dictionaryVerified": bool(entry),
        "singularVerified": singular_verified,
        "number": numbers.get(key),
        "singular": list(forms["S"].values())[:2],
        "dual": list(forms["D"].values())[:2],
        "plural": list(forms["P"].values())[:3]
    }

out = root / "data/juz14/quranmorph.json"
out.write_text("{\n" + ",\n".join("  " + json.dumps(key) + ": " + json.dumps(value, ensure_ascii=False, separators=(",", ":")) for key, value in result.items()) + "\n}\n", encoding="utf8")
print(json.dumps({"matched": len(result), "unmatched": mismatches, "missingDictionary": missing,
                  "verifiedSingular": sum(row["singularVerified"] for row in result.values()),
                  "nominalWithNumber": sum(bool(row["number"]) for row in result.values())}))
