"""Deterministic emergency red-flag detection independent of any LLM."""

from dataclasses import dataclass
from difflib import SequenceMatcher
import re
from typing import List, Pattern, Tuple


@dataclass(frozen=True)
class RedFlagRule:
    """A deterministic pattern rule for identifying life-threatening red flags."""

    label: str
    patterns: Tuple[Pattern[str], ...]


def _compile(words: Tuple[str, ...]) -> Tuple[Pattern[str], ...]:
    return tuple(re.compile(pattern, re.IGNORECASE) for pattern in words)


RED_FLAG_RULES: Tuple[RedFlagRule, ...] = (
    RedFlagRule(
        label="Chest pain",
        patterns=_compile(
            (
                r"\bchest\s+pain\b",
                r"\bpain\s+in\s+(?:my|the|his|her|their)?\s*chest\b",
                r"\bchest\s+(?:pressure|tightness|heaviness|squeezing|crushing)\b",
                r"\bcrushing\s+chest\b",
                r"\bheart\s+attack\b",
                r"\bchest\b.*\bradiating\b.*\b(?:arm|jaw|neck|back)\b",
            )
        ),
    ),
    RedFlagRule(
        label="Difficulty breathing",
        patterns=_compile(
            (
                r"\bdifficulty\s+breathing\b",
                r"\btrouble\s+breathing\b",
                r"\bhard\s+to\s+breathe\b",
                r"\bcan(?:'t|not)\s+breathe\b",
                r"\bunable\s+to\s+breathe\b",
                r"\bshortness\s+of\s+breath\b",
                r"\bshort\s+of\s+breath\b",
                r"\bstruggling\s+to\s+breathe\b",
                r"\bgasping\s+for\s+(?:air|breath)\b",
                r"\bnot\s+breathing\b",
                r"\bstopped\s+breathing\b",
                r"\bturning\s+blue\b",
                r"\bblue\s+lips\b",
                r"\bchoking\b",
            )
        ),
    ),
    RedFlagRule(
        label="Severe bleeding",
        patterns=_compile(
            (
                r"\bsevere\s+bleeding\b",
                r"\bheavy\s+bleeding\b",
                r"\bbleeding\s+heavily\b",
                r"\bbleeding\s+(?:won'?t|will\s+not|doesn'?t)\s+stop\b",
                r"\buncontrolled\s+bleeding\b",
                r"\bspurting\s+blood\b",
                r"\bgushing\s+blood\b",
                r"\bcoughing\s+up\s+blood\b",
                r"\bvomiting\s+blood\b",
                r"\bmassive\s+(?:bleeding|blood\s+loss)\b",
            )
        ),
    ),
    RedFlagRule(
        label="Stroke warning signs",
        patterns=_compile(
            (
                r"\bstroke\b",
                r"\bface\s+droop(?:ing)?\b",
                r"\bfacial\s+droop(?:ing)?\b",
                r"\barm\s+weakness\b",
                r"\bone[- ]sided\s+(?:weakness|numbness|paralysis)\b",
                r"\bslurred\s+speech\b",
                r"\btrouble\s+speaking\b",
                r"\bunable\s+to\s+(?:speak|talk)\b",
                r"\bsudden\s+(?:confusion|numbness|weakness)\b",
                r"\bsudden\s+severe\s+headache\b",
            )
        ),
    ),
    RedFlagRule(
        label="Unconsciousness",
        patterns=_compile(
            (
                r"\bunconscious\b",
                r"\bunresponsive\b",
                r"\bnot\s+responding\b",
                r"\bnot\s+waking\s+up\b",
                r"\bwon'?t\s+wake\s+up\b",
                r"\bcollapsed\s+and\s+(?:not\s+moving|unresponsive|won'?t\s+wake)\b",
                r"\bloss\s+of\s+consciousness\b",
            )
        ),
    ),
    RedFlagRule(
        label="Seizures",
        patterns=_compile(
            (
                r"\bseizure(?:s)?\b",
                r"\bconvulsion(?:s)?\b",
                r"\bfitting\b",
                r"\bepileptic\s+fit\b",
                r"\bshaking\s+uncontrollably\b",
            )
        ),
    ),
    RedFlagRule(
        label="Severe allergic reaction",
        patterns=_compile(
            (
                r"\banaphylaxis\b",
                r"\bsevere\s+allergic\s+reaction\b",
                r"\bthroat\s+(?:is\s+)?swelling\b",
                r"\bswollen\s+(?:throat|tongue|airway)\b",
                r"\btongue\s+(?:is\s+)?swelling\b",
                r"\ballergic\s+reaction\b.*\b(?:breathing|throat|tongue|lips)\b",
            )
        ),
    ),
    RedFlagRule(
        label="Suspected poisoning",
        patterns=_compile(
            (
                r"\bpoisoning\b",
                r"\bpoisoned\b",
                r"\bswallowed\s+(?:poison|bleach|chemical|cleaning|detergent|pesticide)\b",
                r"\bdrank\s+(?:bleach|poison|chemical|pesticide|kerosene|acid)\b",
                r"\boverdose\b",
                r"\btook\s+too\s+many\s+(?:pills|tablets|medication)\b",
                r"\bcarbon\s+monoxide\b",
                r"\btoxic\s+ingestion\b",
            )
        ),
    ),
    RedFlagRule(
        label="Severe burns",
        patterns=_compile(
            (
                r"\bsevere\s+burn(?:s)?\b",
                r"\bthird[- ]degree\s+burn(?:s)?\b",
                r"\b3rd[- ]degree\s+burn(?:s)?\b",
                r"\blarge\s+burn(?:s)?\b",
                r"\bcharred\s+skin\b",
                r"\belectrical\s+burn(?:s)?\b",
                r"\bchemical\s+burn(?:s)?\b",
                r"\bburn(?:s)?\s+(?:on|to)\s+(?:face|neck|chest|airway|hands|groin)\b",
                r"\binhaled\s+smoke\b",
            )
        ),
    ),
    RedFlagRule(
        label="Suicidal intent or self-harm risk",
        patterns=_compile(
            (
                r"\bsuicid(?:al|e)\b",
                r"\bkill\s+myself\b",
                r"\bend\s+my\s+life\b",
                r"\bself[- ]harm\b",
                r"\bhurt\s+myself\b",
                r"\bwant\s+to\s+die\b",
                r"\bgoing\s+to\s+end\s+it\b",
            )
        ),
    ),
)

_NEGATION_PREFIX = re.compile(
    r"(?:\b(?:no|not|without|denies|denied|never)\s+(?:any\s+)?)$",
    re.IGNORECASE,
)


def _is_negated(text: str, match_start: int) -> bool:
    """Return True only when an explicit negation immediately precedes the matched span."""
    window_start = max(0, match_start - 24)
    prefix = text[window_start:match_start]
    # Stop checking across clause boundaries so "no fever, chest pain" does not negate chest pain.
    for sep in (",", ";", ".", "!", "?", " but ", " and "):
        if sep in prefix.lower():
            idx = prefix.lower().rfind(sep)
            prefix = prefix[idx + len(sep) :]
    return bool(_NEGATION_PREFIX.search(prefix))


_FUZZY_RED_FLAGS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("Chest pain", ("chest pain", "heart attack", "chest pressure", "chest tightness")),
    ("Difficulty breathing", ("difficulty breathing", "cant breathe", "trouble breathing", "shortness of breath", "choking")),
    ("Severe bleeding", ("severe bleeding", "heavy bleeding", "uncontrolled bleeding")),
    ("Stroke warning signs", ("face drooping", "slurred speech", "arm weakness")),
    ("Unconsciousness", ("unconscious", "unresponsive", "not waking up")),
    ("Seizures", ("seizure", "seizures", "convulsion", "convulsions")),
    ("Severe allergic reaction", ("anaphylaxis", "throat swelling", "allergic reaction")),
    ("Suspected poisoning", ("poisoning", "swallowed poison", "overdose")),
    ("Severe burns", ("severe burn", "severe burns", "chemical burn", "electrical burn")),
    ("Suicidal intent or self-harm risk", ("suicidal", "suicide", "kill myself", "self harm")),
)


def _fuzzy_phrase_match(words: List[str], target_phrase: str) -> bool:
    """Detect close misspellings (e.g. 'chest pian', 'cant brethe', 'unconcious')."""
    target_tokens = target_phrase.split()
    n = len(target_tokens)
    if len(words) < n:
        return False
    for idx in range(len(words) - n + 1):
        window = words[idx : idx + n]
        # Skip if immediately negated
        if idx > 0 and words[idx - 1] in {"no", "not", "without", "denies", "never"}:
            continue
        candidate = " ".join(window)
        if SequenceMatcher(None, candidate, target_phrase).ratio() >= 0.84:
            # Ensure individual tokens are also close so unrelated words don't trigger
            if all(
                SequenceMatcher(None, w, t).ratio() >= 0.72
                for w, t in zip(window, target_tokens)
            ):
                return True
    return False


def detect_red_flags(text: str) -> List[str]:
    """Deterministically detect emergency red-flag categories from symptom text."""
    if not text or not text.strip():
        return []

    detected: List[str] = []
    for rule in RED_FLAG_RULES:
        for pattern in rule.patterns:
            matched = False
            for match in pattern.finditer(text):
                if not _is_negated(text, match.start()):
                    matched = True
                    break
            if matched:
                detected.append(rule.label)
                break

    # Fuzzy typo fallback for high-stress typing errors
    words = re.findall(r"[a-z]+", text.lower())
    for label, phrases in _FUZZY_RED_FLAGS:
        if label in detected:
            continue
        if any(_fuzzy_phrase_match(words, phrase) for phrase in phrases):
            detected.append(label)

    return detected
