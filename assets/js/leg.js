/* Leg.Uz — legal and accounting reference hub (RU / UZ).
   Content lives in leg-data.js; this file only renders it. */
(function () {
  "use strict";

  var data = window.LEG_DATA;
  var root = document.querySelector("[data-leg]");
  if (!data || !root) return;

  var lang = root.getAttribute("data-lang") === "uz" ? "uz" : "ru";
  var PAGE_SIZE = 25;

  var T = {
    ru: {
      placeholder: "Поиск: НСФО 22, аренда, Китай, командировки…",
      searchLabel: "Поиск по документам",
      tabs: { docs: "Документы", topics: "По темам", move: "Переход на НСФО", news: "Что нового" },
      all: "Все",
      found: "Найдено документов: ",
      none: "Ничего не найдено. Попробуйте другое слово или напишите нам.",
      more: "Показать ещё",
      repealed: "Утратил силу ",
      pending: "Вступает в силу ",
      replaced: "Утратит силу ",
      finderLabel: "Какой НСБУ вы сейчас применяете?",
      finderPick: "Выберите стандарт",
      finderYes: "Его заменяет",
      finderFrom: "с",
      finderNo: "В зарегистрированных НСФО отмена этого стандарта пока не указана. Продолжайте применять его и следите за обновлениями.",
      mapTitle: "Что отменяют новые стандарты",
      mapNote: "По текстам приказов об утверждении НСФО на Lex.uz. Показаны только отмены, прямо указанные в приказе.",
      colOld: "Действующий документ",
      colNew: "Новый стандарт",
      colFrom: "С даты",
      nfrsTitle: "Зарегистрированные НСФО",
      allYears: "Все сроки",
      fromYear: "С 01.01.",
      topicsNote: "Темы по официальному классификатору Lex.uz (ОКОЗ). Один документ может входить в несколько тем.",
      general: "Общие вопросы",
      newsTitle: "Недавно зарегистрированные стандарты",
      registered: "зарегистрирован "
    },
    uz: {
      placeholder: "Qidiruv: 22-son MHMS, ijara, Xitoy, xizmat safari…",
      searchLabel: "Hujjatlar bo'yicha qidiruv",
      tabs: { docs: "Hujjatlar", topics: "Mavzular", move: "MHMSga o'tish", news: "Yangiliklar" },
      all: "Barchasi",
      found: "Topilgan hujjatlar: ",
      none: "Hech narsa topilmadi. Boshqa so'zni sinab ko'ring yoki bizga yozing.",
      more: "Yana ko'rsatish",
      repealed: "Kuchini yo'qotgan: ",
      pending: "Kuchga kirish sanasi: ",
      replaced: "Kuchini yo'qotadi: ",
      finderLabel: "Hozir qaysi BHMSni qo'llayapsiz?",
      finderPick: "Standartni tanlang",
      finderYes: "Uning o'rniga",
      finderFrom: "sanadan:",
      finderNo: "Ro'yxatdan o'tgan MHMSlarda bu standartning bekor qilinishi hali ko'rsatilmagan. Uni qo'llashda davom eting va yangilanishlarni kuzating.",
      mapTitle: "Yangi standartlar nimalarni bekor qiladi",
      mapNote: "Lex.uz'dagi MHMSni tasdiqlash buyruqlari matni asosida. Faqat buyruqda to'g'ridan-to'g'ri ko'rsatilgan bekor qilishlar keltirilgan.",
      colOld: "Amaldagi hujjat",
      colNew: "Yangi standart",
      colFrom: "Sanadan",
      nfrsTitle: "Ro'yxatdan o'tgan MHMSlar",
      allYears: "Barcha muddatlar",
      fromYear: "01.01.",
      topicsNote: "Mavzular Lex.uz'ning rasmiy klassifikatori bo'yicha. Bitta hujjat bir nechta mavzuga kirishi mumkin.",
      general: "Umumiy masalalar",
      newsTitle: "Yaqinda ro'yxatdan o'tgan standartlar",
      registered: "ro'yxatdan o'tgan: "
    }
  }[lang];

  var state = { tab: "docs", cat: "all", q: "", limit: PAGE_SIZE, year: "all" };

  /* ---------- helpers ---------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  // Makes ё/е, apostrophe variants and letter case irrelevant to search
  function normalise(value) {
    return String(value || "").toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[\u2018\u2019\u02bb\u02bc'`´]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function reader(doc, className, children) {
    return el("a", { href: "leg-doc.html?doc=" + doc.id[lang], class: className }, children);
  }

  function isPast(date) { // dd.mm.yyyy
    var p = date.split(".");
    return new Date(+p[2], +p[1] - 1, +p[0]) <= new Date();
  }

  function badge(doc) {
    var s = doc.status;
    if (!s) return null;
    var kind = s[0], date = s[1];
    // A future repeal or start date turns into its current meaning once the day arrives
    if (kind === "replaced" && isPast(date)) kind = "repealed";
    if (kind === "pending" && isPast(date)) return null;
    return el("span", { class: "leg-badge leg-badge--" + kind, text: T[kind] + date });
  }

  function row(doc) {
    var meta = [doc.num && doc.num[lang], doc.date].filter(Boolean).join(" · ");
    return reader(doc, "leg-row", [
      el("span", { class: "leg-row__meta", text: meta }),
      el("span", { class: "leg-row__title", text: doc.title[lang] }),
      badge(doc)
    ]);
  }

  var index = data.docs.map(function (doc) {
    return {
      doc: doc,
      hay: normalise([doc.num && doc.num[lang], doc.date, doc.title.ru, doc.title.uz, doc.tags].join(" "))
    };
  });

  function matches() {
    var words = normalise(state.q).split(" ").filter(Boolean);
    return index.filter(function (item) {
      if (state.cat !== "all" && item.doc.cat !== state.cat) return false;
      return words.every(function (word) {
        // Bare numbers must match whole numbers, so "22" does not match 2022
        if (/^\d+$/.test(word)) return new RegExp("(^|\\D)" + word + "(\\D|$)").test(item.hay);
        // Trim long words so Russian and Uzbek endings do not hide matches
        return item.hay.indexOf(word.length >= 6 ? word.slice(0, -2) : word) !== -1;
      });
    });
  }

  /* ---------- views ---------- */

  function docsView() {
    var chips = el("div", { class: "leg-chips", role: "group" },
      [{ id: "all", ru: T.all, uz: T.all }].concat(data.cats).map(function (cat) {
        var b = el("button", {
          type: "button",
          class: "leg-chip" + (state.cat === cat.id ? " is-active" : ""),
          "aria-pressed": state.cat === cat.id ? "true" : "false",
          text: cat[lang]
        });
        b.addEventListener("click", function () {
          state.cat = cat.id;
          state.limit = PAGE_SIZE;
          render();
        });
        return b;
      }));

    var found = matches();
    var list = el("div", { class: "leg-list" }, found.slice(0, state.limit).map(function (item) { return row(item.doc); }));
    var more = null;
    if (found.length > state.limit) {
      more = el("button", { type: "button", class: "btn btn--outline-dark leg-more", text: T.more });
      more.addEventListener("click", function () { state.limit += PAGE_SIZE; render(); });
    }
    return [
      chips,
      el("p", { class: "leg-count", "aria-live": "polite", text: found.length ? T.found + found.length : T.none }),
      list,
      more
    ];
  }

  function nfrsDocs() {
    return data.docs.filter(function (doc) { return doc.cat === "nfrs"; });
  }

  function moveView() {
    var select = el("select", { id: "leg-nsbu", class: "leg-select" },
      [el("option", { value: "", text: T.finderPick })].concat(data.nsbu.map(function (s) {
        return el("option", { value: String(s.n), text: s.num[lang] + " — " + s[lang].replace(" (на узбекском языке)", "") });
      })));
    var answer = el("div", { class: "leg-answer", "aria-live": "polite" });
    select.addEventListener("change", function () {
      answer.textContent = "";
      if (!select.value) return;
      var hit = data.map.filter(function (m) { return m.nsbu === +select.value; })[0];
      if (!hit) {
        answer.appendChild(el("p", { text: T.finderNo }));
        return;
      }
      var target = nfrsDocs().filter(function (doc) { return doc.n === hit.nfrs; })[0];
      answer.appendChild(el("p", {}, [el("strong", { text: T.finderYes + " " + target.num[lang] + " " + T.finderFrom + " " + hit.from })]));
      answer.appendChild(row(target));
    });

    var head = el("tr", {}, [T.colOld, T.colNew, T.colFrom].map(function (h) { return el("th", { scope: "col", text: h }); }));
    var body = el("tbody", {}, data.map.map(function (m) {
      var target = nfrsDocs().filter(function (doc) { return doc.n === m.nfrs; })[0];
      return el("tr", {}, [
        el("td", { "data-label": T.colOld, text: m[lang] }),
        el("td", { "data-label": T.colNew }, [reader(target, "leg-table__link", [document.createTextNode(target.num[lang])])]),
        el("td", { "data-label": T.colFrom, text: m.from })
      ]);
    }));

    var years = ["all"].concat(nfrsDocs().map(function (d) { return d.eff.slice(-4); })
      .filter(function (y, i, a) { return a.indexOf(y) === i; }).sort());
    var yearChips = el("div", { class: "leg-chips", role: "group" }, years.map(function (year) {
      var b = el("button", {
        type: "button",
        class: "leg-chip" + (state.year === year ? " is-active" : ""),
        "aria-pressed": state.year === year ? "true" : "false",
        text: year === "all" ? T.allYears : T.fromYear + year
      });
      b.addEventListener("click", function () { state.year = year; render(); });
      return b;
    }));
    var standards = nfrsDocs().filter(function (d) { return state.year === "all" || d.eff.slice(-4) === state.year; });

    return [
      el("div", { class: "leg-finder" }, [el("label", { for: "leg-nsbu", text: T.finderLabel }), select, answer]),
      el("h2", { class: "leg-h", text: T.mapTitle }),
      el("div", { class: "table-scroll" }, [el("table", { class: "leg-table" }, [el("thead", {}, [head]), body])]),
      el("p", { class: "leg-note", text: T.mapNote }),
      el("h2", { class: "leg-h", text: T.nfrsTitle }),
      yearChips,
      el("div", { class: "leg-list" }, standards.map(row))
    ];
  }

  function newsView() {
    function stamp(d) { return d.date.split(".").reverse().join(""); }
    var recent = nfrsDocs().slice().sort(function (a, b) { return stamp(b).localeCompare(stamp(a)); }).slice(0, 8);
    return [
      el("h2", { class: "leg-h", text: T.newsTitle }),
      el("div", { class: "leg-list" }, recent.map(row))
    ];
  }

  // Classifier headings for which none of our documents has a Russian version on Lex.uz
  // (translated by us), keyed by the start of the code
  var RU_HEADINGS = {
    "09": "Предпринимательство и хозяйственная деятельность",
    "09.07": "Стандартизация. Метрология. Сертификация",
    "09.13": "Градостроительство и архитектура",
    "12": "Информация и информатизация",
    "12.02": "Управление в сфере информации и информатизации. Электронное правительство",
    "13": "Образование. Наука. Культура",
    "13.01": "Образование",
    "19.01": "Общие вопросы межгосударственных отношений"
  };

  // Sections and subsections of the official classifier, in code order
  function buildTopics() {
    var names = {}; // code -> names in the page language, where Lex.uz gives them
    var wanted = lang === "uz" ? /^[^а-яёўқғҳ]*$/i : /^[^ўқғҳ]*[а-яё][^ўқғҳ]*$/i;
    data.docs.forEach(function (doc) {
      (doc.topics[lang] || []).forEach(function (t) {
        if (wanted.test(t[1] + t[2])) names[t[0]] = [t[1], t[2]];
      });
    });
    var sections = {};
    data.docs.forEach(function (doc) {
      var list = (doc.topics[lang] && doc.topics[lang].length) ? doc.topics[lang] : doc.topics[lang === "ru" ? "uz" : "ru"];
      (list || []).forEach(function (t) {
        var name = names[t[0]] || [t[1], t[2]];
        var top = t[0].slice(0, 2);
        var sub = t[0].slice(0, 5);
        var section = sections[top] || (sections[top] = { name: name[0], subs: {} });
        var group = section.subs[sub] || (section.subs[sub] = { name: name[1] || T.general, docs: [] });
        // A heading in the page language replaces one that happened to come first in another
        if (lang === "ru" && RU_HEADINGS[top]) section.name = RU_HEADINGS[top];
        else if (wanted.test(name[0])) section.name = name[0];
        if (lang === "ru" && RU_HEADINGS[sub]) group.name = RU_HEADINGS[sub];
        else if (name[1] && wanted.test(name[1])) group.name = name[1];
        if (group.docs.indexOf(doc) === -1) group.docs.push(doc);
      });
    });
    return sections;
  }

  var topicTree = null;

  function folder(className, title, size, fill) {
    var box = el("details", { class: className }, [
      el("summary", {}, [el("span", { text: title }), el("span", { class: "leg-folder__size", text: String(size) })])
    ]);
    // Rows are created only when a folder is opened
    box.addEventListener("toggle", function () {
      if (box.open && box.childElementCount === 1) fill().forEach(function (node) { box.appendChild(node); });
    });
    return box;
  }

  function topicsView() {
    topicTree = topicTree || buildTopics();
    return [el("p", { class: "leg-count", text: T.topicsNote })].concat(Object.keys(topicTree).sort().map(function (top) {
      var section = topicTree[top];
      var codes = Object.keys(section.subs).sort();
      var all = [];
      codes.forEach(function (c) {
        section.subs[c].docs.forEach(function (d) { if (all.indexOf(d) === -1) all.push(d); });
      });
      return folder("leg-folder", section.name, all.length, function () {
        return codes.map(function (c) {
          var group = section.subs[c];
          return folder("leg-folder leg-folder--sub", group.name, group.docs.length, function () {
            return [el("div", { class: "leg-list" }, group.docs.map(row))];
          });
        });
      });
    }));
  }

  /* ---------- shell ---------- */

  var input = el("input", {
    type: "search", class: "leg-search__input", id: "leg-q",
    placeholder: T.placeholder, "aria-label": T.searchLabel, autocomplete: "off"
  });
  var tabs = el("div", { class: "leg-tabs", role: "tablist" });
  var panel = el("div", { class: "leg-panel", role: "tabpanel" });

  Object.keys(T.tabs).forEach(function (id) {
    var b = el("button", { type: "button", class: "leg-tab", role: "tab", "data-tab": id, text: T.tabs[id] });
    b.addEventListener("click", function () { state.tab = id; render(); });
    tabs.appendChild(b);
  });

  function render() {
    Array.prototype.forEach.call(tabs.children, function (b) {
      var on = b.getAttribute("data-tab") === state.tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var view = state.tab === "topics" ? topicsView() : state.tab === "move" ? moveView() : state.tab === "news" ? newsView() : docsView();
    panel.textContent = "";
    view.forEach(function (node) { if (node) panel.appendChild(node); });
  }

  input.addEventListener("input", function () {
    state.q = input.value;
    state.tab = "docs";
    state.limit = PAGE_SIZE;
    render();
  });

  var query = new URLSearchParams(window.location.search);
  if (query.get("q")) { state.q = input.value = query.get("q"); }
  if (T.tabs[query.get("tab")]) { state.tab = query.get("tab"); }

  root.appendChild(el("div", { class: "leg-search" }, [input]));
  root.appendChild(tabs);
  root.appendChild(panel);
  render();
})();
