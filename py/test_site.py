#!/usr/bin/env python3
"""Tests for the LCEP content bundle and static site.

Run from the project root:
    python -m unittest discover -s py -p "test_*.py"
"""

from __future__ import annotations

import re
import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_data  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
TEXT_EXTENSIONS = {
    ".css", ".html", ".js", ".json", ".md", ".py", ".svg", ".txt", ".yml", ".yaml",
}
TEXT_FILENAMES = {"LICENSE", ".gitignore"}
BINARY_EXTENSIONS = {
    ".ttf", ".woff", ".woff2", ".otf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico",
}


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: set[str] = set()
        self.anchors: list[str] = []
        self.references: list[tuple[str, str]] = []
        self.tags: list[tuple[str, dict[str, str]]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key: value or "" for key, value in attrs}
        self.tags.append((tag, values))
        if "id" in values and values["id"]:
            self.ids.add(values["id"])
        anchor = values.get("href", "")
        if anchor.startswith("#") and anchor != "#":
            self.anchors.append(anchor[1:])
        for attribute in ("href", "src"):
            reference = values.get(attribute, "")
            if reference and not reference.startswith(("#", "http://", "https://", "mailto:", "data:")):
                self.references.append((tag, reference))


class SiteContentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.sources, _ = build_data.load_and_validate()
        cls.payload = build_data.build_payload(cls.sources)
        cls.entries = cls.payload["entries"]

    def test_categories_and_glyph_sequences(self) -> None:
        self.assertEqual(self.payload["meta"]["counts"], build_data.CATEGORY_COUNTS)
        for category, expected in build_data.EXPECTED_GLYPHS.items():
            rows = [entry for entry in self.entries if entry["category"] == category]
            self.assertEqual([row["glyph"] for row in rows], expected, category)
            self.assertEqual([row["order"] for row in rows], list(range(1, len(rows) + 1)), category)

    def test_entries_use_curated_groups_and_have_bilingual_notes(self) -> None:
        groups = set(self.payload["groups"])
        for entry in self.entries:
            self.assertIn(entry["group"], groups, entry["id"])
            for field in ("glyph", "name_my", "name_roman", "sound_en"):
                self.assertTrue(entry[field].strip(), f"{entry['id']} missing {field}")
            for en_key, my_key in (("note_en", "note_my"), ("example_en", "example_my"), ("tag_en", "tag_my")):
                self.assertEqual(
                    bool(entry[en_key].strip()),
                    bool(entry[my_key].strip()),
                    f"{entry['id']} has a half-complete {en_key}/{my_key} pair",
                )
            if entry["note_my"]:
                self.assertTrue(build_data.has_myanmar(entry["note_my"]), entry["id"])

    def test_generated_bundle_is_current(self) -> None:
        rendered = build_data.render_js(self.payload)
        current = (ROOT / "js" / "script-data.js").read_text(encoding="utf-8")
        self.assertEqual(current, rendered, "Run `python py/build_data.py` to refresh js/script-data.js")

    def test_syllable_lab_data(self) -> None:
        syllables = self.sources["syllables"]
        self.assertEqual([base["glyph"] for base in syllables["bases"]], build_data.EXPECTED_BASES)
        self.assertEqual(
            [pattern["id"] for pattern in syllables["patterns"]],
            list(build_data.EXPECTED_SUFFIX_CODEPOINTS),
        )
        for pattern in syllables["patterns"]:
            codepoints = [ord(ch) for ch in pattern["suffix"]]
            self.assertEqual(codepoints, build_data.EXPECTED_SUFFIX_CODEPOINTS[pattern["id"]], pattern["id"])
            if pattern["id"] != "inherent":
                self.assertTrue(pattern["parts"], pattern["id"])
        self.assertIn(syllables["defaults"]["base"], [b["glyph"] for b in syllables["bases"]])
        self.assertIn(syllables["defaults"]["pattern"], [p["id"] for p in syllables["patterns"]])

    def test_quiz_has_a_usable_question_for_every_group(self) -> None:
        quiz = self.sources["quiz"]
        group_ids = {group["id"] for group in quiz["groups"]}
        self.assertEqual(quiz["round_size"], len(group_ids))
        for group_id in group_ids:
            questions = [q for q in quiz["questions"] if q["group"] == group_id]
            self.assertTrue(questions, f"no quiz question for {group_id}")
        for question in quiz["questions"]:
            self.assertTrue(0 <= question["answer"] < len(question["options"]), question["id"])
            self.assertGreaterEqual(len(question["options"]), 2, question["id"])
            for option in question["options"]:
                self.assertEqual("glyph" in option, "text_en" not in option and "text_my" not in option, question["id"])

    def test_rakhine_section_data(self) -> None:
        rakhine = self.sources["rakhine"]
        self.assertGreaterEqual(len(rakhine["soundSwitch"]["words"]), 3)
        self.assertGreaterEqual(len(rakhine["lexical"]), 1)
        for word in rakhine["soundSwitch"]["words"]:
            for voice in ("standard", "rakhine"):
                self.assertTrue(word[voice]["roman"], f"{word['id']} has no {voice} romanisation")
                self.assertTrue(word[voice]["ipa"], f"{word['id']} has no {voice} IPA")

    def test_page_links_and_assets(self) -> None:
        parser = PageParser()
        parser.feed((ROOT / "index.html").read_text(encoding="utf-8"))
        for anchor in parser.anchors:
            self.assertIn(anchor, parser.ids, f"anchor #{anchor} has no target")
        for tag, reference in parser.references:
            target = (ROOT / reference).resolve()
            self.assertTrue(target.is_file(), f"<{tag}> references a missing file: {reference}")
        for tag, attrs in parser.tags:
            if tag == "link" and attrs.get("rel") == "preload":
                target = (ROOT / attrs.get("href", "")).resolve()
                self.assertTrue(target.is_file(), f"preload target missing: {attrs.get('href')}")

    def test_css_asset_references(self) -> None:
        for css_file in sorted((ROOT / "css").glob("*.css")):
            text = css_file.read_text(encoding="utf-8")
            for reference in re.findall(r'url\(["\']?([^"\')]+)["\']?\)', text):
                if reference.startswith(("data:", "http://", "https://", "#")):
                    continue
                target = (css_file.parent / reference).resolve()
                self.assertTrue(target.is_file(), f"{css_file.name} references a missing file: {reference}")

    def test_submission_contains_english_and_burmese_not_cjk(self) -> None:
        offenders: list[str] = []
        for path in ROOT.rglob("*"):
            if not path.is_file() or path.suffix.lower() in BINARY_EXTENSIONS:
                continue
            rel = path.relative_to(ROOT)
            if any(part in {"__pycache__", ".git", "node_modules"} for part in path.parts):
                continue
            if path.suffix.lower() not in TEXT_EXTENSIONS and path.name not in TEXT_FILENAMES:
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                continue
            if build_data.has_cjk(text):
                offenders.append(str(rel))
        self.assertEqual(offenders, [], "Deliverable files should use English + Burmese, not CJK text")

    def test_expected_project_structure(self) -> None:
        for relative in ("index.html", "LICENSE", "readme.md", "css", "js", "img", "py"):
            self.assertTrue((ROOT / relative).exists(), f"missing {relative}")
        self.assertTrue(any((ROOT / "css").glob("*.css")))
        self.assertTrue(any((ROOT / "js").glob("*.js")))
        self.assertTrue(any((ROOT / "img").glob("*.svg")))
        self.assertTrue(any((ROOT / "py").glob("*.py")))

    def test_mit_license_matches_project_documentation(self) -> None:
        license_text = (ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertTrue(license_text.startswith("MIT License"), "LICENSE should be the MIT license")
        self.assertIn("Rakhine Keyboard Project", license_text)
        readme = (ROOT / "readme.md").read_text(encoding="utf-8")
        self.assertIn("MIT License", readme)


if __name__ == "__main__":
    unittest.main()
