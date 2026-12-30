/* Leg.Uz document reader (RU / UZ): loads one act's text and adds contents and search. */
(function () {
  "use strict";

  var data = window.LEG_DATA;
  var root = document.querySelector("[data-leg-doc]");
  if (!data || !root) return;

  var lang = root.getAttribute("data-lang") === "uz" ? "uz" : "ru";
  var base = root.getAttribute("data-base") || "";

  var T = {
    ru: {
      back: "← Все документы", official: "Официальная версия на Lex.uz", checked: "Текст сверен с Lex.uz ",
      contents: "Содержание", find: "Найти в тексте", prev: "Предыдущее совпадение", next: "Следующее совпадение",
      nothing: "Нет совпадений", loading: "Загружаем текст…",
      failed: "Не удалось загрузить текст. Откройте официальную версию на Lex.uz.",
      missing: "Документ не найден. Вернитесь к списку документов.",
      short: "Полный текст этого документа в таком виде на Lex.uz не опубликован. Откройте официальную версию.",
      otherLang: "Полный текст этого документа Lex.uz публикует только на узбекском языке.",
      english: "Полный текст этого документа Lex.uz публикует только на английском языке.",
      copy: "Скопировать ссылку на абзац", version: "O‘zbekcha", repealed: "Утратил силу ", pending: "Вступает в силу ", replaced: "Утратит силу "
    },
    uz: {
      back: "← Barcha hujjatlar", official: "Lex.uz'dagi rasmiy matn", checked: "Matn Lex.uz bilan solishtirilgan: ",
      contents: "Mundarija", find: "Matndan qidirish", prev: "Oldingi moslik", next: "Keyingi moslik",
      nothing: "Moslik topilmadi", loading: "Matn yuklanmoqda…",
      failed: "Matnni yuklab bo'lmadi. Lex.uz'dagi rasmiy matnni oching.",
      missing: "Hujjat topilmadi. Hujjatlar ro'yxatiga qayting.",
      short: "Bu hujjatning to'liq matni Lex.uz'da bunday ko'rinishda e'lon qilinmagan. Rasmiy sahifani oching.",
      otherLang: "Lex.uz bu hujjatning to'liq matnini faqat rus tilida e'lon qilgan.",
      english: "Lex.uz bu hujjatning to'liq matnini faqat ingliz tilida e'lon qilgan.",
      copy: "Xatboshi havolasini nusxalash", version: "Русский", repealed: "Kuchini yo'qotgan: ", pending: "Kuchga kirish sanasi: ", replaced: "Kuchini yo'qotadi: "
    }
  }[lang];

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function isPast(date) {
    var p = date.split(".");
    return new Date(+p[2], +p[1] - 1, +p[0]) <= new Date();
  }

  function badge(doc) {
    if (!doc.status) return null;
    var kind = doc.status[0], date = doc.status[1];
    if (kind === "replaced" && isPast(date)) kind = "repealed";
    if (kind === "pending" && isPast(date)) return null;
    return el("span", { class: "leg-badge leg-badge--" + kind, text: T[kind] + date });
  }

  // Which language a text is in: "ru", "uz" (either alphabet) or "en"
  function textLang(text) {
    var sample = text.slice(0, 6000);
    var latin = (sample.match(/[a-z]/gi) || []).length;
    var cyrillic = (sample.match(/[а-яёўқғҳ]/gi) || []).length;
    if (latin > cyrillic) {
      return (sample.match(/\bthe\b/gi) || []).length * 200 > sample.length ? "en" : "uz";
    }
    var uzbek = (sample.match(/[ўқғҳ]/gi) || []).length;
    return uzbek > 0.01 * cyrillic ? "uz" : "ru";
  }

  var id = new URLSearchParams(window.location.search).get("doc") || "";
  var doc = /^a?-?\d+$/.test(id) && data.docs.filter(function (d) { return d.id.ru === id || d.id.uz === id; })[0];

  var back = el("a", { class: "leg-doc__back", href: "leg.html", text: T.back });
  if (!doc) {
    root.appendChild(back);
    root.appendChild(el("p", { text: T.missing }));
    return;
  }

  var shown = id === doc.id[lang] ? lang : (lang === "ru" ? "uz" : "ru");
  var meta = [doc.num && doc.num[lang], doc.date].filter(Boolean).join(" · ");
  document.title = doc.title[lang].replace(/ \(на (узбекском|английском) языке\)$/, "").slice(0, 80) + " — Leg.Uz";

  var other = null;
  if (doc.id.ru !== doc.id.uz) {
    other = el("a", {
      class: "leg-doc__tool",
      href: lang === "ru" ? "uz/leg-doc.html?doc=" + doc.id.uz : "../leg-doc.html?doc=" + doc.id.ru,
      text: T.version
    });
  }

  var head = el("header", { class: "leg-doc__head" }, [
    back,
    meta ? el("p", { class: "leg-row__meta", text: meta }) : null,
    el("h1", { class: "leg-doc__title", text: doc.title[lang] }),
    badge(doc),
    el("div", { class: "leg-doc__tools" }, [
      el("a", { class: "leg-doc__tool", href: doc.url[shown], target: "_blank", rel: "noopener", text: T.official }),
      other,
      el("span", { class: "leg-note", text: T.checked + data.checked })
    ])
  ]);

  var notice = el("p", { class: "leg-doc__notice" });
  notice.hidden = true;
  var toc = el("details", { class: "leg-toc" }, [el("summary", { text: T.contents })]);
  toc.hidden = true;
  var input = el("input", { type: "search", class: "leg-find__input", placeholder: T.find, "aria-label": T.find, autocomplete: "off" });
  var count = el("span", { class: "leg-find__count", "aria-live": "polite" });
  var prev = el("button", { type: "button", class: "leg-find__btn", "aria-label": T.prev, text: "↑" });
  var next = el("button", { type: "button", class: "leg-find__btn", "aria-label": T.next, text: "↓" });
  var find = el("div", { class: "leg-find" }, [input, count, prev, next]);
  var body = el("article", { class: "leg-text" }, [el("p", { text: T.loading })]);

  root.appendChild(head);
  root.appendChild(notice);
  root.appendChild(el("div", { class: "leg-doc__layout" }, [toc, el("div", { class: "leg-doc__main" }, [find, body])]));

  function say(message) {
    notice.textContent = message;
    notice.hidden = false;
  }

  /* ---------- contents ---------- */

  function buildContents() {
    var heads = body.querySelectorAll(".t-TEXT_HEADER_DEFAULT, .t-CLAUSE_DEFAULT, .t-ACT_TITLE_APPL");
    if (heads.length < 2) return;
    var list = el("ol", { class: "leg-toc__list" });
    Array.prototype.forEach.call(heads, function (h, i) {
      var label = h.textContent.replace(/\s+/g, " ").trim();
      if (!label) return;
      var anchor = h.querySelector("[id]");
      var target = anchor ? anchor.id : "h" + i;
      if (!anchor) h.id = target;
      var level = h.classList.contains("t-CLAUSE_DEFAULT") ? "leg-toc__item--sub" : "leg-toc__item";
      var a = el("a", { href: "#" + target, text: label });
      a.addEventListener("click", function () {
        if (window.matchMedia("(max-width: 959px)").matches) toc.open = false;
      });
      list.appendChild(el("li", { class: level }, [a]));
    });
    toc.appendChild(list);
    toc.hidden = false;
    toc.open = window.matchMedia("(min-width: 960px)").matches;
    root.querySelector(".leg-doc__layout").classList.add("has-toc");
  }

  /* ---------- paragraph marks ---------- */

  // Lex.uz does not number the parts of an article or the paragraphs of a point, so these marks
  // are counted here. They sit beside the text and never become part of it.
  var ARTICLE = /^\s*(?:Статья\s+\d+|\d+(?:\s*-\s*\d+)?\s*[-–]\s*(?:модда|modda)|Article\s+\d+)/i;
  var POINT = /^\d+(?:-\d+)?\.(?!\d)/;

  // Which paragraphs of an article open a new part (the others continue the one before)
  function partStarts(texts) {
    var starts = [], item = null;
    texts.forEach(function (text, i) {
      var before = i ? texts[i - 1] : "";
      // A continuation: it follows a colon, is a numbered, lower-case or dashed item,
      // or is one of a run of items each closed by a semicolon
      starts[i] = !(i && (/:$/.test(before) ||
        /^(?:[a-zа-яёўқғҳ]|\d+(?:-\d+)?\)|[—–-])/.test(text) ||
        (/;$/.test(before) && /;$/.test(text))));
      var found = text.match(/^(\d+)(?:-\d+)?\)/);
      if (!found) return;
      var number = +found[1];
      // A numbered list that carries on after an explanatory paragraph is still the same part
      if (item && number > item.number && !/:$/.test(before)) {
        for (var j = item.at + 1; j <= i; j++) starts[j] = false;
      }
      item = { number: number, at: i };
    });
    return starts;
  }

  function markParagraphs(written) {
    var content = body.firstElementChild;
    if (!content) return;
    var sample = body.textContent.slice(0, 6000);
    var cyrillicUzbek = written === "uz" && (sample.match(/[а-яёўқғҳ]/gi) || []).length > sample.length / 3;
    var label = written === "ru" ? { part: "ч{n}", para: "абз{n}" }
      : written === "en" ? { part: "¶{n}", para: "¶{n}" }
      : cyrillicUzbek ? { part: "{n}-қ", para: "{n}-хб" } : { part: "{n}-q", para: "{n}-xb" };
    var group = [], inArticle = false;

    function put(block, template, n) {
      var anchor = block.firstElementChild;
      if (!anchor || !anchor.id) return;
      var mark = el("button", {
        type: "button", class: "leg-mark", title: T.copy,
        "data-mark": template.replace("{n}", n), "aria-label": T.copy + " " + template.replace("{n}", n)
      });
      mark.addEventListener("click", function () {
        var link = location.origin + location.pathname + location.search + "#" + anchor.id;
        history.replaceState(null, "", "#" + anchor.id);
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(link).then(function () {
          mark.classList.add("is-copied");
          setTimeout(function () { mark.classList.remove("is-copied"); }, 1500);
        }, function () {});
      });
      block.insertBefore(mark, anchor);
      body.classList.add("has-marks");
    }

    function textOf(block) { return block.textContent.replace(/\s+/g, " ").trim(); }

    // Paragraphs under one numbered point: marked only when there is more than one
    function points(blocks) {
      var run = [];
      function done() {
        if (run.length > 1) run.forEach(function (block, i) { put(block, label.para, i + 1); });
        run = [];
      }
      blocks.forEach(function (block) {
        if (POINT.test(textOf(block))) { done(); run.push(block); }
        else if (run.length) run.push(block);
      });
      done();
    }

    function flush() {
      if (!group.length) return;
      // Articles whose paragraphs are numbered "1." have points, not unnumbered parts
      if (inArticle && !POINT.test(textOf(group[0]))) {
        var starts = partStarts(group.map(textOf)), n = 0;
        group.forEach(function (block, i) {
          if (starts[i]) put(block, label.part, ++n);
        });
      } else points(group);
      group = [];
    }

    Array.prototype.slice.call(content.children).forEach(function (block) {
      if (/CLAUSE|ACT_TITLE|TEXT_HEADER|TEXT_BOLD|TEXT_CENTER|SIGNATURE|APPL|ESSENTIAL|ACT_FORM|ACCEPTING/.test(block.className)) {
        flush();
        inArticle = ARTICLE.test(block.textContent);
      } else if (block.className === "t-ACT_TEXT" && textOf(block)) group.push(block);
    });
    flush();
  }

  /* ---------- search inside the text ---------- */

  var hits = [];
  var at = -1;

  // Same length in and out, so match positions stay valid in the original text
  function fold(s) {
    return s.toLowerCase().replace(/ё/g, "е").replace(/[\u2018\u2019\u02bb\u02bc`´]/g, "'");
  }

  function clearHits() {
    hits.forEach(function (mark) {
      var parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    hits = [];
    at = -1;
  }

  function show(i) {
    if (!hits.length) return;
    if (hits[at]) hits[at].classList.remove("is-current");
    at = (i + hits.length) % hits.length;
    hits[at].classList.add("is-current");
    hits[at].scrollIntoView({ block: "center", behavior: "auto" });
    count.textContent = (at + 1) + " / " + hits.length;
  }

  function search() {
    clearHits();
    var term = fold(input.value.trim());
    count.textContent = "";
    if (term.length < 2) return;
    var walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (var n = 0; n < nodes.length && hits.length < 1000; n++) {
      var node = nodes[n];
      var positions = [];
      var hay = fold(node.nodeValue);
      for (var p = hay.indexOf(term); p !== -1; p = hay.indexOf(term, p + term.length)) positions.push(p);
      var found = [];
      // Split from the end so earlier positions stay correct
      for (var k = positions.length - 1; k >= 0; k--) {
        var tail = node.splitText(positions[k]);
        tail.splitText(term.length);
        var mark = el("mark", { class: "leg-hit" });
        tail.parentNode.replaceChild(mark, tail);
        mark.appendChild(tail);
        found.unshift(mark);
      }
      hits = hits.concat(found);
    }
    if (hits.length) show(0);
    else count.textContent = T.nothing;
  }

  var timer;
  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(search, 300);
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); show(at + (e.shiftKey ? -1 : 1)); }
  });
  prev.addEventListener("click", function () { show(at - 1); });
  next.addEventListener("click", function () { show(at + 1); });

  /* ---------- load ---------- */

  fetch(base + "assets/leg/" + id + ".html")
    .then(function (response) {
      if (!response.ok) throw new Error(response.status);
      return response.text();
    })
    .then(function (html) {
      // Our own pre-cleaned copy of the act (see scripts/leg/texts.pl)
      body.innerHTML = html;
      Array.prototype.forEach.call(body.querySelectorAll("img[data-file]"), function (img) {
        img.src = base + "assets/leg/img/" + img.getAttribute("data-file");
      });
      var written = textLang(body.textContent);
      if (doc.short[shown]) say(T.short);
      else {
        if (written === "en") say(T.english);
        else if (written !== lang) say(T.otherLang);
      }
      // Some cross-references on Lex.uz point to places that no longer exist there either:
      // keep the words, drop the dead link
      Array.prototype.forEach.call(body.querySelectorAll('a[href*="#b"]'), function (a) {
        var parts = a.getAttribute("href").match(/^(?:leg-doc\.html\?doc=(a?-?\d+))?#(b-?\d+)$/);
        if (parts && (!parts[1] || parts[1] === id) && !document.getElementById(parts[2])) {
          a.replaceWith(document.createTextNode(a.textContent));
        }
      });
      markParagraphs(written);
      buildContents();
      if (window.location.hash.length > 1) {
        var target = document.getElementById(window.location.hash.slice(1));
        if (target) target.scrollIntoView({ block: "start", behavior: "auto" });
      }
    })
    .catch(function () {
      body.textContent = "";
      say(doc.short[shown] ? T.short : T.failed);
    });
})();
