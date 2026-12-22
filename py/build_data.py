#!/usr/bin/env python3
"""Build and validate the bilingual data bundle used by the LCEP website.

The JSON files in py/data are the source of truth. This script checks them and
writes js/script-data.js so the site can run from disk without fetch requests.

Usage:
    python py/build_data.py
    python py/build_data.py --check

မှတ်ချက် — py/data ထဲရှိ JSON ဖိုင်များသည် အချက်အလက်၏ အရင်းအမြစ်ဖြစ်သည်။
ဤစာရင်းအင်းစစ်ဆေးပြီး js/script-data.js ကို ဖန်တီးပေးသည်။
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "py" / "data"
OUT_FILE = ROOT / "js" / "script-data.js"

DATA_FILES = (
    "taxonomy.json",
    "entries.json",
    "syllables.json",
    "rakhine.json",
    "quiz.json",
)

CATEGORY_ORDER = ("consonant", "vowel", "sign", "numeral")
CATEGORY_COUNTS = {"consonant": 33, "vowel": 19, "sign": 10, "numeral": 10}

EXPECTED_GLYPHS = {
    "consonant": list("ကခဂဃငစဆဇဈညဋဌဍဎဏတထဒဓနပဖဗဘမယရလဝသဟဠအ"),
    "vowel": [
        "◌ာ", "◌ိ", "◌ီ", "◌ု", "◌ူ", "◌ေ", "◌ဲ",
        "◌ော", "◌ော်", "◌ို", "◌့", "◌း",
        "ဣ", "ဤ", "ဥ", "ဦ", "ဧ", "ဩ", "ဪ",
    ],
    "sign": ["◌ျ", "◌ြ", "◌ွ", "◌ှ", "◌္လ", "်", "ံ", "င်္", "၊", "။"],
    "numeral": ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"],
}

EXPECTED_SUFFIX_CODEPOINTS = {
    "inherent": [],
    "aa-low": [0x102C],
    "aa-high": [0x102C, 0x1038],
    "e-low": [0x1031],
    "e-high": [0x1031, 0x1038],
    "short-e-high": [0x1032],
    "short-e-creaky": [0x1032, 0x1037],
    "i-creaky": [0x102D],
    "i-high": [0x102E, 0x1038],
    "u-creaky": [0x102F],
    "u-high": [0x1030, 0x1038],
    "o-low": [0x102D, 0x102F],
    "o-high": [0x102D, 0x102F, 0x1038],
    "aw-low": [0x1031, 0x102C, 0x103A],
    "aw-high": [0x1031, 0x102C],
    "aw-creaky": [0x1031, 0x102C, 0x1037],
}

EXPECTED_BASES = ["က", "ခ", "စ", "တ", "န", "ပ", "မ", "ယ", "လ", "ဝ", "အ"]

ENTRY_REQUIRED_FIELDS = (
    "id", "category", "group", "order", "glyph", "name_my", "name_roman", "sound_en",
)
ENTRY_OPTIONAL_FIELDS = (
    "ipa", "note_en", "note_my", "example_my", "example_en", "tag_en", "tag_my",
)
MYANMAR_PAIR_FIELDS = (
    ("note_en", "note_my", "note"),
    ("example_en", "example_my", "example"),
    ("tag_en", "tag_my", "tag"),
)
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
GROUP_ID_RE = re.compile(r"^[a-z0-9]+(?:[_-][a-z0-9]+)*$")
CJK_RE = re.compile(
    r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]"
    r"|[\U00020000-\U0002a6df\U0002a700-\U0002ebef\U00030000-\U000323af]"
)


class DataError(ValueError):
    """Raised when the content bundle fails validation."""


def has_cjk(text: str) -> bool:
    return bool(CJK_RE.search(text))


def has_myanmar(text: str) -> bool:
    return any(0x1000 <= ord(ch) <= 0x109F or 0xAA60 <= ord(ch) <= 0xAA7F for ch in text)


def is_nonempty_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def is_sequence_of_strings(value: Any) -> bool:
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def read_json(name: str) -> Any:
    path = DATA_DIR / name
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise DataError(f"Missing data file: {path}") from exc
    except json.JSONDecodeError as exc:
        raise DataError(f"Invalid JSON in {path}: {exc}") from exc


def load_sources() -> dict[str, Any]:
    return {name.removesuffix(".json"): read_json(name) for name in DATA_FILES}


def _check_bilingual_pair(container: dict[str, Any], en_key: str, my_key: str, label: str, problems: list[str]) -> None:
    en_value = container.get(en_key, "")
    my_value = container.get(my_key, "")
    if not isinstance(en_value, str) or not isinstance(my_value, str):
        problems.append(f"{label}: {en_key} and {my_key} must be strings")
        return
    if bool(en_value.strip()) != bool(my_value.strip()):
        problems.append(f"{label}: {en_key} and {my_key} must both be present or both be empty")
    if en_value.strip() and has_cjk(en_value):
        problems.append(f"{label}: {en_key} contains CJK characters")
    if my_value.strip():
        if not has_myanmar(my_value):
            problems.append(f"{label}: {my_key} must contain Myanmar script")
        if has_cjk(my_value):
            problems.append(f"{label}: {my_key} contains CJK characters")


def validate_taxonomy(taxonomy: Any, problems: list[str]) -> set[str]:
    if not isinstance(taxonomy, dict):
        problems.append("taxonomy: root must be an object")
        return set()
    categories = taxonomy.get("categories")
    groups = taxonomy.get("groups")
    if not isinstance(categories, list) or not isinstance(groups, dict):
        problems.append("taxonomy: categories must be a list and groups must be an object")
        return set()

    seen_ids: list[str] = []
    for category in categories:
        if not isinstance(category, dict):
            problems.append("taxonomy: each category must be an object")
            continue
        for field in ("id", "label_en", "label_my", "description_en", "description_my"):
            if not is_nonempty_text(category.get(field)):
                problems.append(f"taxonomy: category is missing {field}")
        if isinstance(category.get("id"), str):
            seen_ids.append(category["id"])
        _check_bilingual_pair(category, "label_en", "label_my", "taxonomy category", problems)
        _check_bilingual_pair(category, "description_en", "description_my", "taxonomy category", problems)

    if tuple(seen_ids) != CATEGORY_ORDER:
        problems.append(f"taxonomy: category order must be {list(CATEGORY_ORDER)}")

    for group_id, label in groups.items():
        if not isinstance(group_id, str) or not GROUP_ID_RE.match(group_id):
            problems.append(f"taxonomy: invalid group id {group_id!r}")
        if not isinstance(label, dict):
            problems.append(f"taxonomy: group {group_id!r} must be an object with labels")
            continue
        for field in ("label_en", "label_my"):
            if not is_nonempty_text(label.get(field)):
                problems.append(f"taxonomy: group {group_id!r} is missing {field}")
        _check_bilingual_pair(label, "label_en", "label_my", f"taxonomy group {group_id}", problems)

    return set(groups)


def validate_entries(entries: Any, group_ids: set[str], problems: list[str]) -> None:
    if not isinstance(entries, list):
        problems.append("entries: root must be a list")
        return
    if len(entries) != sum(CATEGORY_COUNTS.values()):
        problems.append(
            f"entries: expected {sum(CATEGORY_COUNTS.values())} rows, found {len(entries)}"
        )

    ids: set[str] = set()
    by_category: dict[str, list[dict[str, Any]]] = {key: [] for key in CATEGORY_ORDER}
    for index, entry in enumerate(entries, start=1):
        label = f"entry #{index}"
        if not isinstance(entry, dict):
            problems.append(f"{label}: must be an object")
            continue
        for field in ENTRY_REQUIRED_FIELDS:
            if field not in entry:
                problems.append(f"{label}: missing required field {field}")
        for field in ENTRY_OPTIONAL_FIELDS:
            if not isinstance(entry.get(field, ""), str):
                problems.append(f"{label}: {field} must be a string")

        entry_id = entry.get("id")
        if not isinstance(entry_id, str) or not SLUG_RE.match(entry_id):
            problems.append(f"{label}: id must be a lowercase slug")
        elif entry_id in ids:
            problems.append(f"entries: duplicate id {entry_id!r}")
        else:
            ids.add(entry_id)
            label = f"entry {entry_id!r}"

        category = entry.get("category")
        if category not in CATEGORY_COUNTS:
            problems.append(f"{label}: unknown category {category!r}")
            continue
        by_category[category].append(entry)

        group = entry.get("group")
        if not isinstance(group, str) or group not in group_ids:
            problems.append(f"{label}: unknown group {group!r}")
        elif not GROUP_ID_RE.match(group):
            problems.append(f"{label}: group id must be a lowercase id")

        if not isinstance(entry.get("order"), int) or isinstance(entry.get("order"), bool):
            problems.append(f"{label}: order must be an integer")

        for field in ("glyph", "name_my", "name_roman", "sound_en"):
            if not is_nonempty_text(entry.get(field)):
                problems.append(f"{label}: {field} must be non-empty text")
        if isinstance(entry.get("glyph"), str) and not has_myanmar(entry["glyph"]):
            problems.append(f"{label}: glyph must contain Myanmar script")
        if isinstance(entry.get("name_my"), str) and not has_myanmar(entry["name_my"]):
            problems.append(f"{label}: name_my must contain Myanmar script")

        for en_key, my_key, kind in MYANMAR_PAIR_FIELDS:
            _check_bilingual_pair(entry, en_key, my_key, label, problems)
            if kind == "example" and entry.get("example_my") and not has_myanmar(entry["example_my"]):
                problems.append(f"{label}: example_my must contain Myanmar script")

        if category == "consonant" and not is_nonempty_text(entry.get("ipa")):
            problems.append(f"{label}: consonants need an IPA value")
        if category == "vowel" and group != "tone" and not is_nonempty_text(entry.get("ipa")):
            problems.append(f"{label}: vowel entries need an IPA value unless they are tone marks")
        if category in ("consonant", "vowel", "sign") and group in ("tone", "medial", "final", "punctuation", "dependent", "independent") and not is_nonempty_text(entry.get("sound_en")):
            problems.append(f"{label}: sound_en must be non-empty")

        for field, value in entry.items():
            if isinstance(value, str) and has_cjk(value):
                problems.append(f"{label}: {field} contains CJK characters")

    for category, expected_glyphs in EXPECTED_GLYPHS.items():
        rows = by_category[category]
        if len(rows) != CATEGORY_COUNTS[category]:
            problems.append(
                f"entries: {category} expected {CATEGORY_COUNTS[category]} rows, found {len(rows)}"
            )
        orders = [row.get("order") for row in rows if isinstance(row.get("order"), int)]
        if orders != list(range(1, len(rows) + 1)):
            problems.append(f"entries: {category} order values must run 1..{len(rows)}")
        glyphs = [row.get("glyph") for row in rows]
        if glyphs != expected_glyphs:
            problems.append(
                f"entries: {category} glyphs or order differ from the expected curated sequence"
            )
        if len(set(glyphs)) != len(glyphs):
            problems.append(f"entries: duplicate glyphs inside {category}")


def validate_syllables(syllables: Any, problems: list[str]) -> None:
    if not isinstance(syllables, dict):
        problems.append("syllables: root must be an object")
        return
    bases = syllables.get("bases")
    patterns = syllables.get("patterns")
    defaults = syllables.get("defaults")
    if not isinstance(bases, list) or not isinstance(patterns, list) or not isinstance(defaults, dict):
        problems.append("syllables: bases/patterns must be lists and defaults must be an object")
        return

    base_glyphs = [base.get("glyph") for base in bases if isinstance(base, dict)]
    if base_glyphs != EXPECTED_BASES:
        problems.append(f"syllables: base consonants must be {EXPECTED_BASES}")
    for base in bases:
        if not isinstance(base, dict):
            problems.append("syllables: each base must be an object")
            continue
        glyph = base.get("glyph", "")
        if not isinstance(glyph, str) or len(glyph) != 1 or not has_myanmar(glyph):
            problems.append(f"syllables: invalid base glyph {glyph!r}")
        for field in ("name_roman", "onset_roman", "onset_ipa"):
            if not isinstance(base.get(field), str):
                problems.append(f"syllables: base {glyph!r} is missing {field}")

    expected_pattern_ids = list(EXPECTED_SUFFIX_CODEPOINTS)
    pattern_ids = [pattern.get("id") for pattern in patterns if isinstance(pattern, dict)]
    if pattern_ids != expected_pattern_ids:
        problems.append(
            f"syllables: pattern ids must be in this order: {expected_pattern_ids}"
        )

    for pattern in patterns:
        if not isinstance(pattern, dict):
            problems.append("syllables: each pattern must be an object")
            continue
        pattern_id = pattern.get("id")
        label = f"syllables pattern {pattern_id!r}"
        suffix = pattern.get("suffix")
        expected_codepoints = EXPECTED_SUFFIX_CODEPOINTS.get(pattern_id)
        if expected_codepoints is None:
            problems.append(f"{label}: unknown pattern id")
        elif not isinstance(suffix, str) or [ord(ch) for ch in suffix] != expected_codepoints:
            problems.append(
                f"{label}: suffix must use the curated Unicode order {expected_codepoints}"
            )
        for field in ("label_en", "label_my", "rhyme_roman", "rhyme_ipa", "signs_en", "signs_my"):
            if not is_nonempty_text(pattern.get(field)):
                problems.append(f"{label}: {field} must be non-empty text")
        _check_bilingual_pair(pattern, "label_en", "label_my", label, problems)
        _check_bilingual_pair(pattern, "signs_en", "signs_my", label, problems)
        parts = pattern.get("parts")
        if not isinstance(parts, list):
            problems.append(f"{label}: parts must be a list")
            continue
        if pattern_id == "inherent" and parts:
            problems.append(f"{label}: the inherent pattern should not list sign parts")
        if pattern_id != "inherent" and not parts:
            problems.append(f"{label}: a written vowel or tone pattern needs sign parts")
        for part_index, part in enumerate(parts, start=1):
            if not isinstance(part, dict):
                problems.append(f"{label}: part #{part_index} must be an object")
                continue
            for field in ("glyph", "role", "label_en", "label_my"):
                if not is_nonempty_text(part.get(field)):
                    problems.append(f"{label}: part #{part_index} is missing {field}")
            if isinstance(part.get("glyph"), str) and not has_myanmar(part["glyph"]):
                problems.append(f"{label}: part #{part_index} glyph needs Myanmar script")
            if part.get("role") not in ("vowel", "tone", "final"):
                problems.append(f"{label}: part #{part_index} has an unknown role")
            _check_bilingual_pair(part, "label_en", "label_my", f"{label} part #{part_index}", problems)
        for field, value in pattern.items():
            if isinstance(value, str) and has_cjk(value):
                problems.append(f"{label}: {field} contains CJK characters")

    default_base = defaults.get("base")
    default_pattern = defaults.get("pattern")
    if default_base not in base_glyphs:
        problems.append("syllables: defaults.base must name an existing base glyph")
    if default_pattern not in pattern_ids:
        problems.append("syllables: defaults.pattern must name an existing pattern id")


def validate_rakhine(rakhine: Any, problems: list[str]) -> None:
    if not isinstance(rakhine, dict):
        problems.append("rakhine: root must be an object")
        return
    sound_switch = rakhine.get("soundSwitch")
    lexical = rakhine.get("lexical")
    if not isinstance(sound_switch, dict) or not isinstance(sound_switch.get("words"), list):
        problems.append("rakhine: soundSwitch.words must be a list")
        sound_words = []
    else:
        sound_words = sound_switch["words"]
    if not isinstance(lexical, list):
        problems.append("rakhine: lexical must be a list")
        lexical = []

    if len(sound_words) < 3:
        problems.append("rakhine: at least three sound-switch words are required")
    ids: set[str] = set()
    for word in sound_words:
        if not isinstance(word, dict):
            problems.append("rakhine soundSwitch: each word must be an object")
            continue
        word_id = word.get("id")
        label = f"rakhine soundSwitch word {word_id!r}"
        if not isinstance(word_id, str) or not SLUG_RE.match(word_id) or word_id in ids:
            problems.append(f"{label}: id must be a unique lowercase slug")
        else:
            ids.add(word_id)
        if not isinstance(word.get("glyph"), str) or not has_myanmar(word["glyph"]):
            problems.append(f"{label}: glyph must contain Myanmar script")
        for field in ("en", "my"):
            if not is_nonempty_text(word.get(field)):
                problems.append(f"{label}: {field} must be non-empty text")
        for voice in ("standard", "rakhine"):
            reading = word.get(voice)
            if not isinstance(reading, dict):
                problems.append(f"{label}: {voice} must be an object with roman and ipa")
                continue
            for field in ("roman", "ipa"):
                if not is_nonempty_text(reading.get(field)):
                    problems.append(f"{label}: {voice}.{field} must be non-empty text")
        _check_bilingual_pair(word, "note_en", "note_my", label, problems)
        for field, value in word.items():
            if isinstance(value, str) and has_cjk(value):
                problems.append(f"{label}: {field} contains CJK characters")

    if len(lexical) < 1:
        problems.append("rakhine: lexical table needs at least one row")
    lexical_ids: set[str] = set()
    for row in lexical:
        if not isinstance(row, dict):
            problems.append("rakhine lexical: each row must be an object")
            continue
        row_id = row.get("id")
        label = f"rakhine lexical row {row_id!r}"
        if not isinstance(row_id, str) or not SLUG_RE.match(row_id) or row_id in lexical_ids:
            problems.append(f"{label}: id must be a unique lowercase slug")
        else:
            lexical_ids.add(row_id)
        for field in ("en", "meaning_my", "standard", "rakhine"):
            if not is_nonempty_text(row.get(field)):
                problems.append(f"{label}: {field} must be non-empty text")
        for field in ("meaning_my", "standard", "rakhine"):
            if isinstance(row.get(field), str) and not has_myanmar(row[field]):
                problems.append(f"{label}: {field} must contain Myanmar script")
        _check_bilingual_pair(row, "note_en", "note_my", label, problems)
        for field, value in row.items():
            if isinstance(value, str) and has_cjk(value):
                problems.append(f"{label}: {field} contains CJK characters")


def validate_quiz(quiz: Any, problems: list[str]) -> None:
    if not isinstance(quiz, dict):
        problems.append("quiz: root must be an object")
        return
    groups = quiz.get("groups")
    questions = quiz.get("questions")
    round_size = quiz.get("round_size")
    if not isinstance(groups, list) or not isinstance(questions, list):
        problems.append("quiz: groups and questions must be lists")
        return
    if not isinstance(round_size, int) or isinstance(round_size, bool) or round_size < 1:
        problems.append("quiz: round_size must be a positive integer")
        return
    if round_size != len(groups):
        problems.append("quiz: round_size must equal the number of question groups")
    group_ids: set[str] = set()
    for group in groups:
        if not isinstance(group, dict):
            problems.append("quiz: each group must be an object")
            continue
        group_id = group.get("id")
        if not isinstance(group_id, str) or not SLUG_RE.match(group_id) or group_id in group_ids:
            problems.append(f"quiz: invalid or duplicate group id {group_id!r}")
        else:
            group_ids.add(group_id)
        _check_bilingual_pair(group, "label_en", "label_my", f"quiz group {group_id!r}", problems)

    question_ids: set[str] = set()
    per_group: dict[str, int] = {group_id: 0 for group_id in group_ids}
    for question in questions:
        if not isinstance(question, dict):
            problems.append("quiz: each question must be an object")
            continue
        question_id = question.get("id")
        label = f"quiz question {question_id!r}"
        if not isinstance(question_id, str) or not SLUG_RE.match(question_id) or question_id in question_ids:
            problems.append(f"{label}: id must be a unique lowercase slug")
        else:
            question_ids.add(question_id)
        group_id = question.get("group")
        if group_id not in group_ids:
            problems.append(f"{label}: unknown group {group_id!r}")
        else:
            per_group[group_id] += 1
        _check_bilingual_pair(question, "prompt_en", "prompt_my", label, problems)
        _check_bilingual_pair(question, "explain_en", "explain_my", label, problems)
        if "prompt_glyph" in question:
            if not isinstance(question["prompt_glyph"], str) or not has_myanmar(question["prompt_glyph"]):
                problems.append(f"{label}: prompt_glyph must contain Myanmar script")
        options = question.get("options")
        answer = question.get("answer")
        if not isinstance(options, list) or len(options) < 2:
            problems.append(f"{label}: options must be a list of at least two choices")
            continue
        if not isinstance(answer, int) or isinstance(answer, bool) or not 0 <= answer < len(options):
            problems.append(f"{label}: answer must be a valid option index")
        seen_options: set[str] = set()
        for option_index, option in enumerate(options, start=1):
            if not isinstance(option, dict):
                problems.append(f"{label}: option #{option_index} must be an object")
                continue
            has_glyph = "glyph" in option
            has_text = "text_en" in option or "text_my" in option
            if has_glyph == has_text:
                problems.append(
                    f"{label}: option #{option_index} must use either glyph or bilingual text, not both"
                )
            if has_glyph:
                if not isinstance(option["glyph"], str) or not has_myanmar(option["glyph"]):
                    problems.append(f"{label}: option #{option_index} glyph needs Myanmar script")
                signature = f"glyph:{option['glyph']}"
            else:
                _check_bilingual_pair(option, "text_en", "text_my", f"{label} option #{option_index}", problems)
                signature = f"text:{option.get('text_en', '')}"
            if signature in seen_options:
                problems.append(f"{label}: duplicate option content")
            seen_options.add(signature)
        for field, value in question.items():
            if isinstance(value, str) and has_cjk(value):
                problems.append(f"{label}: {field} contains CJK characters")

    for group_id, count in per_group.items():
        if count < 1:
            problems.append(f"quiz: group {group_id!r} needs at least one question")


def load_and_validate() -> tuple[dict[str, Any], dict[str, Any]]:
    sources = load_sources()
    problems: list[str] = []
    group_ids = validate_taxonomy(sources["taxonomy"], problems)
    validate_entries(sources["entries"], group_ids, problems)
    validate_syllables(sources["syllables"], problems)
    validate_rakhine(sources["rakhine"], problems)
    validate_quiz(sources["quiz"], problems)
    if problems:
        formatted = "\n".join(f"  - {problem}" for problem in problems)
        raise DataError(
            "Data validation failed / အချက်အလက် စစ်ဆေးမှု မအောင်မြင်ပါ:\n" + formatted
        )
    return sources, {}


def build_payload(sources: dict[str, Any]) -> dict[str, Any]:
    taxonomy = sources["taxonomy"]
    entries = sources["entries"]
    counts = {
        category: sum(1 for entry in entries if entry["category"] == category)
        for category in CATEGORY_ORDER
    }
    categories = []
    for category in taxonomy["categories"]:
        categories.append({
            **category,
            "entry_count": counts[category["id"]],
        })

    entry_fields = (
        "id", "category", "group", "order", "glyph", "name_my", "name_roman",
        "sound_en", "ipa", "note_en", "note_my", "example_my", "example_en",
        "tag_en", "tag_my",
    )
    normalized_entries = [
        {field: entry.get(field, "") for field in entry_fields}
        for entry in entries
    ]

    return {
        "meta": {
            "project": "LCEP",
            "schema_version": 1,
            "generator": "py/build_data.py",
            "entry_count": len(normalized_entries),
            "counts": counts,
        },
        "categories": categories,
        "groups": taxonomy["groups"],
        "entries": normalized_entries,
        "syllables": sources["syllables"],
        "rakhine": sources["rakhine"],
        "quiz": sources["quiz"],
    }


def render_js(payload: dict[str, Any]) -> str:
    header = (
        "/* Generated by py/build_data.py — do not edit by hand.\n"
        "   Run `python py/build_data.py` after changing files in py/data. */\n"
    )
    return header + "window.LCEP_DATA = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate and build the LCEP data bundle.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate data and check that js/script-data.js is up to date without writing.",
    )
    args = parser.parse_args(argv)

    try:
        sources, _ = load_and_validate()
        payload = build_payload(sources)
        rendered = render_js(payload)
    except DataError as exc:
        print(str(exc), file=sys.stderr)
        return 1

    if args.check:
        if not OUT_FILE.exists():
            print(
                f"Missing generated bundle: {OUT_FILE}\n"
                "ဖန်တီးထားသော ဖိုင်မရှိပါ။ `python py/build_data.py` ကို သုံးပါ။",
                file=sys.stderr,
            )
            return 1
        current = OUT_FILE.read_text(encoding="utf-8")
        if current != rendered:
            print(
                "js/script-data.js is out of date. Run `python py/build_data.py`.\n"
                "js/script-data.js သည် နောက်ဆုံးအခြေအနေမဟုတ်ပါ။ `python py/build_data.py` ကို သုံးပါ။",
                file=sys.stderr,
            )
            return 1
        print(
            f"Data OK: {payload['meta']['entry_count']} entries"
            f" / အချက်အလက် စစ်ဆေးပြီးပါပြီ — {payload['meta']['entry_count']} ခု။"
        )
        return 0

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(rendered, encoding="utf-8", newline="\n")
    print(
        f"Wrote {OUT_FILE.relative_to(ROOT)}: {payload['meta']['entry_count']} entries"
        " / ဖိုင်ဖန်တီးပြီးပါပြီ။"
    )
    print(
        "Categories: " + ", ".join(f"{key}={value}" for key, value in payload["meta"]["counts"].items())
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
