"""Language cues for the frozen English MNLI model. Never alters verification."""
import json
from pathlib import Path
import re
import unicodedata

RULES = {k: re.compile(v) for k, v in json.loads(
    Path(__file__).with_name('text_rules.json').read_text(encoding='utf8')).items()}


def review(raw, probabilities):
    text = unicodedata.normalize("NFC", raw).lower().strip()
    text = re.sub(r"^flood report\.\s*", "", text)
    clauses = re.split(RULES["contrast"], text)
    last = next((s.strip() for s in reversed(clauses) if s and s.strip()), text)
    if RULES["active"].search(last) and not RULES["uncertain"].search(last):
        target = 0
    elif RULES["unrelated"].search(last):
        target = 2
    elif RULES["uncertain"].search(last):
        target = 1
    elif RULES["positive"].search(last):
        target = 0
    elif RULES["weather"].search(last):
        target = 1
    else:
        if len(last.split()) < 4 and last.isascii():
            return probabilities
        target = 2
        # A weak background prior for messages with no known hazard cues.
        return [0.65 * float(p) + (0.35 if i == target else 0) for i, p in enumerate(probabilities)]
    return [0.40 * float(p) + (0.60 if i == target else 0) for i, p in enumerate(probabilities)]
