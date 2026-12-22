/* ==========================================================================
   LCEP · shared UI layer
   Small helpers, navigation, reveal-on-scroll and the hero letter wheel.
   ========================================================================== */

(function () {
  "use strict";

  const LCEP = (window.LCEP = window.LCEP || {});
  const DATA = window.LCEP_DATA || { entries: [] };
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const toastRegion = document.getElementById("toast-region");
  const MY_DIGITS = "၀၁၂၃၄၅၆၇၈၉";
  let toastTimer = null;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function makeMy(tag, className, text) {
    const node = make(tag, className, text);
    node.lang = "my";
    return node;
  }

  function toMyanmarDigits(value) {
    return String(value).replace(/[0-9]/g, (digit) => MY_DIGITS[Number(digit)]);
  }

  function reduceMotion() {
    return motionQuery.matches;
  }

  function toast(en, my) {
    if (!toastRegion) {
      return;
    }
    const node = make("div", "toast");
    node.append(make("span", "toast__en", en), makeMy("span", "toast__my", my));
    toastRegion.replaceChildren(node);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (node.isConnected) {
        node.remove();
      }
    }, 4200);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      /* Fall through to the legacy path below. */
    }

    try {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.top = "0";
      helper.style.left = "-9999px";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.focus();
      helper.select();
      const copied = document.execCommand("copy");
      helper.remove();
      return copied;
    } catch (error) {
      return false;
    }
  }

  function loadVoices(timeout = 700) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth) {
        resolve([]);
        return;
      }
      const existing = synth.getVoices();
      if (existing.length) {
        resolve(existing);
        return;
      }

      let settled = false;
      let timer = null;
      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        if (typeof synth.removeEventListener === "function") {
          synth.removeEventListener("voiceschanged", finish);
        }
        window.clearTimeout(timer);
        resolve(synth.getVoices());
      };
      if (typeof synth.addEventListener === "function") {
        synth.addEventListener("voiceschanged", finish);
      }
      timer = window.setTimeout(finish, timeout);
    });
  }

  async function speak(text) {
    const synth = window.speechSynthesis;
    if (!synth || typeof window.SpeechSynthesisUtterance !== "function") {
      toast(
        "This browser cannot speak text aloud. The IPA and sound hint are shown instead.",
        "ဤဘရောက်ဇာတွင် အသံဖတ်ခြင်းကို မပံ့ပိုးပါ။ IPA နှင့် အသံဖော်ပြချက်ကို အသုံးပြုပါ။"
      );
      return;
    }

    const voices = await loadVoices();
    const voice = voices.find(
      (item) =>
        /^my(?:[-_]|$)/i.test(item.lang || "") ||
        /myanmar|burmese/i.test(item.name || "")
    );

    if (!voice) {
      toast(
        "This browser has no Myanmar voice installed. Use the IPA and sound hint.",
        "ဤဘရောက်ဇာတွင် မြန်မာအသံ ထည့်သွင်းမထားပါ။ IPA နှင့် အသံဖော်ပြချက်ကို အသုံးပြုပါ။"
      );
      return;
    }

    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice.lang || "my-MM";
      utterance.voice = voice;
      utterance.rate = 0.8;
      synth.speak(utterance);
    } catch (error) {
      toast(
        "The browser could not play the voice.",
        "ဘရောက်ဇာက အသံကို ဖွင့်၍ မရပါ။"
      );
    }
  }

  LCEP.make = make;
  LCEP.makeMy = makeMy;
  LCEP.toMyanmarDigits = toMyanmarDigits;
  LCEP.reduceMotion = reduceMotion;
  LCEP.toast = toast;
  LCEP.copyText = copyText;
  LCEP.speak = speak;

  /* ------------------------------- header ---------------------------------- */

  function initHeader() {
    const header = document.getElementById("site-header");
    const toggle = document.getElementById("nav-toggle");
    const nav = document.getElementById("site-nav");
    if (!header || !toggle || !nav) {
      return;
    }

    function closeNav(returnFocus) {
      if (!header.classList.contains("is-nav-open")) {
        return;
      }
      header.classList.remove("is-nav-open");
      toggle.setAttribute("aria-expanded", "false");
      if (returnFocus) {
        toggle.focus();
      }
    }

    toggle.addEventListener("click", () => {
      const open = !header.classList.contains("is-nav-open");
      header.classList.toggle("is-nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        closeNav(false);
      }
    });

    document.addEventListener("click", (event) => {
      if (!header.contains(event.target)) {
        closeNav(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeNav(true);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1040) {
        closeNav(false);
      }
    });

    let ticking = false;
    function updateScrollState() {
      if (ticking) {
        return;
      }
      ticking = true;
      window.requestAnimationFrame(() => {
        header.classList.toggle("is-scrolled", window.scrollY > 10);
        ticking = false;
      });
    }
    window.addEventListener("scroll", updateScrollState, { passive: true });
    updateScrollState();
  }

  /* ------------------------------ reveal ----------------------------------- */

  function initReveal() {
    const items = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!items.length) {
      return;
    }
    if (!("IntersectionObserver" in window) || reduceMotion()) {
      items.forEach((item) => item.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -7% 0px", threshold: 0.08 }
    );

    items.forEach((item) => observer.observe(item));
  }

  /* ------------------------------ hero wheel -------------------------------- */

  function initHeroWheel() {
    const button = document.getElementById("hero-letter");
    const glyphEl = document.getElementById("hero-glyph");
    const nameEl = document.getElementById("hero-letter-name");
    const pauseButton = document.getElementById("hero-pause");
    const pauseIcon = document.getElementById("hero-pause-icon");
    const pauseEn = document.getElementById("hero-pause-en");
    const pauseMy = document.getElementById("hero-pause-my");
    if (!button || !glyphEl || !nameEl) {
      return;
    }

    const glyphOrder = ["က", "ခ", "ဂ", "င", "မ", "ယ", "ရ", "လ", "သ", "ဟ", "အ"];
    const consonantMap = new Map(
      DATA.entries
        .filter((entry) => entry.category === "consonant")
        .map((entry) => [entry.glyph, entry])
    );
    const letters = glyphOrder.map((glyph) => consonantMap.get(glyph)).filter(Boolean);
    if (!letters.length) {
      return;
    }

    let index = Math.max(
      0,
      letters.findIndex((entry) => entry.glyph === glyphEl.textContent.trim())
    );
    let paused = reduceMotion();
    let timer = null;

    function renderLetter(entry, animate) {
      glyphEl.textContent = entry.glyph;
      nameEl.textContent = entry.name_roman;
      button.setAttribute(
        "aria-label",
        `Show next letter — currently ${entry.name_roman}. / နောက်စာလုံးကို ပြရန် — လက်ရှိ ${entry.name_roman}။`
      );
      if (animate) {
        button.classList.remove("is-changing");
        void button.offsetWidth;
        button.classList.add("is-changing");
      }
    }

    function updatePauseLabel() {
      if (!pauseButton) {
        return;
      }
      pauseButton.hidden = reduceMotion();
      if (paused) {
        if (pauseIcon) pauseIcon.textContent = "▶";
        if (pauseEn) pauseEn.textContent = "Play auto-change";
        if (pauseMy) {
          pauseMy.textContent = "အလိုအလျောက်ပြောင်းခြင်းကို ဆက်လုပ်ရန်";
        }
      } else {
        if (pauseIcon) pauseIcon.textContent = "❚❚";
        if (pauseEn) pauseEn.textContent = "Pause auto-change";
        if (pauseMy) {
          pauseMy.textContent = "အလိုအလျောက်ပြောင်းခြင်းကို ရပ်ရန်";
        }
      }
    }

    function clearTimer() {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function startTimer() {
      clearTimer();
      if (paused || document.hidden) {
        return;
      }
      timer = window.setInterval(() => advance(false), 3300);
    }

    function advance(fromUser) {
      index = (index + 1) % letters.length;
      renderLetter(letters[index], true);
      if (fromUser) {
        startTimer();
      }
    }

    renderLetter(letters[index], false);
    updatePauseLabel();
    startTimer();

    button.addEventListener("click", () => advance(true));

    if (pauseButton) {
      pauseButton.addEventListener("click", () => {
        paused = !paused;
        updatePauseLabel();
        if (paused) {
          clearTimer();
        } else {
          startTimer();
        }
      });
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearTimer();
      } else if (!paused) {
        startTimer();
      }
    });

    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", (event) => {
        if (event.matches) {
          paused = true;
          clearTimer();
        } else {
          paused = false;
          startTimer();
        }
        updatePauseLabel();
      });
    }
  }

  initHeader();
  initReveal();
  initHeroWheel();
})();
