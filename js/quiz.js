/* ==========================================================================
   LCEP · practice quiz
   Five questions, one drawn from each group, shuffled every round.
   ========================================================================== */

(function () {
  "use strict";

  const L = window.LCEP;
  const DATA = window.LCEP_DATA;
  const quiz = DATA && DATA.quiz;
  if (!L || !quiz) {
    return;
  }

  const bodyEl = document.getElementById("quiz-body");
  const progressLabel = document.getElementById("quiz-progress-label");
  const groupLabel = document.getElementById("quiz-group-label");
  const scoreEl = document.getElementById("quiz-score");
  const progressEl = document.getElementById("quiz-progress");
  const progressBar = document.getElementById("quiz-progress-bar");

  if (!bodyEl || !progressLabel || !groupLabel || !scoreEl || !progressEl || !progressBar) {
    return;
  }

  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const groups = Array.isArray(quiz.groups) ? quiz.groups : [];
  const groupMap = new Map(groups.map((group) => [group.id, group]));
  const roundSize = Number.isInteger(quiz.round_size) ? quiz.round_size : 5;

  let roundQuestions = [];
  let questionIndex = 0;
  let score = 0;
  let answered = false;
  let currentOptions = [];

  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function setTopLabels(question) {
    const group = groupMap.get(question.group) || { label_en: question.group, label_my: "" };
    progressLabel.replaceChildren(
      L.make("span", "quiz-progress__en", `Question ${questionIndex + 1} of ${roundSize}`),
      L.makeMy(
        "span",
        "quiz-progress__my",
        `· မေးခွန်း ${L.toMyanmarDigits(questionIndex + 1)} / ${L.toMyanmarDigits(roundSize)}`
      )
    );
    groupLabel.replaceChildren(
      L.make("span", "quiz-group__en", group.label_en),
      L.makeMy("span", "quiz-group__my", `· ${group.label_my}`)
    );
  }

  function setProgress(count) {
    const safeCount = Math.max(0, Math.min(roundSize, count));
    const percent = roundSize ? (safeCount / roundSize) * 100 : 0;
    progressBar.style.width = `${percent}%`;
    progressEl.setAttribute("aria-valuenow", String(safeCount));
    progressEl.setAttribute("aria-valuemax", String(roundSize));
    progressEl.setAttribute(
      "aria-valuetext",
      `${safeCount} of ${roundSize} answered / ${L.toMyanmarDigits(safeCount)} / ${L.toMyanmarDigits(roundSize)} ဖြေပြီး`
    );
  }

  function makeActionButton(labelEn, labelMy, extraClass = "", arrow = "→") {
    const button = L.make("button", `btn btn--primary btn--small ${extraClass}`.trim());
    button.type = "button";
    const text = L.make("span", "btn__text");
    text.append(
      L.make("span", "btn__en", labelEn),
      L.makeMy("span", "btn__my", labelMy)
    );
    const arrowEl = L.make("span", "btn__arrow", arrow);
    arrowEl.setAttribute("aria-hidden", "true");
    button.append(text, arrowEl);
    return button;
  }

  function optionSummary(option) {
    return {
      en: option.glyph || option.text_en || "",
      my: option.glyph || option.text_my || "",
    };
  }

  function makeOptionButton(record, index) {
    const option = record.option;
    const button = L.make(
      "button",
      `quiz-option${option.glyph ? " quiz-option--glyph" : ""}`
    );
    button.type = "button";
    button.dataset.optionIndex = String(index);
    button.dataset.value = option.glyph || option.text_en || "";

    if (option.glyph) {
      button.append(L.makeMy("span", "quiz-option__glyph", option.glyph));
    } else {
      button.append(
        L.make("span", "quiz-option__en", option.text_en || ""),
        L.makeMy("span", "quiz-option__my", option.text_my || "")
      );
    }

    button.addEventListener("click", () => handleAnswer(index));
    return button;
  }

  function renderQuestion(focus) {
    const question = roundQuestions[questionIndex];
    if (!question) {
      return;
    }

    setTopLabels(question);
    setProgress(questionIndex);
    scoreEl.textContent = String(score);
    answered = false;

    const optionRecords = shuffle(
      question.options.map((option, index) => ({
        option,
        correct: index === question.answer,
      }))
    );
    currentOptions = optionRecords;

    const container = L.make("div", "quiz-question");
    container.id = "quiz-question";
    container.dataset.questionId = question.id;
    container.tabIndex = -1;

    if (question.prompt_glyph) {
      container.append(L.makeMy("span", "quiz-prompt-glyph", question.prompt_glyph));
    }
    container.append(
      L.make("p", "quiz-prompt-en", question.prompt_en),
      L.makeMy("p", "quiz-prompt-my", question.prompt_my)
    );

    const optionsWrap = L.make("div", "quiz-options");
    if (question.options.every((option) => option.glyph)) {
      optionsWrap.classList.add("quiz-options--glyph");
    }
    optionsWrap.setAttribute("role", "group");
    optionsWrap.setAttribute("aria-label", "Answer choices / အဖြေရွေးချယ်စရာများ");

    optionRecords.forEach((record, index) => {
      optionsWrap.append(makeOptionButton(record, index));
    });

    container.append(optionsWrap);
    bodyEl.replaceChildren(container);

    if (focus) {
      window.requestAnimationFrame(() => {
        container.focus({ preventScroll: true });
      });
    }
  }

  function buildFeedback(question, chosenRecord, wasCorrect) {
    const feedback = L.make(
      "div",
      `quiz-feedback is-fresh ${wasCorrect ? "is-correct" : "is-wrong"}`
    );
    feedback.setAttribute("role", "status");

    const title = L.make("p", "quiz-feedback__title");
    title.append(
      L.make("span", "", wasCorrect ? "Correct!" : "Not quite."),
      L.makeMy("span", "", wasCorrect ? "မှန်ပါသည်။" : "မမှန်ပါ။")
    );
    feedback.append(title);

    if (!wasCorrect) {
      const correctRecord = currentOptions.find((record) => record.correct);
      if (correctRecord) {
        const summary = optionSummary(correctRecord.option);
        const answer = L.make("p", "quiz-feedback__answer");
        answer.append(
          L.make("span", "", `Correct answer: ${summary.en}`),
          L.makeMy("span", "", `အဖြေမှန် — ${summary.my}`)
        );
        feedback.append(answer);
      }
    }

    const explain = L.make("p", "quiz-feedback__explain");
    explain.append(
      L.make("span", "", question.explain_en),
      L.makeMy("span", "", question.explain_my)
    );
    feedback.append(explain);

    const lastQuestion = questionIndex === roundSize - 1;
    const nextRow = L.make("div", "quiz-next-row");
    const nextButton = makeActionButton(
      lastQuestion ? "See result" : "Next question",
      lastQuestion ? "ရလဒ်ကြည့်ရန်" : "နောက်မေးခွန်း",
      "quiz-next"
    );
    nextButton.addEventListener("click", () => {
      if (lastQuestion) {
        renderResult();
      } else {
        questionIndex += 1;
        answered = false;
        renderQuestion(true);
      }
    });
    nextRow.append(nextButton);
    feedback.append(nextRow);

    return feedback;
  }

  function handleAnswer(index) {
    if (answered) {
      return;
    }
    answered = true;

    const chosen = currentOptions[index];
    const wasCorrect = Boolean(chosen && chosen.correct);
    if (wasCorrect) {
      score += 1;
    }

    const question = roundQuestions[questionIndex];
    const optionButtons = Array.from(bodyEl.querySelectorAll(".quiz-option"));
    optionButtons.forEach((button, optionIndex) => {
      const record = currentOptions[optionIndex];
      button.disabled = true;
      if (record && record.correct) {
        button.classList.add("is-correct");
      } else if (optionIndex === index) {
        button.classList.add("is-wrong");
      } else {
        button.classList.add("is-dimmed");
      }
    });

    scoreEl.textContent = String(score);
    setProgress(questionIndex + 1);

    const feedback = buildFeedback(question, chosen, wasCorrect);
    bodyEl.append(feedback);

    window.requestAnimationFrame(() => {
      const next = feedback.querySelector(".quiz-next");
      if (next) {
        next.focus({ preventScroll: true });
      }
      feedback.scrollIntoView({
        behavior: L.reduceMotion() ? "auto" : "smooth",
        block: "nearest",
      });
    });
  }

  function messageForScore(value) {
    const tiers = [
      {
        min: 5,
        en: "Five out of five — the circle is complete.",
        my: "ငါးခုလုံးမှန် — စက်ဝိုင်းပြည့်သွားပြီ။",
      },
      {
        min: 4,
        en: "A strong round. One more pass and the shapes will stick.",
        my: "ကောင်းသောရလဒ်ပါ။ နောက်တစ်ခေါက် ထပ်လုပ်လျှင် ပုံသဏ္ဍာန်များ မှတ်မိလာပါလိမ့်မည်။",
      },
      {
        min: 3,
        en: "A solid start. The tables above are ready for another look.",
        my: "ကောင်းသောအစပြုမှုပါ။ အထက်ပါဇယားများကို ပြန်လည်ကြည့်ရှုနိုင်ပါသည်။",
      },
      {
        min: 0,
        en: "Every reader starts somewhere. Try the tables again, then come back.",
        my: "စာဖတ်သူတိုင်း တစ်နေရာမှ စတင်ကြသည်။ ဇယားများကို ပြန်ကြည့်ပြီး ထပ်ကြိုးစားပါ။",
      },
    ];
    return tiers.find((tier) => value >= tier.min) || tiers[tiers.length - 1];
  }

  function burstConfetti() {
    if (L.reduceMotion()) {
      return;
    }
    const colors = ["var(--gold)", "var(--teal)", "var(--coral)", "#f0d5a8", "#2e7d73"];
    document.querySelectorAll(".confetti").forEach((node) => node.remove());
    const layer = L.make("div", "confetti");
    layer.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 34; i += 1) {
      const piece = L.make("span", "confetti__piece");
      piece.style.setProperty("--x", `${Math.random() * 100}vw`);
      piece.style.setProperty("--w", `${6 + Math.random() * 8}px`);
      piece.style.setProperty("--h", `${10 + Math.random() * 12}px`);
      piece.style.setProperty("--c", colors[i % colors.length]);
      piece.style.setProperty("--dur", `${2400 + Math.random() * 1500}ms`);
      piece.style.setProperty("--delay", `${Math.random() * 450}ms`);
      piece.style.setProperty("--drift", `${Math.random() * 200 - 100}px`);
      piece.style.setProperty("--rot", `${Math.random() * 360}deg`);
      piece.style.setProperty("--radius", Math.random() > 0.5 ? "999px" : "2px");
      layer.append(piece);
    }
    document.body.append(layer);
    window.setTimeout(() => layer.remove(), 4600);
  }

  function renderResult() {
    const message = messageForScore(score);

    progressLabel.replaceChildren(
      L.make("span", "", "Round complete"),
      L.makeMy("span", "", `· အစမ်းမေးခွန်း ${L.toMyanmarDigits(roundSize)} / ${L.toMyanmarDigits(roundSize)} ပြီးပါပြီ`)
    );
    groupLabel.replaceChildren(
      L.make("span", "", "Practice complete"),
      L.makeMy("span", "", "· လေ့ကျင့်ခန်းပြီးပါပြီ")
    );
    setProgress(roundSize);

    const result = L.make("div", "quiz-result");
    result.id = "quiz-result";
    result.tabIndex = -1;

    const eyebrow = L.make("p", "quiz-result__eyebrow");
    eyebrow.append(
      L.make("span", "", "Your result"),
      L.makeMy("span", "", "· သင်၏ရလဒ်")
    );

    const scoreLine = L.make("p", "quiz-result__score");
    scoreLine.append(
      L.make("strong", "", String(score)),
      L.make("span", "", `/ ${roundSize}`)
    );

    const messageEl = L.make("p", "quiz-result__message");
    messageEl.append(
      L.make("span", "", message.en),
      L.makeMy("span", "", message.my)
    );

    const actions = L.make("div", "quiz-result__actions");
    const replay = makeActionButton("Play again", "ထပ်ကစားရန်", "quiz-replay", "↻");
    replay.addEventListener("click", () => startRound(true));
    actions.append(replay);

    result.append(eyebrow, scoreLine, messageEl, actions);
    bodyEl.replaceChildren(result);

    if (score >= 4) {
      burstConfetti();
    }

    window.requestAnimationFrame(() => {
      result.focus({ preventScroll: true });
      result.scrollIntoView({
        behavior: L.reduceMotion() ? "auto" : "smooth",
        block: "nearest",
      });
    });
  }

  function pickRoundQuestions() {
    const picked = shuffle(
      groups
        .map((group) => {
          const pool = questions.filter((question) => question.group === group.id);
          if (!pool.length) {
            return null;
          }
          return pool[Math.floor(Math.random() * pool.length)];
        })
        .filter(Boolean)
    );

    if (picked.length < roundSize) {
      const selectedIds = new Set(picked.map((question) => question.id));
      shuffle(questions).forEach((question) => {
        if (picked.length < roundSize && !selectedIds.has(question.id)) {
          picked.push(question);
          selectedIds.add(question.id);
        }
      });
    }

    return picked.slice(0, roundSize);
  }

  function startRound(focus) {
    roundQuestions = pickRoundQuestions();
    questionIndex = 0;
    score = 0;
    answered = false;
    currentOptions = [];
    scoreEl.textContent = "0";
    setProgress(0);
    if (!roundQuestions.length) {
      bodyEl.replaceChildren(
        L.make("p", "quiz-loading", "No questions are available right now."),
        L.makeMy("p", "quiz-loading", "ယခုအချိန်တွင် မေးခွန်းများ မရနိုင်ပါ။")
      );
      return;
    }
    renderQuestion(Boolean(focus));
  }

  startRound(false);
})();
