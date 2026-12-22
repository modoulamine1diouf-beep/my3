/* ==========================================================================
   LCEP · script explorer
   Tabs, search, group filter, sortable data table and detail panel.
   ========================================================================== */

(function () {
  "use strict";

  const L = window.LCEP;
  const DATA = window.LCEP_DATA;
  if (!L || !DATA || !Array.isArray(DATA.entries) || !Array.isArray(DATA.categories)) {
    return;
  }

  const tabsEl = document.getElementById("explorer-tabs");
  const panelEl = document.getElementById("explorer-panel");
  const searchInput = document.getElementById("explorer-search");
  const groupWrap = document.getElementById("explorer-group-wrap");
  const groupSelect = document.getElementById("explorer-group");
  const countEl = document.getElementById("explorer-count");
  const theadEl = document.getElementById("glyph-thead");
  const tbodyEl = document.getElementById("glyph-tbody");
  const detailEl = document.getElementById("entry-detail");
  const tableEl = document.getElementById("glyph-table");
  const captionEl = document.getElementById("explorer-caption");
  const tableWrap = document.getElementById("explorer-table-wrap");
  const statusEl = document.getElementById("explorer-status");

  if (
    !tabsEl || !panelEl || !searchInput || !groupWrap || !groupSelect || !countEl ||
    !theadEl || !tbodyEl || !detailEl || !tableEl || !captionEl || !tableWrap
  ) {
    return;
  }

  const categories = DATA.categories;
  const entries = DATA.entries;
  const groups = DATA.groups || {};
  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
  const firstCategory = categories[0];
  const firstEntry = entries
    .filter((entry) => entry.category === firstCategory.id)
    .sort((a, b) => a.order - b.order)[0];

  const state = {
    category: firstCategory.id,
    group: "all",
    query: "",
    selectedId: firstEntry ? firstEntry.id : null,
  };

  const COLUMN_HEADERS = {
    consonant: [
      ["Letter", "အက္ခရာ"],
      ["Name", "အမည်"],
      ["Sound", "အသံ"],
      ["Group", "အုပ်စု"],
    ],
    vowel: [
      ["Sign", "သင်္ကေတ"],
      ["Name", "အမည်"],
      ["Sound", "အသံ"],
      ["Type", "အမျိုးအစား"],
    ],
    sign: [
      ["Sign", "သင်္ကေတ"],
      ["Name", "အမည်"],
      ["Job", "အလုပ်"],
      ["Type", "အမျိုးအစား"],
    ],
    numeral: [
      ["Numeral", "ဂဏန်း"],
      ["English", "အင်္ဂလိပ်"],
      ["Burmese name", "မြန်မာအမည်"],
    ],
  };

  const COLUMN_COUNTS = {
    consonant: 4,
    vowel: 4,
    sign: 4,
    numeral: 3,
  };

  function categoryEntries(categoryId) {
    return entries
      .filter((entry) => entry.category === categoryId)
      .sort((a, b) => a.order - b.order);
  }

  function groupOf(entry) {
    return groups[entry.group] || { label_en: entry.group, label_my: "" };
  }

  function makeBilingualTag(labelEn, labelMy, extraClass) {
    const tag = L.make("span", `tag${extraClass ? ` ${extraClass}` : ""}`);
    tag.append(
      L.make("span", "tag__en", labelEn),
      L.makeMy("span", "tag__my", `· ${labelMy}`)
    );
    return tag;
  }

  function makeBilingualInline(labelEn, labelMy) {
    const wrap = L.make("span");
    wrap.append(
      L.make("span", "bilingual__en", labelEn),
      document.createTextNode(" · "),
      L.makeMy("span", "bilingual__my", labelMy)
    );
    return wrap;
  }

  /* ------------------------------- tabs ------------------------------------ */

  function renderTabs() {
    tabsEl.replaceChildren();
    categories.forEach((category) => {
      const tab = L.make("button", "explorer-tab");
      tab.type = "button";
      tab.id = `explorer-tab-${category.id}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "explorer-panel");
      tab.setAttribute("aria-selected", "false");
      tab.tabIndex = -1;

      const labels = L.make("span", "explorer-tab__labels");
      labels.append(
        L.make("span", "explorer-tab__en", category.label_en),
        L.makeMy("span", "explorer-tab__my", category.label_my)
      );
      const count = L.make("span", "explorer-tab__count", String(category.entry_count));
      count.setAttribute("aria-hidden", "true");

      tab.append(labels, count);
      tab.addEventListener("click", () => activateCategory(category.id));
      tab.addEventListener("keydown", onTabKeydown);
      tabsEl.append(tab);
    });
  }

  function onTabKeydown(event) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) {
      return;
    }
    event.preventDefault();

    let index = categories.findIndex((category) => category.id === state.category);
    if (event.key === "ArrowLeft") {
      index = (index - 1 + categories.length) % categories.length;
    } else if (event.key === "ArrowRight") {
      index = (index + 1) % categories.length;
    } else if (event.key === "Home") {
      index = 0;
    } else if (event.key === "End") {
      index = categories.length - 1;
    }

    const nextId = categories[index].id;
    activateCategory(nextId);
    const nextTab = document.getElementById(`explorer-tab-${nextId}`);
    if (nextTab) {
      nextTab.focus();
    }
  }

  function syncTabs() {
    const activeId = `explorer-tab-${state.category}`;
    tabsEl.querySelectorAll('[role="tab"]').forEach((tab) => {
      const selected = tab.id === activeId;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    panelEl.setAttribute("aria-labelledby", activeId);
  }

  function activateCategory(categoryId) {
    if (!categoryMap.has(categoryId)) {
      return;
    }
    if (state.category !== categoryId) {
      state.category = categoryId;
      state.group = "all";
    }
    syncTabs();
    rebuildGroupOptions();
    applyFilters({ animateDetail: false });
  }

  /* ---------------------------- group filter ------------------------------- */

  function rebuildGroupOptions() {
    const rows = categoryEntries(state.category);
    const groupIds = [];
    rows.forEach((entry) => {
      if (!groupIds.includes(entry.group)) {
        groupIds.push(entry.group);
      }
    });

    if (groupIds.length <= 1) {
      groupWrap.classList.add("is-hidden");
      groupSelect.replaceChildren();
      groupSelect.value = "all";
      state.group = "all";
      return;
    }

    groupWrap.classList.remove("is-hidden");
    groupSelect.replaceChildren();
    const allOption = L.make("option", "", "All groups · အုပ်စုအားလုံး");
    allOption.value = "all";
    groupSelect.append(allOption);

    groupIds.forEach((groupId) => {
      const label = groups[groupId] || { label_en: groupId, label_my: "" };
      const option = L.make("option", "", `${label.label_en} · ${label.label_my}`);
      option.value = groupId;
      groupSelect.append(option);
    });

    if (state.group !== "all" && !groupIds.includes(state.group)) {
      state.group = "all";
    }
    groupSelect.value = state.group;
  }

  /* ------------------------------ filtering -------------------------------- */

  function filteredEntries() {
    const query = state.query.trim().toLowerCase();
    return categoryEntries(state.category).filter((entry) => {
      if (state.group !== "all" && entry.group !== state.group) {
        return false;
      }
      if (!query) {
        return true;
      }
      const group = groupOf(entry);
      const category = categoryMap.get(entry.category);
      const haystack = [
        entry.glyph,
        entry.name_my,
        entry.name_roman,
        entry.sound_en,
        entry.ipa,
        entry.note_en,
        entry.note_my,
        entry.example_my,
        entry.example_en,
        entry.tag_en,
        entry.tag_my,
        group.label_en,
        group.label_my,
        category ? category.label_en : "",
        category ? category.label_my : "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  function updateCount(shown, total) {
    const english = L.make("span", "result-count__en");
    english.append(
      "Showing ",
      L.make("strong", "", String(shown)),
      " of ",
      L.make("strong", "", String(total))
    );
    const burmese = L.makeMy(
      "span",
      "result-count__my",
      `စုစုပေါင်း ${L.toMyanmarDigits(total)} ခုအနက် ${L.toMyanmarDigits(shown)} ခု ပြသနေသည်`
    );
    countEl.replaceChildren(english, burmese);
  }

  function applyFilters(options = {}) {
    const rows = filteredEntries();
    const total = categoryEntries(state.category).length;

    if (!state.selectedId || !rows.some((entry) => entry.id === state.selectedId)) {
      state.selectedId = rows.length ? rows[0].id : null;
    }

    renderTable(rows);
    renderDetail(Boolean(options.animateDetail));
    updateCount(rows.length, total);
  }

  /* ------------------------------ table cells ------------------------------ */

  function glyphCell(entry) {
    const td = L.make("td", "cell-glyph");
    const button = L.make("button", "glyph-button", entry.glyph);
    button.type = "button";
    button.lang = "my";
    button.setAttribute(
      "aria-label",
      `Select ${entry.name_roman || entry.glyph} / ရွေးရန်`
    );
    td.append(button);
    return td;
  }

  function nameCell(entry) {
    const td = L.make("td", "cell-name");
    td.append(
      L.makeMy("span", "cell-name__my", entry.name_my),
      L.make("span", "cell-name__roman", entry.name_roman)
    );
    return td;
  }

  function soundCell(entry) {
    const td = L.make("td", "cell-sound");
    td.append(L.make("span", "cell-sound__en", entry.sound_en));
    if (entry.ipa) {
      td.append(L.make("span", "cell-sound__ipa", entry.ipa));
    }
    return td;
  }

  function englishCell(entry) {
    const td = L.make("td", "cell-sound");
    td.append(L.make("span", "cell-sound__en", entry.sound_en));
    return td;
  }

  function groupCell(entry) {
    const td = L.make("td", "cell-group col-optional");
    const group = groupOf(entry);
    td.append(
      L.make("span", "cell-group__en", group.label_en),
      L.makeMy("span", "cell-group__my", group.label_my)
    );
    return td;
  }

  const CELL_BUILDERS = {
    consonant: [glyphCell, nameCell, soundCell, groupCell],
    vowel: [glyphCell, nameCell, soundCell, groupCell],
    sign: [glyphCell, nameCell, soundCell, groupCell],
    numeral: [glyphCell, englishCell, nameCell],
  };

  const OPTIONAL_COLUMNS = {
    consonant: [false, false, false, true],
    vowel: [false, false, false, true],
    sign: [false, false, false, true],
    numeral: [false, false, false],
  };

  /* ------------------------------- table ----------------------------------- */

  function renderTable(rows) {
    const category = categoryMap.get(state.category);
    const headers = COLUMN_HEADERS[state.category];
    const builders = CELL_BUILDERS[state.category];
    const optional = OPTIONAL_COLUMNS[state.category];
    const columnCount = COLUMN_COUNTS[state.category];

    if (captionEl) {
      captionEl.textContent = `${category.label_en} table / ${category.label_my} ဇယား`;
    }

    const headRow = L.make("tr");
    headers.forEach(([labelEn, labelMy], index) => {
      const th = L.make("th");
      th.scope = "col";
      if (optional[index]) {
        th.classList.add("col-optional");
      }
      th.append(
        L.make("span", "th__en", labelEn),
        L.makeMy("span", "th__my", labelMy)
      );
      headRow.append(th);
    });
    theadEl.replaceChildren(headRow);

    tbodyEl.replaceChildren();
    if (!rows.length) {
      const tr = L.make("tr", "empty-row");
      const td = L.make("td");
      td.colSpan = columnCount;
      const empty = L.make("div", "explorer-empty");
      const emptyGlyph = L.make("span", "explorer-empty__glyph", "∅");
      emptyGlyph.setAttribute("aria-hidden", "true");
      empty.append(
        emptyGlyph,
        L.make("strong", "", "No characters match these filters."),
        L.make("span", "", "Try a different search, or clear the filters."),
        L.makeMy("span", "", "ဤစစ်ထုတ်မှုများနှင့် ကိုက်ညီသော သင်္ကေတမရှိပါ။ အခြားရှာဖွေမှုကို စမ်းကြည့်ပါ သို့မဟုတ် စစ်ထုတ်မှုများကို ရှင်းလင်းပါ။")
      );
      const clear = L.make("button", "link-button", "Clear search & filters");
      clear.type = "button";
      clear.dataset.action = "clear-filters";
      clear.append(L.makeMy("span", "", "· ရှာဖွေမှုနှင့် စစ်ထုတ်မှုများ ရှင်းလင်းရန်"));
      empty.append(clear);
      td.append(empty);
      tr.append(td);
      tbodyEl.append(tr);
      return;
    }

    rows.forEach((entry) => {
      const tr = L.make("tr");
      tr.dataset.entryId = entry.id;
      builders.forEach((buildCell) => {
        tr.append(buildCell(entry));
      });
      tbodyEl.append(tr);
    });

    highlightRows();
  }

  function highlightRows() {
    tbodyEl.querySelectorAll("tr[data-entry-id]").forEach((row) => {
      const selected = row.dataset.entryId === state.selectedId;
      row.classList.toggle("is-selected", selected);
      const button = row.querySelector(".glyph-button");
      if (button) {
        if (selected) {
          button.setAttribute("aria-current", "true");
        } else {
          button.removeAttribute("aria-current");
        }
      }
    });
  }

  /* ------------------------------ detail panel ----------------------------- */

  function speakableText(entry) {
    if (entry.category === "consonant") {
      return entry.glyph;
    }
    if (entry.category === "numeral") {
      return entry.name_my || entry.glyph;
    }
    if (entry.category === "vowel" && !entry.glyph.includes("◌")) {
      return entry.glyph;
    }
    if (entry.example_my) {
      return entry.example_my;
    }
    return "";
  }

  function makeFact(labelEn, labelMy, values) {
    const row = L.make("div", "detail-fact");
    const dt = L.make("dt");
    dt.append(
      L.make("span", "detail-fact__en", labelEn),
      L.makeMy("span", "detail-fact__my", `· ${labelMy}`)
    );
    const dd = L.make("dd");
    values.filter(Boolean).forEach((value) => dd.append(value));
    row.append(dt, dd);
    return row;
  }

  function renderEmptyDetail() {
    const empty = L.make("div", "detail-empty");
    const glyph = L.make("span", "detail-empty__glyph", "∅");
    glyph.setAttribute("aria-hidden", "true");
    empty.append(
      glyph,
      L.make("p", "detail-empty__title", "No character selected."),
      L.make("p", "", "Try another tab, or clear the search and group filters."),
      L.makeMy("p", "", "အခြားတက်ဘ်တစ်ခုကို ရွေးပါ သို့မဟုတ် ရှာဖွေမှုနှင့် အုပ်စုစစ်ထုတ်မှုများကို ရှင်းလင်းပါ။")
    );
    detailEl.replaceChildren(empty);
    detailEl.scrollTop = 0;
  }

  function buildTagRow(entry) {
    const category = categoryMap.get(entry.category);
    const group = groupOf(entry);
    const tags = L.make("div", "detail-tags");
    if (category) {
      tags.append(makeBilingualTag(category.label_en, category.label_my, "tag--category"));
    }
    if (group.label_en) {
      tags.append(makeBilingualTag(group.label_en, group.label_my, ""));
    }
    if (entry.tag_en) {
      tags.append(makeBilingualTag(entry.tag_en, entry.tag_my, "tag--flag"));
    }
    return tags;
  }

  function renderDetail(animate) {
    const entry = entryMap.get(state.selectedId);
    if (!entry || !filteredEntries().some((item) => item.id === entry.id)) {
      renderEmptyDetail();
      return;
    }

    const category = categoryMap.get(entry.category);
    const group = groupOf(entry);
    const parts = [];

    parts.push(buildTagRow(entry));

    const glyphWrap = L.make("div", "detail-glyph-wrap");
    const glyph = L.makeMy("span", "detail-glyph", entry.glyph);
    if (animate) {
      glyph.classList.add("is-pulsing");
    }
    glyphWrap.append(glyph);
    parts.push(glyphWrap);

    const heading = L.make("div", "detail-heading");
    heading.append(
      L.makeMy("p", "detail-name-my", entry.name_my),
      L.make("p", "detail-name-roman", entry.name_roman)
    );
    parts.push(heading);

    const soundLabels =
      entry.category === "numeral"
        ? ["English", "အင်္ဂလိပ်"]
        : entry.category === "sign"
          ? ["Function", "အလုပ်"]
          : ["Sound", "အသံ"];

    const soundValues = [L.make("span", "detail-sound", entry.sound_en)];
    if (entry.ipa) {
      soundValues.push(L.make("span", "detail-ipa", entry.ipa));
    }

    const facts = L.make("dl", "detail-facts");
    facts.append(makeFact(soundLabels[0], soundLabels[1], soundValues));
    if (group.label_en) {
      const groupValue = L.make("span");
      groupValue.append(
        L.make("span", "bilingual__en", group.label_en),
        document.createTextNode(" · "),
        L.makeMy("span", "bilingual__my", group.label_my)
      );
      facts.append(makeFact("Group", "အုပ်စု", [groupValue]));
    }
    parts.push(facts);

    if (entry.note_en) {
      parts.push(L.make("p", "detail-note", entry.note_en));
    }
    if (entry.note_my) {
      parts.push(L.makeMy("p", "detail-note detail-note--my", entry.note_my));
    }

    if (entry.example_my && entry.example_en) {
      const example = L.make("div", "detail-example");
      const label = L.make("p", "detail-example__label");
      label.append(
        L.make("span", "", "In use"),
        L.makeMy("span", "", "· အသုံးပြုပုံ")
      );
      const row = L.make("div", "detail-example__row");
      row.append(
        L.makeMy("span", "detail-example__glyph", entry.example_my),
        L.make("span", "detail-example__meaning", entry.example_en)
      );
      example.append(label, row);
      parts.push(example);
    }

    const actions = L.make("div", "detail-actions");

    const copyButton = L.make("button", "btn btn--tiny btn--outline");
    copyButton.type = "button";
    copyButton.append(
      L.make("span", "", "Copy glyph"),
      L.makeMy("span", "", "ကူးယူရန်")
    );
    copyButton.addEventListener("click", async () => {
      const copied = await L.copyText(entry.glyph);
      if (copied) {
        L.toast(
          "The character has been copied.",
          "အက္ခရာကို ကူးယူပြီးပါပြီ။"
        );
      } else {
        L.toast(
          "Copy failed. Select the glyph and copy it manually.",
          "ကူးယူ၍ မရပါ။ အက္ခရာကို ရွေးပြီး ကိုယ်တိုင်ကူးယူပါ။"
        );
      }
    });
    actions.append(copyButton);

    const speech = speakableText(entry);
    if (speech) {
      const listenButton = L.make("button", "btn btn--tiny btn--outline");
      listenButton.type = "button";
      listenButton.append(
        L.make("span", "", "Listen"),
        L.makeMy("span", "", "အသံနားထောင်ရန်")
      );
      listenButton.addEventListener("click", () => L.speak(speech));
      actions.append(listenButton);
    }
    parts.push(actions);

    const back = L.make("button", "btn btn--tiny btn--outline detail-back");
    back.type = "button";
    back.append(
      L.make("span", "", "Back to list"),
      L.makeMy("span", "", "စာရင်းသို့ ပြန်သွားရန်")
    );
    back.addEventListener("click", () => {
      tableWrap.scrollIntoView({
        behavior: L.reduceMotion() ? "auto" : "smooth",
        block: "start",
      });
    });
    parts.push(back);

    detailEl.replaceChildren(...parts);
    detailEl.scrollTop = 0;
  }

  /* ------------------------------ selection -------------------------------- */

  function selectEntry(entryId, options = {}) {
    const entry = entryMap.get(entryId);
    if (!entry) {
      return;
    }
    state.selectedId = entryId;
    highlightRows();
    renderDetail(Boolean(options.animate));

    if (statusEl) {
      statusEl.textContent = `Selected: ${entry.name_roman} — ${entry.glyph} / ရွေးချယ်ထားသည် — ${entry.name_roman}`;
    }

    if (options.scrollToDetail) {
      const narrow = window.matchMedia("(max-width: 980px)").matches;
      if (narrow) {
        detailEl.scrollIntoView({
          behavior: L.reduceMotion() ? "auto" : "smooth",
          block: "start",
        });
      }
    }
  }

  function clearFilters() {
    state.query = "";
    state.group = "all";
    searchInput.value = "";
    if (groupSelect.options.length) {
      groupSelect.value = "all";
    }
    applyFilters({ animateDetail: false });
  }

  /* ------------------------------- events ---------------------------------- */

  function onTableClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (target.closest('[data-action="clear-filters"]')) {
      clearFilters();
      return;
    }
    const row = target.closest("tr[data-entry-id]");
    if (row) {
      selectEntry(row.dataset.entryId, { animate: true, scrollToDetail: true });
    }
  }

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    applyFilters({ animateDetail: false });
  });

  searchInput.addEventListener("search", () => {
    if (searchInput.value !== state.query) {
      state.query = searchInput.value;
      applyFilters({ animateDetail: false });
    }
  });

  groupSelect.addEventListener("change", () => {
    state.group = groupSelect.value || "all";
    applyFilters({ animateDetail: false });
  });

  tbodyEl.addEventListener("click", onTableClick);

  /* -------------------------------- boot ----------------------------------- */

  renderTabs();
  syncTabs();
  rebuildGroupOptions();
  applyFilters({ animateDetail: false });
})();
