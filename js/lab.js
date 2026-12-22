/* ==========================================================================
   LCEP · syllable lab
   Combine a consonant with a vowel-and-tone pattern, with a small build
   animation that follows the Unicode order of the signs.
   ========================================================================== */

(function () {
  "use strict";

  const L = window.LCEP;
  const DATA = window.LCEP_DATA;
  if (!L || !DATA || !DATA.syllables) {
    return;
  }

  const labStage = document.getElementById("lab-stage");
  const basesEl = document.getElementById("lab-bases");
  const patternsEl = document.getElementById("lab-patterns");
  const baseGlyphEl = document.getElementById("lab-base-glyph");
  const signGlyphEl = document.getElementById("lab-sign-glyph");
  const signLabelEl = document.getElementById("lab-sign-label");
  const resultGlyphEl = document.getElementById("lab-result-glyph");
  const readingEl = document.getElementById("lab-reading");
  const replayButton = document.getElementById("lab-replay");
  const surpriseButton = document.getElementById("lab-surprise");

  if (
    !labStage || !basesEl || !patternsEl || !baseGlyphEl || !signGlyphEl ||
    !signLabelEl || !resultGlyphEl || !readingEl
  ) {
    return;
  }

  const { bases, patterns, defaults } = DATA.syllables;
  if (!Array.isArray(bases) || !Array.isArray(patterns) || !bases.length || !patterns.length) {
    return;
  }

  const baseMap = new Map(bases.map((base) => [base.glyph, base]));
  const patternMap = new Map(patterns.map((pattern) => [pattern.id, pattern]));
  const baseButtons = new Map();
  const patternButtons = new Map();

  const state = {
    base: defaults && baseMap.has(defaults.base) ? defaults.base : bases[0].glyph,
    pattern: defaults && patternMap.has(defaults.pattern) ? defaults.pattern : patterns[0].id,
  };

  function signsFor(pattern) {
    return pattern.parts.map((part) => part.glyph).join("") || "◌";
  }

  function buildBaseChips() {
    bases.forEach((base) => {
      const button = L.make("button", "chip chip--base");
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.dataset.base = base.glyph;
      button.append(
        L.makeMy("span", "chip__glyph", base.glyph),
        L.make("span", "chip__label", base.name_roman)
      );
      button.addEventListener("click", () => {
        state.base = base.glyph;
        sync();
        replay();
        interacted = true;
      });
      baseButtons.set(base.glyph, button);
      basesEl.append(button);
    });
  }

  function buildPatternChips() {
    patterns.forEach((pattern) => {
      const button = L.make("button", "chip chip--pattern");
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.dataset.pattern = pattern.id;
      button.setAttribute("aria-label", `${pattern.label_en} / ${pattern.label_my}`);
      button.append(
        L.makeMy("span", "chip__glyph", signsFor(pattern)),
        L.make("span", "chip__en", pattern.label_en),
        L.makeMy("span", "chip__my", pattern.label_my)
      );
      button.addEventListener("click", () => {
        state.pattern = pattern.id;
        sync();
        replay();
        interacted = true;
      });
      patternButtons.set(pattern.id, button);
      patternsEl.append(button);
    });
  }

  function syncChips() {
    baseButtons.forEach((button, glyph) => {
      button.setAttribute("aria-pressed", String(glyph === state.base));
    });
    patternButtons.forEach((button, id) => {
      button.setAttribute("aria-pressed", String(id === state.pattern));
    });
  }

  function syncStage() {
    const base = baseMap.get(state.base);
    const pattern = patternMap.get(state.pattern);
    if (!base || !pattern) {
      return;
    }

    baseGlyphEl.textContent = base.glyph;
    signGlyphEl.textContent = signsFor(pattern);
    signLabelEl.replaceChildren(
      L.make("span", "", pattern.signs_en),
      L.makeMy("span", "", pattern.signs_my)
    );
    resultGlyphEl.textContent = base.glyph + pattern.suffix;

    const roman = `${base.onset_roman}${pattern.rhyme_roman}`;
    const ipa = `/${base.onset_ipa}${pattern.rhyme_ipa}/`;
    readingEl.replaceChildren(
      L.make("span", "eq-tile__roman", roman),
      document.createTextNode(" "),
      L.make("span", "eq-tile__ipa", ipa)
    );
  }

  function sync() {
    syncChips();
    syncStage();
  }

  function replay() {
    if (L.reduceMotion()) {
      labStage.classList.remove("is-building");
      return;
    }
    labStage.classList.remove("is-building");
    void labStage.offsetWidth;
    labStage.classList.add("is-building");
  }

  function randomize() {
    const nextBase = bases[Math.floor(Math.random() * bases.length)];
    const nextPattern = patterns[Math.floor(Math.random() * patterns.length)];
    state.base = nextBase.glyph;
    state.pattern = nextPattern.id;
    sync();
    replay();
  }

  buildBaseChips();
  buildPatternChips();
  sync();

  if (replayButton) {
    replayButton.addEventListener("click", replay);
  }
  if (surpriseButton) {
    surpriseButton.addEventListener("click", randomize);
  }

  // Play once when the lab first enters the viewport, unless the visitor
  // has already started choosing pieces.
  let interacted = false;
  labStage.addEventListener("click", () => {
    interacted = true;
  });

  if ("IntersectionObserver" in window && !L.reduceMotion()) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          if (!interacted) {
            replay();
          }
        }
      },
      { threshold: 0.32 }
    );
    observer.observe(labStage);
  }
})();
