"""Build the Vietnamese gloss / HSK intersection from two downloaded source files."""
import argparse
import gzip
import hashlib
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("wiktionary", type=Path)
parser.add_argument("hsk", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
hsk = json.loads(args.hsk.read_text(encoding="utf-8-sig"))
by_spelling = {}
for entry in hsk:
    readings = {form["i"]["y"].strip() for form in entry["f"] if form.get("i", {}).get("y")}
    levels = sorted(int(level[1:]) for level in entry["l"] if re.fullmatch(r"o[1-6]", level))
    if len(readings) != 1 or not levels:
        continue
    traditional = entry["f"][0]["t"]
    row = dict(word=entry["s"], traditional=traditional, pinyin=readings.pop(), hsk=levels[0], senses=[])
    for spelling in {row["word"], traditional}:
        by_spelling.setdefault(spelling, []).append(row)

with gzip.open(args.wiktionary, "rt", encoding="utf-8") as source:
    for line in source:
        entry = json.loads(line)
        if entry.get("lang_code") not in {"zh", "cmn"}:
            continue
        matches = by_spelling.get(entry["word"], [])
        if len(matches) != 1:
            continue
        row = matches[0]
        for sense in entry.get("senses", []):
            glosses = sense.get("glosses", [])
            if not glosses or sense.get("form_of") or sense.get("alt_of"):
                continue
            gloss = glosses[-1].strip()
            if not 2 <= len(gloss) <= 240 or re.search("giản thể|phồn thể|bính âm|phiên âm của|cách phát âm|đọc là|chữ này|dạng của|hình thức của|hán việt|hán-việt|^xem |^☞", gloss, re.I):
                continue
            if not re.search("[a-zA-ZÀ-ỹ]", gloss) or re.search(r"[㐀-鿿]", gloss):
                continue
            if any(s["translation"].casefold() == gloss.casefold() for s in row["senses"]):
                continue
            detail = dict(translation=gloss, pos=entry.get("pos", ""), page=entry["word"])
            for example in sense.get("examples", []):
                if example.get("text") and len(example["text"]) <= 500 and row["word"] in example["text"]:
                    detail["example"] = example["text"]
                    if example.get("translation"):
                        detail["exampleTranslation"] = example["translation"]
                    break
            row["senses"].append(detail)

# Initial release covers reviewed headword/gloss matches. Omit atypical primary
# senses, erroneous source glosses and regional entries outside beginner scope.
excluded = {"城堡", "手机", "寒暄", "快", "我们", "服务员", "家具", "照耀"}
words = {r["word"]:  r for rows in by_spelling.values() for r in rows if r["senses"] and r["word"] not in excluded}
release = {"sourceSha256": hashlib.sha256(args.wiktionary.read_bytes()).hexdigest(),
           "hskSha256": hashlib.sha256(args.hsk.read_bytes()).hexdigest(),
           "words": sorted(words.values(), key=lambda r: (r["hsk"], r["word"]))}
args.destination.parent.mkdir(parents=True, exist_ok=True)
args.destination.write_text(json.dumps(release, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("Selected", len(words), "unique headwords with unambiguous readings.")
