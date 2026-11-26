/* ==========================================================
   app.js  —  منطق اپ آموزیک
   بخش‌ها: ۱) ابزارها  ۲) ذخیره‌سازی  ۳) صفحه‌ها  ۴) چاپ  ۵) رویدادها  ۶) به‌روزرسانی
   ========================================================== */
"use strict";

/* ---------- ۱) ابزارها ---------- */
const APP_VERSION = "1.0";            // شماره‌ی نسخه که در صفحه‌ی «درباره» نشان داده می‌شود
const KEY_SAVED = "amoozik:saved";    // کلید ذخیره‌ی ستاره‌دارها در گوشی
const KEY_BEST = "amoozik:best";      // کلید ذخیره‌ی بهترین نمره

const FA = "۰۱۲۳۴۵۶۷۸۹";
const toFa = (n) => String(n).replace(/\d/g, (d) => FA[d]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* عبارت‌های ریاضی (مثل ۲۵ × ۴ = ۱۰۰) را چپ‌به‌راست نگه می‌دارد تا در متن فارسی به‌هم نریزد */
const MATH_RE = /[۰-۹()]+(?:\s*[×÷+−\-=]\s*[۰-۹()]+)+/g;
const fmt = (t) => esc(t).replace(MATH_RE, (m) => '<span class="math">' + m + "</span>").replace(/\n/g, "<br>");
const hasFa = (s) => /[آ-ی]/.test(s);

const IMG = {
  lessons: "images/jozve.webp", worksheets: "images/tamrin.webp", flashcards: "images/flashcard.webp",
  quiz: "images/azmoon.webp", saved: "images/saved.webp", about: "images/about.webp", home: "images/home.webp"
};
/* عنوان و رنگ چهار بخش اصلی */
const SECTIONS = {
  lessons: { title: "جزوه", tag: "یاد بگیر", cls: "sec-blue" },
  worksheets: { title: "تمرین و کاربرگ", tag: "تمرین کن", cls: "sec-green" },
  flashcards: { title: "فلش‌کارت", tag: "مرور کن", cls: "sec-yellow" },
  quiz: { title: "آزمون", tag: "خودت رو بسنج", cls: "sec-orange" }
};
const TABS = [
  { id: "home", label: "خانه", href: "#/", img: IMG.home },
  { id: "saved", label: "ذخیره‌ها", href: "#/saved", img: IMG.saved },
  { id: "about", label: "درباره اپ", href: "#/about", img: IMG.about }
];

const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.9-4.7 4.5 1.2 6.4L12 17.4l-5.7 3.1 1.2-6.4-4.7-4.5 6.4-.9z"/></svg>';
const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const PRINT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/></svg>';

const state = { data: null, fcIndex: 0, fcFlipped: false };
let quiz = { phase: "start" };

/* ---------- ۲) ذخیره‌سازی روی همین گوشی ---------- */
let savedCache = null;
function getSaved() {
  if (savedCache) return savedCache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY_SAVED) || "[]");
    savedCache = Array.isArray(v) ? v : [];
  } catch (e) { savedCache = []; }
  return savedCache;
}
function putSaved(list) {
  savedCache = list;
  try { localStorage.setItem(KEY_SAVED, JSON.stringify(list)); } catch (e) { /* اگر حافظه در دسترس نبود، فقط تا بسته‌شدن اپ می‌ماند */ }
}
const skey = (type, id) => type + ":" + id;
const isSaved = (type, id) => getSaved().includes(skey(type, id));
function toggleSaved(type, id) {
  const list = getSaved().slice(), k = skey(type, id), i = list.indexOf(k);
  if (i >= 0) list.splice(i, 1); else list.push(k);
  putSaved(list);
  return i < 0;
}
function getBest() { try { const v = localStorage.getItem(KEY_BEST); return v === null ? null : Number(v); } catch (e) { return null; } }
function putBest(n) { try { localStorage.setItem(KEY_BEST, String(n)); } catch (e) { /* مهم نیست */ } }

/* ---------- بارگذاری داده‌ها ---------- */
async function loadJSON(name) {
  const res = await fetch("./data/" + name + ".json");
  if (!res.ok) throw new Error("load " + name);
  return res.json();
}
async function loadData() {
  if (state.data) return state.data;
  const [course, lessons, worksheets, flashcards, quizQ] = await Promise.all(
    ["course", "lessons", "worksheets", "flashcards", "quiz"].map(loadJSON)
  );
  state.data = { course, lessons, worksheets, flashcards, quiz: quizQ };
  return state.data;
}
const chapterLabel = (c) => c.chapter + " — " + c.subject + " " + c.grade;

/* ---------- ۳) ساختن صفحه‌ها ---------- */
const img = (src, cls) => '<img class="' + (cls || "") + '" src="' + src + '" alt="" loading="lazy" decoding="async">';

function starBtn(type, id) {
  const on = isSaved(type, id);
  return '<button type="button" class="star-btn ' + (on ? "on" : "") + '" data-action="toggle-star" data-type="' + type + '" data-id="' + id +
    '" aria-pressed="' + on + '" aria-label="' + (on ? "حذف از ذخیره‌ها" : "ذخیره کردن") + '">' + STAR_SVG + "</button>";
}
function pageHead(title, sub, back, icon) {
  return '<header class="page-head"><a class="back-btn" href="' + (back || "#/") + '" aria-label="بازگشت">' + BACK_SVG + "</a><div><h1>" +
    esc(title) + "</h1>" + (sub ? '<p class="sub">' + esc(sub) + "</p>" : "") + "</div>" +
    (icon ? img(icon, "head-icon") : "") + "</header>";
}

function homeView() {
  const cards = Object.entries(SECTIONS).map(([k, s], i) =>
    '<a class="home-card ' + s.cls + '" style="--i:' + i + '" href="#/' + k + '"><img src="' + IMG[k] + '" alt="" width="96" height="96"><span class="t">' +
    s.title + '</span><span class="d">' + s.tag + "</span></a>").join("");
  return '<section class="hero"><h1 class="hero-title">سلام، خوش اومدی!</h1><p class="hero-sub">امروز می‌خوای چی یاد بگیری؟</p></section><div class="home-grid">' + cards + "</div>";
}

/* --- جزوه --- */
function sectionHTML(s) {
  switch (s.type) {
    case "formula":
      return '<div class="box formula">' + s.body.split("\n").map((l) => '<div class="fline ' + (hasFa(l) ? "rtl" : "ltr") + '">' + esc(l) + "</div>").join("") + "</div>";
    case "example":
      return '<div class="box example"><span class="box-label">مثال</span><div>' + fmt(s.body) + "</div></div>";
    case "tip":
      return '<div class="box tip"><span class="box-label">نکته</span><div>' + fmt(s.body) + "</div></div>";
    default:
      return '<p class="les-text">' + fmt(s.body) + "</p>";
  }
}
function lessonsView(d) {
  const items = d.lessons.map((l, i) =>
    '<div class="item-card sec-blue" style="animation-delay:' + i * 60 + 'ms"><a class="item-main" href="#/lessons/' + l.id + '"><span class="num">' + toFa(i + 1) +
    '</span><span class="item-title">' + esc(l.title) + "</span></a>" + starBtn("lesson", l.id) + "</div>").join("");
  return pageHead("جزوه", chapterLabel(d.course), "#/", IMG.lessons) + items +
    '<button type="button" class="btn ghost wide mt" data-action="print-all-lessons">' + PRINT_SVG + "چاپ / ذخیره‌ی کل جزوه (PDF)</button>";
}
function lessonView(d, id) {
  const i = d.lessons.findIndex((l) => l.id === id);
  if (i < 0) return notFound();
  const l = d.lessons[i], prev = d.lessons[i - 1], next = d.lessons[i + 1];
  return pageHead("جزوه", chapterLabel(d.course), "#/lessons", IMG.lessons) +
    '<article class="paper"><div class="paper-title"><h2>' + esc(l.title) + "</h2>" + starBtn("lesson", l.id) + "</div>" +
    l.sections.map(sectionHTML).join("") + "</article>" +
    '<button type="button" class="btn ghost wide mt" data-action="print-lesson" data-id="' + l.id + '">' + PRINT_SVG + "چاپ / ذخیره PDF این درس</button>" +
    '<div class="pager">' +
    (prev ? '<a class="btn ghost" href="#/lessons/' + prev.id + '">درس قبلی</a>' : "") +
    (next ? '<a class="btn" href="#/lessons/' + next.id + '">درس بعدی</a>' : '<a class="btn" href="#/worksheets">برو سراغ تمرین</a>') + "</div>";
}

/* --- کاربرگ --- */
const qHTML = (q) => (q.kind === "expr" ? '<span class="math big">' + esc(q.q) + "</span>" : fmt(q.q)) + (q.hint ? '<small class="hint">' + esc(q.hint) + "</small>" : "");
function worksheetsView(d) {
  const cards = d.worksheets.map((w, i) =>
    '<article class="ws-card sec-green" style="animation-delay:' + i * 60 + 'ms"><div class="ws-top"><a class="ws-title" href="#/worksheets/' + w.id + '">' + esc(w.title) + "</a>" + starBtn("ws", w.id) + "</div>" +
    '<p class="muted">' + toFa(w.questions.length) + " سؤال</p><ul class=\"preview\">" +
    w.questions.slice(0, 2).map((q) => "<li>" + qHTML(q) + "</li>").join("") + '<li class="muted">…</li></ul>' +
    '<div class="btn-row"><a class="btn" href="#/worksheets/' + w.id + '">مشاهده</a><button type="button" class="btn ghost" data-action="print-ws" data-id="' + w.id + '" data-ans="0">' + PRINT_SVG + "چاپ / PDF</button></div></article>").join("");
  return pageHead("تمرین و کاربرگ", chapterLabel(d.course), "#/", IMG.worksheets) + cards;
}
function worksheetView(d, id) {
  const w = d.worksheets.find((x) => x.id === id);
  if (!w) return notFound();
  return pageHead("تمرین و کاربرگ", chapterLabel(d.course), "#/worksheets", IMG.worksheets) +
    '<div class="paper-title"><h2 style="font-size:1.2rem;font-weight:800;flex:1">' + esc(w.title) + "</h2>" + starBtn("ws", w.id) + "</div>" +
    '<p class="muted">' + esc(w.description || "") + "</p>" +
    '<ol class="q-list">' + w.questions.map((q) => '<li><div class="q-body">' + qHTML(q) + '</div><div class="line"></div></li>').join("") + "</ol>" +
    '<button type="button" class="btn ghost wide" data-action="toggle-answers" id="ans-btn">دیدن پاسخ‌ها</button>' +
    '<div class="answers" id="answers" hidden><strong>پاسخ‌نامه</strong><ol>' + w.questions.map((q) => "<li>" + fmt(q.a) + "</li>").join("") + "</ol></div>" +
    '<div class="btn-row"><button type="button" class="btn" data-action="print-ws" data-id="' + w.id + '" data-ans="0">' + PRINT_SVG + "چاپ کاربرگ</button>" +
    '<button type="button" class="btn ghost" data-action="print-ws" data-id="' + w.id + '" data-ans="1">چاپ با پاسخ‌نامه</button></div>';
}

/* --- فلش‌کارت --- */
function fcRootHTML(d) {
  const n = d.flashcards.length, c = d.flashcards[state.fcIndex];
  const last = state.fcIndex === n - 1;
  return '<div class="fc-top"><span class="fc-count">کارت ' + toFa(state.fcIndex + 1) + " از " + toFa(n) + "</span>" + starBtn("fc", c.id) + "</div>" +
    '<div class="fc-stage"><div class="fc-card ' + (state.fcFlipped ? "flipped" : "") + '" id="fc-card" role="button" tabindex="0" data-action="flip" aria-label="کارت: ' + esc(c.front) + ". برای دیدن پشت کارت لمس کن\">" +
    '<div class="face front"><span class="face-tag">سؤال یا اصطلاح</span><p class="fc-text">' + fmt(c.front) + '</p><span class="hint">برای دیدن جواب، کارت را لمس کن</span></div>' +
    '<div class="face back"><span class="face-tag">پاسخ</span><p class="fc-text small">' + fmt(c.back) + "</p></div></div></div>" +
    '<div class="fc-nav"><button type="button" class="btn ghost" data-action="fc-prev"' + (state.fcIndex === 0 ? " disabled" : "") + ">قبلی</button>" +
    '<button type="button" class="btn" data-action="fc-next">' + (last ? "از اول" : "بعدی") + "</button></div>";
}
function flashcardsView(d, id) {
  state.fcFlipped = false;
  const idx = id ? d.flashcards.findIndex((c) => c.id === id) : 0;
  state.fcIndex = idx < 0 ? 0 : idx;
  return pageHead("فلش‌کارت", chapterLabel(d.course), "#/", IMG.flashcards) + '<div id="fc-root">' + fcRootHTML(d) + "</div>";
}

/* --- آزمون --- */
const LETTERS = ["الف", "ب", "ج", "د"];
const opt = (s) => '<span class="math">' + esc(s) + "</span>";
function quizHTML(d) {
  const qs = d.quiz, n = qs.length;
  if (quiz.phase === "start") {
    const best = getBest();
    return '<div class="center quiz-hero mt">' + img(IMG.quiz) + '<h2 style="font-size:1.3rem;font-weight:800">آزمون فصل ' + esc(d.course.chapter) + "</h2>" +
      '<p class="muted">' + toFa(n) + " سؤال چهارگزینه‌ای. بعد از هر سؤال جواب درست را می‌بینی و در آخر نمره‌ات را می‌گیری.</p>" +
      (best !== null ? '<p class="muted mt">بهترین نمره‌ی تو: <b>' + toFa(best) + " از " + toFa(n) + "</b></p>" : "") +
      '<button type="button" class="btn wide mt" data-action="quiz-start">شروع آزمون</button></div>';
  }
  if (quiz.phase === "q") {
    const q = qs[quiz.i], picked = quiz.picks[quiz.i], answered = picked !== undefined;
    const opts = q.options.map((o, k) => {
      let cls = "";
      if (answered) cls = k === q.answer ? "correct" : k === picked ? "wrong" : "";
      return '<button type="button" class="opt ' + cls + '" data-action="quiz-pick" data-idx="' + k + '"' + (answered ? " disabled" : "") + '><span class="letter">' +
        (answered && k === q.answer ? "✓" : answered && k === picked ? "✕" : LETTERS[k]) + "</span>" + opt(o) + "</button>";
    }).join("");
    const ok = picked === q.answer;
    const fb = answered ? '<div class="fb ' + (ok ? "ok" : "no") + '" id="fb"><strong>' + (ok ? "آفرین! درسته." : "این بار نشد، ولی اشکال نداره.") + "</strong>" +
      (ok ? "" : "<div>جواب درست: " + opt(q.options[q.answer]) + "</div>") + "<div>" + fmt(q.explanation) + "</div></div>" +
      '<button type="button" class="btn wide" data-action="quiz-next">' + (quiz.i === n - 1 ? "دیدن نتیجه" : "سؤال بعدی") + "</button>" : "";
    return '<div class="q-meta"><span>سؤال ' + toFa(quiz.i + 1) + " از " + toFa(n) + "</span><span>امتیاز: " + toFa(quiz.score) + '</span></div><div class="bar"><i style="width:' +
      ((quiz.i + (answered ? 1 : 0)) / n * 100) + '%"></i></div><div class="q-card">' + fmt(q.question) + "</div>" + opts + fb;
  }
  /* نتیجه */
  const pct = quiz.score / n;
  const msg = pct >= 0.9 ? "عالی بود! تو استاد ضرب و تقسیمی." : pct >= 0.7 ? "خیلی خوب بود! کمی تمرین دیگر کافی است." : pct >= 0.5 ? "بد نبود! یک بار دیگر جزوه و فلش‌کارت‌ها را مرور کن." : "اشکال نداره! با مرور جزوه و فلش‌کارت‌ها دفعه‌ی بعد بهتر می‌شود.";
  const best = getBest();
  const review = qs.map((q, i) => {
    const p = quiz.picks[i], ok = p === q.answer;
    return '<div class="review ' + (ok ? "good" : "bad") + '"><div class="qt">' + toFa(i + 1) + ". " + fmt(q.question) + "</div><p>" +
      (ok ? "پاسخ تو درست بود: " + opt(q.options[q.answer]) : "پاسخ تو: " + opt(q.options[p]) + " — پاسخ درست: " + opt(q.options[q.answer])) + "</p><p class=\"muted\">" + fmt(q.explanation) + "</p></div>";
  }).join("");
  return '<div class="result-card center"><p class="muted">نمره‌ی تو</p><div class="score">' + toFa(quiz.score) + " از " + toFa(n) + '</div><div class="bar"><i style="width:' + pct * 100 + '%"></i></div><p class="score-msg mt">' + msg + "</p>" +
    (best !== null ? '<p class="muted">بهترین نمره‌ی تو: ' + toFa(best) + " از " + toFa(n) + "</p>" : "") + "</div>" +
    '<div class="btn-row"><button type="button" class="btn" data-action="quiz-start">شروع دوباره</button><a class="btn ghost" href="#/flashcards">مرور فلش‌کارت‌ها</a></div>' +
    '<h2 class="group-title">پاسخ‌های درست</h2>' + review;
}
function quizView(d) {
  quiz = { phase: "start" };
  return pageHead("آزمون", chapterLabel(d.course), "#/", IMG.quiz) + '<div id="quiz-root">' + quizHTML(d) + "</div>";
}

/* --- ذخیره‌شده‌ها --- */
function savedView(d) {
  const L = d.lessons.filter((l) => isSaved("lesson", l.id));
  const W = d.worksheets.filter((w) => isSaved("ws", w.id));
  const F = d.flashcards.filter((c) => isSaved("fc", c.id));
  const head = pageHead("موارد ذخیره‌شده", "ستاره‌دارهای تو", "#/", IMG.saved);
  if (!L.length && !W.length && !F.length) {
    return head + '<div class="empty">' + img(IMG.saved) + "<h2>هنوز چیزی ذخیره نکرده‌ای</h2><p class=\"muted\">روی ستاره‌ی هر درس، کاربرگ یا فلش‌کارت بزن تا اینجا جمع شود.</p></div>";
  }
  const group = (title, n, html) => n ? '<h2 class="group-title">' + title + ' <span class="cnt">' + toFa(n) + "</span></h2>" + html : "";
  const row = (cls, href, inner, type, id) => '<div class="item-card ' + cls + '"><a class="item-main" href="' + href + '">' + inner + "</a>" + starBtn(type, id) + "</div>";
  return head +
    group("جزوه", L.length, L.map((l) => row("sec-blue", "#/lessons/" + l.id, '<span class="item-title">' + esc(l.title) + "</span>", "lesson", l.id)).join("")) +
    group("کاربرگ‌ها", W.length, W.map((w) => row("sec-green", "#/worksheets/" + w.id, '<span class="item-title">' + esc(w.title) + "</span>", "ws", w.id)).join("")) +
    group("فلش‌کارت‌ها", F.length, F.map((c) => row("sec-yellow", "#/flashcards/" + c.id, '<span><span class="item-title">' + esc(c.front) + '</span><span class="fc-mini">' + esc(c.back.split("\n")[0]) + "</span></span>", "fc", c.id)).join(""));
}

/* --- درباره --- */
function aboutView(d) {
  return pageHead("درباره اپ", "", "#/") +
    '<div class="about"><img class="logo" src="icons/icon-192.png" alt="آیکون آموزیک" width="128" height="128"><h1>آموزیک</h1><p class="slogan">' + esc(d.course.tagline) + "</p>" +
    '<div class="card"><h2>این اپ چیست؟</h2><p>آموزیک یک محیط آموزشی ساده و تعاملی برای دانش‌آموزان دبستانی است که مطالعه، تمرین و مرور درس‌ها را راحت‌تر می‌کند.</p></div>' +
    '<div class="card"><h2>هدف آموزشی</h2><p>همه‌چیز یک‌جا: جزوه، کاربرگ، فلش‌کارت و آزمون. معلم در کلاس به بخش‌ها ارجاع می‌دهد، دانش‌آموز خودش مرور و تمرین می‌کند و والدین هم می‌توانند کنارش از اپ استفاده کنند.</p></div>' +
    '<div class="card"><h2>نسخه‌ی نمونه</h2><p>این نسخه یک نمونه‌ی نمایشی است و فقط فصل «' + esc(d.course.chapter) + "» " + esc(d.course.subject) + " " + esc(d.course.grade) + " را دارد. ستاره‌ها و نمره‌ها فقط روی همین گوشی ذخیره می‌شوند.</p></div>" +
    '<span class="version">نسخه‌ی ' + toFa(APP_VERSION) + "</span></div>";
}

const notFound = () => '<div class="error-box"><h2>این صفحه پیدا نشد</h2><p class="muted">شاید لینک قدیمی باشد.</p><a class="btn" href="#/">برگرد به خانه</a></div>';
const errorView = () => '<div class="error-box"><h2>اوه! محتوا بارگذاری نشد</h2><p class="muted">اینترنتت را چک کن و دوباره امتحان کن. اگر قبلاً اپ را باز کرده بودی، بدون اینترنت هم باید کار کند.</p><button type="button" class="btn" data-action="reload">تلاش دوباره</button></div>';

/* ---------- مسیریابی (صفحه‌ها با # در آدرس عوض می‌شوند) ---------- */
const $view = document.getElementById("view");
function currentParts() { return location.hash.replace(/^#/, "").split("/").filter(Boolean); }

function renderTabs(active) {
  document.getElementById("tabbar").innerHTML = TABS.map((t) =>
    '<a class="tab ' + (t.id === active ? "active" : "") + '" href="' + t.href + '"' + (t.id === active ? ' aria-current="page"' : "") + '><img src="' + t.img + '" alt="" width="30" height="30"><span>' + t.label + "</span></a>").join("");
}

async function render(keepScroll) {
  const parts = currentParts(), sec = parts[0] || "home";
  renderTabs(sec === "saved" ? "saved" : sec === "about" ? "about" : "home");
  if (!state.data) $view.innerHTML = '<p class="loading">در حال بارگذاری…</p>';
  try {
    const d = await loadData();
    let html;
    switch (sec) {
      case "home": html = homeView(); break;
      case "lessons": html = parts[1] ? lessonView(d, parts[1]) : lessonsView(d); break;
      case "worksheets": html = parts[1] ? worksheetView(d, parts[1]) : worksheetsView(d); break;
      case "flashcards": html = flashcardsView(d, parts[1]); break;
      case "quiz": html = quizView(d); break;
      case "saved": html = savedView(d); break;
      case "about": html = aboutView(d); break;
      default: html = notFound();
    }
    $view.innerHTML = html;
    $view.classList.remove("page-enter"); void $view.offsetWidth; $view.classList.add("page-enter");
    if (!keepScroll) window.scrollTo(0, 0);
  } catch (err) {
    $view.innerHTML = errorView();
  }
}

/* ---------- ۴) چاپ و ذخیره PDF ---------- */
/* از قابلیت چاپ خود گوشی استفاده می‌کنیم؛ در پنجره‌ی چاپ گزینه‌ی «Save as PDF / ذخیره به‌صورت PDF» را بزن */
function printNow(html) {
  document.getElementById("print-area").innerHTML = html;
  setTimeout(() => window.print(), 80);
}
window.addEventListener("afterprint", () => { document.getElementById("print-area").innerHTML = ""; });
const printHead = (c) => '<div class="pr-head"><span>آموزیک</span><span>' + esc(chapterLabel(c)) + "</span></div>";
const lessonPrint = (l) => '<section class="pr-lesson"><h2>' + esc(l.title) + "</h2>" + l.sections.map(sectionHTML).join("") + "</section>";
function wsPrint(w, c, withAnswers) {
  return printHead(c) + "<h2>" + esc(w.title) + '</h2><div class="pr-fields"><span>نام و نام خانوادگی:</span><span>تاریخ:</span></div><p>' + esc(w.description || "") + "</p>" +
    w.questions.map((q, i) => '<div class="pr-q"><b>' + toFa(i + 1) + ".</b><div>" + qHTML(q) + "</div></div>").join("") +
    (withAnswers ? '<div class="pr-answers"><h2>پاسخ‌نامه (ویژه‌ی معلم و والدین)</h2><ol>' + w.questions.map((q) => "<li>" + fmt(q.a) + "</li>").join("") + "</ol></div>" : "");
}

/* ---------- ۵) رویدادها ---------- */
let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1600);
}
function paintFc() { document.getElementById("fc-root").innerHTML = fcRootHTML(state.data); }
function paintQuiz() { document.getElementById("quiz-root").innerHTML = quizHTML(state.data); }

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const d = state.data, a = el.dataset.action;
  switch (a) {
    case "toggle-star": {
      const on = toggleSaved(el.dataset.type, el.dataset.id);
      el.classList.toggle("on", on); el.setAttribute("aria-pressed", on);
      el.setAttribute("aria-label", on ? "حذف از ذخیره‌ها" : "ذخیره کردن");
      el.classList.remove("pop"); void el.offsetWidth; if (on) el.classList.add("pop");
      toast(on ? "به ذخیره‌ها اضافه شد" : "از ذخیره‌ها حذف شد");
      if (currentParts()[0] === "saved") setTimeout(() => render(true), 350);
      break;
    }
    case "print-lesson": printNow(printHead(d.course) + lessonPrint(d.lessons.find((l) => l.id === el.dataset.id))); break;
    case "print-all-lessons": printNow(printHead(d.course) + d.lessons.map(lessonPrint).join("")); break;
    case "print-ws": printNow(wsPrint(d.worksheets.find((w) => w.id === el.dataset.id), d.course, el.dataset.ans === "1")); break;
    case "toggle-answers": {
      const box = document.getElementById("answers"); box.hidden = !box.hidden;
      el.textContent = box.hidden ? "دیدن پاسخ‌ها" : "پنهان کردن پاسخ‌ها";
      break;
    }
    case "flip": state.fcFlipped = !state.fcFlipped; el.classList.toggle("flipped", state.fcFlipped); break;
    case "fc-prev": if (state.fcIndex > 0) { state.fcIndex--; state.fcFlipped = false; paintFc(); } break;
    case "fc-next": state.fcIndex = (state.fcIndex + 1) % d.flashcards.length; state.fcFlipped = false; paintFc(); break;
    case "quiz-start": quiz = { phase: "q", i: 0, score: 0, picks: [] }; paintQuiz(); window.scrollTo(0, 0); break;
    case "quiz-pick": {
      if (quiz.picks[quiz.i] !== undefined) break;
      const k = Number(el.dataset.idx); quiz.picks[quiz.i] = k;
      if (k === d.quiz[quiz.i].answer) quiz.score++;
      paintQuiz();
      const fb = document.getElementById("fb"); if (fb) fb.scrollIntoView({ block: "nearest", behavior: "smooth" });
      break;
    }
    case "quiz-next":
      if (quiz.i >= d.quiz.length - 1) {
        quiz.phase = "result";
        const best = getBest(); if (best === null || quiz.score > best) putBest(quiz.score);
      } else quiz.i++;
      paintQuiz(); window.scrollTo(0, 0);
      break;
    case "reload": location.reload(); break;
  }
});
/* فلش‌کارت با کلید Enter یا فاصله هم برگردد (برای دسترس‌پذیری) */
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#fc-card")) { e.preventDefault(); e.target.click(); }
});
window.addEventListener("hashchange", () => render());
render();

/* ---------- ۶) ثبت service worker و نوار به‌روزرسانی ---------- */
function showUpdate(worker) {
  const bar = document.getElementById("update-bar");
  bar.hidden = false;
  document.getElementById("update-btn").onclick = () => worker.postMessage({ type: "SKIP_WAITING" });
}
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" });
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdate(nw);
        });
      });
    } catch (err) { /* اگر ثبت نشد، اپ باز هم کار می‌کند ولی آفلاین نمی‌شود */ }
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;   // بار اول نصب نیازی به بارگذاری مجدد نیست
    reloading = true; location.reload();
  });
}
