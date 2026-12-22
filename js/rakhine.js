/* ==========================================================================
   LCEP · Rakhine & Burmese comparison
   A sound switch (same spelling, different reading) and a lexical table.
   ========================================================================== */

(function () {
  "use strict";

  const L = window.LCEP;
  const DATA = window.LCEP_DATA;
  if (!L || !DATA || !DATA.rakhine) {
    return;
  }

  const soundSwitch = DATA.rakhine.soundSwitch;
  const lexical = Array.isArray(DATA.rakhine.lexical) ? DATA.rakhine.lexical : [];
  if (!soundSwitch || !Array.isArray(soundSwitch.words) || !soundSwitch.words.length) {
    return;
  }

  const wordsEl = document.getElementById("sw-words");
  const glyphEl = document.getElementById("sw-glyph");
  const meaningEl = document.getElementById("sw-meaning");
  const noteEl = document.getElementById("sw-note");
  const standardRomanEl = document.getElementById("sw-standard-roman");
  const standardIpaEl = document.getElementById("sw-standard-ipa");
  const rakhineRomanEl = document.getElementById("sw-rakhine-roman");
  const rakhineIpaEl = document.getElementById("sw-rakhine-ipa");
  const panels = Array.from(document.querySelectorAll(".reading-panel[data-voice]"));
  const voices = Array.from(document.querySelectorAll('input[name="rakhine-voice"]'));
  const lexicalBody = document.getElementById("lexical-tbody");
  const readingsEl = document.getElementById("sw-readings");

  if (
    !wordsEl || !glyphEl || !meaningEl || !noteEl || !standardRomanEl || !standardIpaEl ||
    !rakhineRomanEl || !rakhineIpaEl
  ) {
    return;
  }

  const words = soundSwitch.words;
  const wordMap = new Map(words.map((word) => [word.id, word]));
  const checkedVoice = voices.find((input) => input.checked);
  const state = {
    wordId: words[0].id,
    voice: checkedVoice ? checkedVoice.value : "rakhine",
  };
  const wordButtons = new Map();

  function buildWordChips() {
    wordsEl.replaceChildren();
    words.forEach((word) => {
      const button = L.make("button", "word-chip");
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.dataset.wordId = word.id;
      button.setAttribute("aria-label", `${word.en} / ${word.my}`);
      button.append(
        L.makeMy("span", "word-chip__glyph", word.glyph),
        L.make("span", "word-chip__label", word.en)
      );
      button.addEventListener("click", () => {
        state.wordId = word.id;
        syncWordChips();
        render(true);
      });
      wordButtons.set(word.id, button);
      wordsEl.append(button);
    });
  }

  function syncWordChips() {
    wordButtons.forEach((button, id) => {
      button.setAttribute("aria-pressed", String(id === state.wordId));
    });
  }

  function setMeaning(word) {
    meaningEl.replaceChildren(
      L.make("span", "meaning__en", word.en),
      document.createTextNode(" "),
      L.makeMy("span", "meaning__my", `· ${word.my}`)
    );
  }

  function setNote(word) {
    noteEl.replaceChildren(
      L.make("span", "sound-switch__note-en", word.note_en || ""),
      L.makeMy("span", "sound-switch__note-my", word.note_my || "")
    );
  }

  function setReading(word) {
    standardRomanEl.textContent = word.standard.roman;
    standardIpaEl.textContent = word.standard.ipa;
    rakhineRomanEl.textContent = word.rakhine.roman;
    rakhineIpaEl.textContent = word.rakhine.ipa;
  }

  function syncVoice() {
    panels.forEach((panel) => {
      const active = panel.dataset.voice === state.voice;
      panel.classList.toggle("is-active", active);
      if (active) {
        panel.setAttribute("aria-current", "true");
      } else {
        panel.removeAttribute("aria-current");
      }
    });
    if (readingsEl) {
      readingsEl.dataset.activeVoice = state.voice;
    }
    voices.forEach((input) => {
      input.checked = input.value === state.voice;
    });
  }

  function render(animate) {
    const word = wordMap.get(state.wordId);
    if (!word) {
      return;
    }

    glyphEl.textContent = word.glyph;
    setMeaning(word);
    setReading(word);
    setNote(word);
    syncVoice();

    if (animate) {
      glyphEl.classList.remove("is-flipping");
      void glyphEl.offsetWidth;
      glyphEl.classList.add("is-flipping");
    }
  }

  function buildLexicalTable() {
    if (!lexicalBody) {
      return;
    }
    lexicalBody.replaceChildren();
    lexical.forEach((row) => {
      const tr = L.make("tr");
      tr.dataset.lexicalId = row.id;

      const meaning = L.make("td");
      meaning.append(
        L.make("span", "lexical-en", row.en),
        L.makeMy("span", "lexical-meaning-my", row.meaning_my)
      );

      const standard = L.make("td");
      standard.append(L.makeMy("span", "lexical-word", row.standard));

      const rakhine = L.make("td");
      rakhine.append(L.makeMy("span", "lexical-word", row.rakhine));

      const note = L.make("td");
      const noteWrap = L.make("span", "lexical-note");
      noteWrap.append(
        L.make("span", "lexical-note__en", row.note_en),
        L.makeMy("span", "lexical-note__my", row.note_my)
      );
      note.append(noteWrap);

      tr.append(meaning, standard, rakhine, note);
      lexicalBody.append(tr);
    });
  }

  buildWordChips();
  buildLexicalTable();
  syncWordChips();
  render(false);

  voices.forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) {
        state.voice = input.value;
        syncVoice();
      }
    });
  });

})();
