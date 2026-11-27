/* ==========================================================
   app.js  —  منطق اپ آموزیک
   ساختار صفحه‌ها:  بخش (جزوه/کاربرگ/فلش‌کارت/آزمون) ← فصل ← درس ← محتوا
   بخش‌ها: ۱) ابزارها  ۲) ذخیره‌سازی  ۳) صفحه‌ها  ۴) چاپ  ۵) رویدادها  ۶) به‌روزرسانی
   ========================================================== */
"use strict";

/* ---------- ۱) ابزارها ---------- */
const APP_VERSION = "1.2";
const KEY_SAVED = "amoozik:saved";
const KEY_BEST = "amoozik:best2";

const FA = "۰۱۲۳۴۵۶۷۸۹";
const toFa = (n) => String(n).replace(/\d/g, (d) => FA[d]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* عبارت‌های ریاضی را چپ‌به‌راست نگه می‌دارد تا در متن فارسی به‌هم نریزد */
const MATH_RE = /[۰-۹()/٫٪٬]+(?:\s*[×÷+−\-=:]\s*[۰-۹()/٫٪٬]+)+/g;
/* کسرهای نوشته‌شده مثل ۳/۴ را به‌صورت کسر دو‌طبقه نشان می‌دهد */
const fracify = (s) => s.replace(/([۰-۹]+)\/([۰-۹]+)/g, '<span class="frac"><span class="n">$1</span><span class="d">$2</span></span>');
const fmt = (t) => fracify(esc(t).replace(MATH_RE, (m) => '<span class="math">' + m + "</span>")).replace(/\n/g, "<br>");
const hasFa = (s) => /[\u0622-\u063F\u0641-\u064A\u066E-\u06CC]/.test(s);

/* آدرس صفحه‌ها: go("lessons","ch-demo") ← #lessons--ch-demo  (خالی = خانه) */
const go = (...p) => "#" + (p.length ? p.join("--") : "home");
function currentParts() {
  const h = location.hash.replace(/^#\/?/, "");
  return !h || h === "home" ? [] : h.split(/--|\//).filter(Boolean);
}

const IMG = {
  lessons: "images/jozve.webp", worksheets: "images/tamrin.webp", flashcards: "images/flashcard.webp",
  quiz: "images/azmoon.webp", saved: "images/saved.webp", about: "images/about.webp", home: "images/home.webp"
};
const SECTIONS = {
  lessons: { title: "جزوه", tag: "یاد بگیر", cls: "sec-blue" },
  worksheets: { title: "تمرین و کاربرگ", tag: "تمرین کن", cls: "sec-green" },
  flashcards: { title: "فلش‌کارت", tag: "مرور کن", cls: "sec-yellow" },
  quiz: { title: "آزمون", tag: "خودت رو بسنج", cls: "sec-orange" }
};
const TINTS = ["sec-blue", "sec-green", "sec-yellow", "sec-orange"];
const TABS = [
  { id: "home", label: "خانه", href: go(), img: IMG.home },
  { id: "saved", label: "ذخیره‌ها", href: go("saved"), img: IMG.saved },
  { id: "about", label: "درباره اپ", href: go("about"), img: IMG.about }
];

const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.9-4.7 4.5 1.2 6.4L12 17.4l-5.7 3.1 1.2-6.4-4.7-4.5 6.4-.9z"/></svg>';
const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const PRINT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/></svg>';

const state = { data: null, fcList: [], fcIndex: 0, fcFlipped: false, fcBack: go() };
let quiz = { phase: "start" };

/* ---------- ۲) ذخیره‌سازی روی همین گوشی ---------- */
let savedCache = null;
function getSaved() {
  if (savedCache) return savedCache;
  try { const v = JSON.parse(localStorage.getItem(KEY_SAVED) || "[]"); savedCache = Array.isArray(v) ? v : []; }
  catch (e) { savedCache = []; }
  return savedCache;
}
function putSaved(list) { savedCache = list; try { localStorage.setItem(KEY_SAVED, JSON.stringify(list)); } catch (e) { /* فقط تا بسته‌شدن اپ می‌ماند */ } }
const skey = (type, id) => type + ":" + id;
const isSaved = (type, id) => getSaved().includes(skey(type, id));
function toggleSaved(type, id) {
  const list = getSaved().slice(), k = skey(type, id), i = list.indexOf(k);
  if (i >= 0) list.splice(i, 1); else list.push(k);
  putSaved(list);
  return i < 0;
}
let bestMem = {};
function getBest(scope) {
  try { const v = JSON.parse(localStorage.getItem(KEY_BEST) || "{}"); if (v && typeof v === "object") bestMem = v; } catch (e) { /* از حافظه‌ی موقت */ }
  return typeof bestMem[scope] === "number" ? bestMem[scope] : null;
}
function putBest(scope, n) { bestMem[scope] = n; try { localStorage.setItem(KEY_BEST, JSON.stringify(bestMem)); } catch (e) { /* مهم نیست */ } }

/* ---------- بارگذاری داده‌ها ---------- */
async function loadJSON(name) {
  const res = await fetch("./data/" + name + ".json");
  if (!res.ok) throw new Error("load " + name);
  return res.json();
}
async function loadData() {
  if (state.data) return state.data;
  const [course, lessons, worksheets, flashcards, quizQ] = await Promise.all(["course", "lessons", "worksheets", "flashcards", "quiz"].map(loadJSON));
  state.data = { course, lessons, worksheets, flashcards, quiz: quizQ };
  return state.data;
}
/* کمکی‌های فصل و درس */
const findCh = (d, id) => d.course.chapters.find((c) => c.id === id && c.ready);
const lsIndex = (ch, lsId) => ch.lessons.findIndex((l) => l.id === lsId);
const lsLabel = (ch, lsId) => { const i = lsIndex(ch, lsId); return i < 0 ? "" : "درس " + toFa(ch.lessons[i].num || i + 1) + ": " + ch.lessons[i].title; };
const chapterLabel = (c, ch) => ch.title + " — " + c.book;
const inLs = (arr, ch, ls) => arr.filter((x) => x.chapter === ch.id && (ls === "all" || x.lesson === ls));
const chOf = (d, item) => d.course.chapters.find((c) => c.id === item.chapter);

/* ---------- ۳) ساختن صفحه‌ها ---------- */
const img = (src, cls) => '<img class="' + (cls || "") + '" src="' + src + '" alt="" loading="lazy" decoding="async">';

function starBtn(type, id) {
  const on = isSaved(type, id);
  return '<button type="button" class="star-btn ' + (on ? "on" : "") + '" data-action="toggle-star" data-type="' + type + '" data-id="' + id +
    '" aria-pressed="' + on + '" aria-label="' + (on ? "حذف از ذخیره‌ها" : "ذخیره کردن") + '">' + STAR_SVG + "</button>";
}
function pageHead(title, sub, back, icon) {
  return '<header class="page-head"><a class="back-btn" href="' + (back || go()) + '" aria-label="بازگشت">' + BACK_SVG + "</a><div><h1>" + esc(title) + "</h1>" +
    (sub ? '<p class="sub">' + esc(sub) + "</p>" : "") + "</div>" + (icon ? img(icon, "head-icon") : "") + "</header>";
}

/* --- صفحه‌ی اصلی --- */
function homeView(d) {
  const cards = Object.entries(SECTIONS).map(([k, s], i) =>
    '<a class="home-card ' + s.cls + '" style="--i:' + i + '" href="' + go(k) + '"><img src="' + IMG[k] + '" alt="" width="96" height="96"><span class="t">' +
    s.title + '</span><span class="d">' + s.tag + "</span></a>").join("");
  return '<section class="hero-banner"><div class="hb-text"><span class="hb-chip">' + esc(d.course.book) + '</span><h1 class="hb-title">سلام، خوش اومدی!</h1><p class="hb-sub">امروز می‌خوای چی یاد بگیری؟</p></div>' +
    '<img class="hb-img" src="' + IMG.about + '" alt="" width="120" height="120"><i class="hb-dot d1"></i><i class="hb-dot d2"></i><i class="hb-dot d3"></i></section>' +
    '<div class="home-grid">' + cards + "</div>";
}

/* --- مرحله‌ی ۱: مربع‌های فصل (برای هر چهار بخش) --- */
function chaptersView(d, section) {
  const s = SECTIONS[section];
  const tiles = d.course.chapters.map((ch, i) => {
    const tint = TINTS[i % 4];
    const badge = ch.review ? "مرور" : ch.sample ? "نمونه" : "فصل " + toFa(ch.number);
    if (!ch.ready) {
      return '<button type="button" class="ch-tile locked ' + tint + '" data-action="soon"><span class="ch-badge">' + badge + '</span><span class="ch-title">' + esc(ch.title) + '</span><span class="ch-meta">به‌زودی</span></button>';
    }
    return '<a class="ch-tile ready ' + tint + '" style="--i:' + i + '" href="' + go(section, ch.id) + '"><span class="ch-badge">' + badge + '</span><span class="ch-title">' + esc(ch.title) + '</span><span class="ch-meta">' + toFa(ch.lessons.length) + " درس</span></a>";
  }).join("");
  return pageHead(s.title, d.course.book, go(), IMG[section]) + '<p class="muted pick-hint">فصل مورد نظرت را انتخاب کن:</p><div class="ch-grid">' + tiles + "</div>";
}

/* --- مرحله‌ی ۲: فهرست درس‌های یک فصل --- */
const UNIT = { worksheets: "کاربرگ", flashcards: "کارت", quiz: "سؤال" };
function lessonPickView(d, section, chId) {
  const ch = findCh(d, chId);
  if (!ch) return notFound();
  const s = SECTIONS[section];
  const count = (ls) => section === "worksheets" ? inLs(d.worksheets, ch, ls).length : section === "flashcards" ? inLs(d.flashcards, ch, ls).length : inLs(d.quiz, ch, ls).length;
  const card = (cls, num, title, meta, href, extra) =>
    '<div class="item-card ' + cls + '"><a class="item-main" href="' + href + '"><span class="num">' + num + '</span><span><span class="item-title">' + esc(title) + '</span>' + (meta ? '<span class="fc-mini">' + meta + "</span>" : "") + "</span></a>" + (extra || "") + "</div>";
  let html = pageHead(s.title, ch.title, go(section), IMG[section]) + '<p class="muted pick-hint">درس مورد نظرت را انتخاب کن:</p>';
  if (section === "flashcards" || section === "quiz") {
    html += card("sec-orange all", "★", section === "quiz" ? "آزمون کل فصل" : "مرور همه‌ی کارت‌های فصل", toFa(count("all")) + " " + UNIT[section], go(section, ch.id, "all"));
  }
  html += ch.lessons.map((l, i) => {
    const href = go(section, ch.id, l.id), num = toFa(l.num || i + 1);
    if (section === "lessons") return card(s.cls, num, "درس " + num + ": " + l.title, "", go("lessons", ch.id, l.id), starBtn("lesson", d.lessons.find((x) => x.chapter === ch.id && x.lesson === l.id).id));
    const n = count(l.id);
    return n ? card(s.cls, num, "درس " + num + ": " + l.title, toFa(n) + " " + UNIT[section], href) : card(s.cls + " off", num, "درس " + num + ": " + l.title, "به‌زودی", "#");
  }).join("");
  if (section === "lessons") html += '<button type="button" class="btn ghost wide mt" data-action="print-all-lessons" data-ch="' + ch.id + '">' + PRINT_SVG + "چاپ / ذخیره‌ی کل جزوه‌ی فصل (PDF)</button>";
  return html;
}

/* --- جزوه --- */
function sectionHTML(s) {
  switch (s.type) {
    case "formula":
      return '<div class="box formula">' + s.body.split("\n").map((l) => '<div class="fline ' + (hasFa(l) ? "rtl" : "ltr") + '">' + fracify(esc(l)) + "</div>").join("") + "</div>";
    case "example": return '<div class="box example"><span class="box-label">مثال</span><div>' + fmt(s.body) + "</div></div>";
    case "tip": return '<div class="box tip"><span class="box-label">نکته</span><div>' + fmt(s.body) + "</div></div>";
    default: return '<p class="les-text">' + fmt(s.body) + "</p>";
  }
}
function lessonView(d, chId, lsId) {
  const ch = findCh(d, chId), l = ch && d.lessons.find((x) => x.chapter === chId && x.lesson === lsId);
  if (!l) return notFound();
  const i = lsIndex(ch, lsId), prev = ch.lessons[i - 1], next = ch.lessons[i + 1];
  return pageHead("جزوه", ch.title + " — " + lsLabel(ch, lsId), go("lessons", ch.id), IMG.lessons) +
    '<article class="paper"><div class="paper-title"><h2>' + esc(l.title) + "</h2>" + starBtn("lesson", l.id) + "</div>" + l.sections.map(sectionHTML).join("") + "</article>" +
    '<button type="button" class="btn ghost wide mt" data-action="print-lesson" data-id="' + l.id + '">' + PRINT_SVG + "چاپ / ذخیره PDF این درس</button>" +
    '<div class="pager">' + (prev ? '<a class="btn ghost" href="' + go("lessons", ch.id, prev.id) + '">درس قبلی</a>' : "") +
    (next ? '<a class="btn" href="' + go("lessons", ch.id, next.id) + '">درس بعدی</a>' : '<a class="btn" href="' + go("worksheets", ch.id) + '">برو سراغ تمرین</a>') + "</div>";
}

/* --- کاربرگ --- */
const qHTML = (q) => (q.kind === "expr" ? '<span class="math big">' + fracify(esc(q.q)) + "</span>" : fmt(q.q)) + (q.hint ? '<small class="hint">' + esc(q.hint) + "</small>" : "");
function worksheetListView(d, chId, lsId) {
  const ch = findCh(d, chId);
  if (!ch || lsIndex(ch, lsId) < 0) return notFound();
  const list = inLs(d.worksheets, ch, lsId);
  const cards = list.map((w, i) =>
    '<article class="ws-card sec-green" style="animation-delay:' + i * 60 + 'ms"><div class="ws-top"><a class="ws-title" href="' + go("worksheet", w.id) + '">' + esc(w.title) + "</a>" + starBtn("ws", w.id) + "</div>" +
    '<p class="muted">' + toFa(w.questions.length) + ' سؤال</p><ul class="preview">' + w.questions.slice(0, 2).map((q) => "<li>" + qHTML(q) + "</li>").join("") + '<li class="muted">…</li></ul>' +
    '<div class="btn-row"><a class="btn" href="' + go("worksheet", w.id) + '">مشاهده</a><button type="button" class="btn ghost" data-action="print-ws" data-id="' + w.id + '" data-ans="0">' + PRINT_SVG + "چاپ / PDF</button></div></article>").join("");
  return pageHead("تمرین و کاربرگ", ch.title + " — " + lsLabel(ch, lsId), go("worksheets", ch.id), IMG.worksheets) + (cards || '<p class="muted">برای این درس هنوز کاربرگی نیست.</p>') +
    '<h2 class="group-title">برگه‌های تصویری</h2><div id="sheet-box" data-ls="' + lsId + '"><p class="muted">در حال بررسی…</p></div>';
}
function worksheetView(d, id) {
  const w = d.worksheets.find((x) => x.id === id), ch = w && findCh(d, w.chapter);
  if (!w || !ch) return notFound();
  return pageHead("تمرین و کاربرگ", ch.title + " — " + lsLabel(ch, w.lesson), go("worksheets", ch.id, w.lesson), IMG.worksheets) +
    '<div class="paper-title"><h2 style="font-size:1.2rem;font-weight:800;flex:1">' + esc(w.title) + "</h2>" + starBtn("ws", w.id) + "</div>" +
    '<p class="muted">' + esc(w.description || "") + "</p>" +
    '<ol class="q-list">' + w.questions.map((q) => '<li><div class="q-body">' + qHTML(q) + '</div><div class="line"></div></li>').join("") + "</ol>" +
    '<button type="button" class="btn ghost wide" data-action="toggle-answers" id="ans-btn">دیدن پاسخ‌ها</button>' +
    '<div class="answers" id="answers" hidden><strong>پاسخ‌نامه</strong><ol>' + w.questions.map((q) => "<li>" + fmt(q.a) + "</li>").join("") + "</ol></div>" +
    '<div class="btn-row"><button type="button" class="btn" data-action="print-ws" data-id="' + w.id + '" data-ans="0">' + PRINT_SVG + "چاپ کاربرگ</button>" +
    '<button type="button" class="btn ghost" data-action="print-ws" data-id="' + w.id + '" data-ans="1">چاپ با پاسخ‌نامه</button></div>';
}

/* --- برگه‌های تصویری (عکس کاربرگ‌ها) --- */
const sheetCache = {};
const probe = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(url); i.onerror = () => res(null); i.src = url; });
const probeN = async (base, n) => (await probe(base + n + ".webp")) || (await probe(base + n + ".jpg"));
async function findSheets(chId, lsId) {
  const key = chId + "/" + lsId;
  if (sheetCache[key]) return sheetCache[key];
  const base = "sheets/" + chId + "-" + lsId + "-", found = [];
  const first = await probeN(base, 1);
  if (first) {
    found.push(first);
    for (let n = 2; n <= 400; n += 8) {
      const batch = await Promise.all(Array.from({ length: 8 }, (_, k) => probeN(base, n + k)));
      let stop = false;
      for (const u of batch) { if (!u) { stop = true; break; } found.push(u); }
      if (stop) break;
    }
  }
  sheetCache[key] = found;
  return found;
}
async function fillSheets(chId, lsId) {
  const list = await findSheets(chId, lsId), box = document.getElementById("sheet-box");
  if (!box || box.dataset.ls !== lsId) return;
  box.innerHTML = list.length
    ? '<div class="sheet-grid">' + list.map((u, i) => '<a class="sheet-thumb" href="' + go("sheet", chId, lsId, i + 1) + '"><img src="' + u + '" alt="" loading="lazy" decoding="async"><span>برگه‌ی ' + toFa(i + 1) + "</span></a>").join("") + "</div>" +
      '<button type="button" class="btn ghost wide mt" data-action="print-sheets" data-ch="' + chId + '" data-ls="' + lsId + '">' + PRINT_SVG + "چاپ همه‌ی برگه‌ها</button>"
    : '<p class="muted">هنوز برگه‌ی تصویری برای این درس اضافه نشده است.</p>';
}
async function sheetView(d, chId, lsId, n) {
  const ch = findCh(d, chId);
  if (!ch || lsIndex(ch, lsId) < 0) return notFound();
  const list = await findSheets(chId, lsId);
  if (!(n >= 1 && n <= list.length)) return notFound();
  const link = (k, label, cls) => k >= 1 && k <= list.length ? '<a class="btn ' + cls + '" href="' + go("sheet", chId, lsId, k) + '">' + label + "</a>" : '<span class="btn ' + cls + ' disabled">' + label + "</span>";
  return pageHead("برگه‌ی تصویری", ch.title + " — " + lsLabel(ch, lsId), go("worksheets", chId, lsId), IMG.worksheets) +
    '<div class="sheet-view"><img src="' + list[n - 1] + '" alt="برگه‌ی ' + toFa(n) + '"></div>' +
    '<div class="fc-nav">' + link(n - 1, "قبلی", "ghost") + '<span class="fc-count">' + toFa(n) + " از " + toFa(list.length) + "</span>" + link(n + 1, "بعدی", "") + "</div>" +
    '<div class="btn-row"><button type="button" class="btn" data-action="print-sheets" data-ch="' + chId + '" data-ls="' + lsId + '" data-n="' + n + '">' + PRINT_SVG + "چاپ این برگه</button>" +
    '<button type="button" class="btn ghost" data-action="print-sheets" data-ch="' + chId + '" data-ls="' + lsId + '">چاپ همه‌ی برگه‌ها</button></div>';
}
async function printImages(urls) {
  const pa = document.getElementById("print-area");
  pa.innerHTML = urls.map((u) => '<img class="pr-img" src="' + u + '" alt="">').join("");
  await Promise.all([...pa.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
  window.print();
}

/* --- ابزار آماده‌سازی عکس کاربرگ (کوچک‌کردن عکس‌ها و ساخت ZIP روی خود گوشی) --- */
function toolView(d) {
  const opts = d.course.chapters.filter((c) => c.ready).map((c) => '<option value="' + c.id + '">' + esc((c.review ? "مرور: " : "فصل " + toFa(c.number) + ": ") + c.title) + "</option>").join("");
  const step = (n, title, body) => '<div class="step"><span class="step-n">' + n + "</span><div><b>" + title + "</b>" + body + "</div></div>";
  return pageHead("آماده‌سازی برگه‌ی تصویری", "عکس کاربرگ‌ها را سبک و مرتب می‌کند", go("about"), IMG.worksheets) +
    '<div class="tool">' +
    step("۱", "درس را انتخاب کن", '<select id="tl-ch">' + opts + '</select><select id="tl-ls"></select>') +
    step("۲", "عکس‌های همان درس را انتخاب کن", '<input id="tl-files" type="file" accept="image/*" multiple>') +
    step("۳", "این دکمه را بزن", '<button type="button" class="btn wide" data-action="tool-run">آماده کن</button><div id="tl-out" class="tool-out"></div>') +
    '<details class="adv"><summary>گزینه‌ی پیشرفته (معمولاً لازم نیست)</summary><label>شماره‌ی اولین عکس<input id="tl-start" type="number" min="1" value="1" inputmode="numeric"></label>' +
    '<p class="muted">اگر قبلاً برای همین درس عکس فرستاده‌ای، شماره‌ی بعدی را بنویس. مثلاً اگر ۱۰ عکس فرستاده‌ای بنویس ۱۱.</p></details>' +
    '<div class="box tip"><span class="box-label">بعد از دانلود چه کنم؟</span><div>۱) فایل ZIP را در برنامه‌ی «فایل‌ها» باز کن تا عکس‌ها بیرون بیایند.<br>۲) GitHub را باز کن، وارد پروژه‌ی اپ شو و پوشه‌ی <b class="math">sheets</b> را باز کن.<br>۳) «Add file» ← «Upload files» را بزن، عکس‌ها را انتخاب کن و «Commit changes» را بزن.<br>همین! عکس همه‌ی درس‌ها در همین یک پوشه می‌رود.</div></div></div>';
}
function fillToolLessons() {
  const d = state.data, chSel = document.getElementById("tl-ch"), lsSel = document.getElementById("tl-ls");
  if (!chSel || !lsSel) return;
  const ch = d.course.chapters.find((c) => c.id === chSel.value);
  lsSel.innerHTML = ch.lessons.map((l) => '<option value="' + l.id + '">' + esc(lsLabel(ch, l.id)) + "</option>").join("");
}
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { bmp = await createImageBitmap(file); }
  const MAX = 1800, sc = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  let blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.82)), ext = "webp";
  if (!blob || blob.type !== "image/webp") { blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82)); ext = "jpg"; }
  return { blob, ext };
}
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function makeZip(files) {   // ZIP بدون فشرده‌سازی (عکس‌ها از قبل فشرده‌اند)
  const enc = new TextEncoder(), parts = [], central = [], d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/zip" });
}
async function toolRun() {
  const out = document.getElementById("tl-out"), chId = document.getElementById("tl-ch").value, lsId = document.getElementById("tl-ls").value;
  let n = Math.max(1, parseInt(document.getElementById("tl-start").value, 10) || 1);
  const files = [...document.getElementById("tl-files").files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!files.length) { toast("اول عکس‌ها را انتخاب کن"); return; }
  out.innerHTML = "<p></p>";
  const entries = [], failed = [];
  for (let i = 0; i < files.length; i++) {
    out.firstChild.textContent = "در حال آماده‌سازی عکس " + toFa(i + 1) + " از " + toFa(files.length) + "…";
    try { const { blob, ext } = await shrink(files[i]); entries.push({ name: "sheets/" + chId + "-" + lsId + "-" + n + "." + ext, data: new Uint8Array(await blob.arrayBuffer()), blob }); n++; }
    catch (e) { failed.push(files[i].name); }
  }
  if (!entries.length) { out.innerHTML = '<p class="muted">هیچ عکسی قابل خواندن نبود.</p>'; return; }
  const zip = makeZip(entries), zurl = URL.createObjectURL(zip);
  const total = entries.reduce((s, x) => s + x.data.length, 0);
  out.innerHTML = '<p><b>' + toFa(entries.length) + " عکس آماده شد</b> (حدود " + toFa(Math.round(total / 1024)) + " کیلوبایت). </p>" +
    '<a class="btn wide" download="amoozik-' + chId + "-" + lsId + '.zip" href="' + zurl + '">دانلود ZIP</a>' +
    (failed.length ? '<p class="muted">این فایل‌ها خوانده نشدند: ' + esc(failed.join("، ")) + "</p>" : "") +
    '<p class="muted mt">اگر ZIP باز نشد، عکس‌ها را تک‌تک ذخیره کن:</p><div class="dl-list">' +
    entries.map((x) => '<a class="btn ghost" download="' + x.name.split("/").pop() + '" href="' + URL.createObjectURL(x.blob) + '">' + esc(x.name.split("/").pop()) + "</a>").join("") + "</div>";
}

/* --- فلش‌کارت --- */
function fcRootHTML() {
  const n = state.fcList.length, c = state.fcList[state.fcIndex], last = state.fcIndex === n - 1;
  return '<div class="fc-top"><span class="fc-count">کارت ' + toFa(state.fcIndex + 1) + " از " + toFa(n) + "</span>" + starBtn("fc", c.id) + "</div>" +
    '<div class="fc-stage"><div class="fc-card ' + (state.fcFlipped ? "flipped" : "") + '" id="fc-card" role="button" tabindex="0" data-action="flip" aria-label="کارت: ' + esc(c.front) + ". برای دیدن پشت کارت لمس کن\">" +
    '<div class="face front"><span class="face-tag">سؤال یا اصطلاح</span><p class="fc-text">' + fmt(c.front) + '</p><span class="hint">برای دیدن جواب، کارت را لمس کن</span></div>' +
    '<div class="face back"><span class="face-tag">پاسخ</span><p class="fc-text small">' + fmt(c.back) + "</p></div></div></div>" +
    '<div class="fc-nav"><button type="button" class="btn ghost" data-action="fc-prev"' + (state.fcIndex === 0 ? " disabled" : "") + ">قبلی</button>" +
    '<button type="button" class="btn" data-action="fc-next">' + (last ? "از اول" : "بعدی") + "</button></div>";
}
function flashcardsView(d, chId, lsId, cardId) {
  const ch = findCh(d, chId);
  if (!ch || (lsId !== "all" && lsIndex(ch, lsId) < 0)) return notFound();
  state.fcList = inLs(d.flashcards, ch, lsId); state.fcFlipped = false;
  const idx = cardId ? state.fcList.findIndex((c) => c.id === cardId) : 0;
  state.fcIndex = idx < 0 ? 0 : idx;
  const head = pageHead("فلش‌کارت", ch.title + " — " + (lsId === "all" ? "همه‌ی درس‌ها" : lsLabel(ch, lsId)), go("flashcards", ch.id), IMG.flashcards);
  if (!state.fcList.length) return head + '<p class="muted">برای این درس هنوز کارتی نیست.</p>';
  return head + '<div id="fc-root">' + fcRootHTML() + "</div>";
}

/* --- آزمون --- */
const LETTERS = ["الف", "ب", "ج", "د"];
const opt = (s) => '<span class="math">' + fracify(esc(s)) + "</span>";
function quizTitle() { return quiz.ls === "all" ? "آزمون کل فصل «" + quiz.ch.title + "»" : "آزمون " + lsLabel(quiz.ch, quiz.ls); }
function quizHTML() {
  const qs = quiz.items, n = qs.length;
  if (quiz.phase === "start") {
    const best = getBest(quiz.scope);
    return '<div class="center quiz-hero mt">' + img(IMG.quiz) + '<h2 style="font-size:1.25rem;font-weight:800;line-height:1.7">' + esc(quizTitle()) + "</h2>" +
      '<p class="muted">' + toFa(n) + " سؤال چهارگزینه‌ای. بعد از هر سؤال جواب درست را می‌بینی و در آخر نمره‌ات را می‌گیری.</p>" +
      (best !== null ? '<p class="muted mt">بهترین نمره‌ی تو: <b>' + toFa(best) + " از " + toFa(n) + "</b></p>" : "") +
      (n ? '<button type="button" class="btn wide mt" data-action="quiz-start">شروع آزمون</button>' : '<p class="muted mt">برای این درس هنوز سؤالی نیست.</p>') + "</div>";
  }
  if (quiz.phase === "q") {
    const q = qs[quiz.i], picked = quiz.picks[quiz.i], answered = picked !== undefined;
    const opts = q.options.map((o, k) => {
      const cls = answered ? (k === q.answer ? "correct" : k === picked ? "wrong" : "") : "";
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
  const pct = quiz.score / n;
  const msg = pct >= 0.9 ? "عالی بود! تو استاد این درسی." : pct >= 0.7 ? "خیلی خوب بود! کمی تمرین دیگر کافی است." : pct >= 0.5 ? "بد نبود! یک بار دیگر جزوه و فلش‌کارت‌ها را مرور کن." : "اشکال نداره! با مرور جزوه و فلش‌کارت‌ها دفعه‌ی بعد بهتر می‌شود.";
  const best = getBest(quiz.scope);
  const review = qs.map((q, i) => {
    const p = quiz.picks[i], ok = p === q.answer;
    return '<div class="review ' + (ok ? "good" : "bad") + '"><div class="qt">' + toFa(i + 1) + ". " + fmt(q.question) + "</div><p>" +
      (ok ? "پاسخ تو درست بود: " + opt(q.options[q.answer]) : "پاسخ تو: " + opt(q.options[p]) + " — پاسخ درست: " + opt(q.options[q.answer])) + '</p><p class="muted">' + fmt(q.explanation) + "</p></div>";
  }).join("");
  return '<div class="result-card center"><p class="muted">نمره‌ی تو</p><div class="score">' + toFa(quiz.score) + " از " + toFa(n) + '</div><div class="bar"><i style="width:' + pct * 100 + '%"></i></div><p class="score-msg mt">' + msg + "</p>" +
    (best !== null ? '<p class="muted">بهترین نمره‌ی تو: ' + toFa(best) + " از " + toFa(n) + "</p>" : "") + "</div>" +
    '<div class="btn-row"><button type="button" class="btn" data-action="quiz-start">شروع دوباره</button><a class="btn ghost" href="' + go("flashcards", quiz.ch.id, quiz.ls) + '">مرور فلش‌کارت‌ها</a></div>' +
    '<h2 class="group-title">پاسخ‌های درست</h2>' + review;
}
function quizView(d, chId, lsId) {
  const ch = findCh(d, chId);
  if (!ch || (lsId !== "all" && lsIndex(ch, lsId) < 0)) return notFound();
  quiz = { phase: "start", ch, ls: lsId, scope: ch.id + ":" + lsId, items: inLs(d.quiz, ch, lsId) };
  return pageHead("آزمون", ch.title, go("quiz", ch.id), IMG.quiz) + '<div id="quiz-root">' + quizHTML() + "</div>";
}

/* --- ذخیره‌شده‌ها --- */
function savedView(d) {
  const L = d.lessons.filter((l) => isSaved("lesson", l.id)), W = d.worksheets.filter((w) => isSaved("ws", w.id)), F = d.flashcards.filter((c) => isSaved("fc", c.id));
  const head = pageHead("موارد ذخیره‌شده", "ستاره‌دارهای تو", go(), IMG.saved);
  if (!L.length && !W.length && !F.length) {
    return head + '<div class="empty">' + img(IMG.saved) + '<h2>هنوز چیزی ذخیره نکرده‌ای</h2><p class="muted">روی ستاره‌ی هر درس، کاربرگ یا فلش‌کارت بزن تا اینجا جمع شود.</p></div>';
  }
  const ctx = (it) => { const ch = chOf(d, it); return ch ? '<span class="fc-mini">' + esc(ch.title + " · " + lsLabel(ch, it.lesson)) + "</span>" : ""; };
  const group = (title, n, html) => n ? '<h2 class="group-title">' + title + ' <span class="cnt">' + toFa(n) + "</span></h2>" + html : "";
  const row = (cls, href, inner, type, id) => '<div class="item-card ' + cls + '"><a class="item-main" href="' + href + '">' + inner + "</a>" + starBtn(type, id) + "</div>";
  return head +
    group("جزوه", L.length, L.map((l) => row("sec-blue", go("lessons", l.chapter, l.lesson), "<span><span class=\"item-title\">" + esc(l.title) + "</span>" + ctx(l) + "</span>", "lesson", l.id)).join("")) +
    group("کاربرگ‌ها", W.length, W.map((w) => row("sec-green", go("worksheet", w.id), "<span><span class=\"item-title\">" + esc(w.title) + "</span>" + ctx(w) + "</span>", "ws", w.id)).join("")) +
    group("فلش‌کارت‌ها", F.length, F.map((c) => row("sec-yellow", go("flashcards", c.chapter, c.lesson, c.id), '<span><span class="item-title">' + esc(c.front) + '</span><span class="fc-mini">' + esc(c.back.split("\n")[0]) + "</span></span>", "fc", c.id)).join(""));
}

/* --- درباره --- */
function aboutView(d) {
  return pageHead("درباره اپ", "", go()) +
    '<div class="about"><img class="logo" src="icons/icon-192.png" alt="آیکون آموزیک" width="128" height="128"><h1>آموزیک</h1><p class="slogan">' + esc(d.course.tagline) + "</p>" +
    '<div class="card"><h2>این اپ چیست؟</h2><p>آموزیک یک محیط آموزشی ساده و تعاملی برای دانش‌آموزان دبستانی است که مطالعه، تمرین و مرور درس‌ها را راحت‌تر می‌کند.</p></div>' +
    '<div class="card"><h2>هدف آموزشی</h2><p>همه‌چیز یک‌جا: جزوه، کاربرگ، فلش‌کارت و آزمون، به تفکیک فصل و درس. معلم در کلاس به بخش‌ها ارجاع می‌دهد، دانش‌آموز خودش مرور و تمرین می‌کند و والدین هم می‌توانند کنارش از اپ استفاده کنند.</p></div>' +
    '<div class="card"><h2>محتوای اپ</h2><p>این نسخه شامل فصل‌های کتاب «' + esc(d.course.book) + '» به‌همراه یک فصل مرور است. محتوا نمونه است و بهتر است معلم آن را با کتاب درسی تطبیق دهد. ستاره‌ها و نمره‌ها فقط روی همین گوشی ذخیره می‌شوند.</p></div>' +
    '<p class="mt"><a class="btn ghost" href="' + go("tool") + '">ابزار آماده‌سازی برگه‌ی تصویری (برای سازنده)</a></p>' +
    '<span class="version">نسخه‌ی ' + toFa(APP_VERSION) + "</span></div>";
}

const notFound = () => '<div class="error-box"><h2>این صفحه پیدا نشد</h2><p class="muted">شاید لینک قدیمی باشد.</p><a class="btn" href="' + go() + '">برگرد به خانه</a></div>';
const errorView = () => '<div class="error-box"><h2>اوه! محتوا بارگذاری نشد</h2><p class="muted">اینترنتت را چک کن و دوباره امتحان کن. اگر قبلاً اپ را باز کرده بودی، بدون اینترنت هم باید کار کند.</p><button type="button" class="btn" data-action="reload">تلاش دوباره</button></div>';

/* ---------- مسیریابی ---------- */
const $view = document.getElementById("view");
function renderTabs(active) {
  document.getElementById("tabbar").innerHTML = TABS.map((t) =>
    '<a class="tab ' + (t.id === active ? "active" : "") + '" href="' + t.href + '"' + (t.id === active ? ' aria-current="page"' : "") + '><img src="' + t.img + '" alt="" width="30" height="30"><span>' + t.label + "</span></a>").join("");
}
async function render(keepScroll) {
  const p = currentParts(), sec = p[0] || "home";
  renderTabs(sec === "saved" ? "saved" : sec === "about" ? "about" : "home");
  if (!state.data) $view.innerHTML = '<p class="loading">در حال بارگذاری…</p>';
  try {
    const d = await loadData();
    let html;
    if (SECTIONS[sec] && !p[1]) html = chaptersView(d, sec);
    else if (sec === "lessons") html = p[2] ? lessonView(d, p[1], p[2]) : lessonPickView(d, "lessons", p[1]);
    else if (sec === "worksheets") html = p[2] ? worksheetListView(d, p[1], p[2]) : lessonPickView(d, "worksheets", p[1]);
    else if (sec === "worksheet") html = worksheetView(d, p[1]);
    else if (sec === "sheet") html = await sheetView(d, p[1], p[2], Number(p[3]));
    else if (sec === "tool") html = toolView(d);
    else if (sec === "flashcards") html = p[2] ? flashcardsView(d, p[1], p[2], p[3]) : lessonPickView(d, "flashcards", p[1]);
    else if (sec === "quiz") html = p[2] ? quizView(d, p[1], p[2]) : lessonPickView(d, "quiz", p[1]);
    else if (sec === "home") html = homeView(d);
    else if (sec === "saved") html = savedView(d);
    else if (sec === "about") html = aboutView(d);
    else html = notFound();
    $view.innerHTML = html;
    $view.classList.remove("page-enter"); void $view.offsetWidth; $view.classList.add("page-enter");
    if (!keepScroll) window.scrollTo(0, 0);
    if (sec === "worksheets" && p[2]) fillSheets(p[1], p[2]);
    if (sec === "tool") fillToolLessons();
  } catch (err) { $view.innerHTML = errorView(); }
}

/* ---------- ۴) چاپ و ذخیره PDF ---------- */
function printNow(html) { document.getElementById("print-area").innerHTML = html; setTimeout(() => window.print(), 80); }
window.addEventListener("afterprint", () => { document.getElementById("print-area").innerHTML = ""; });
const printHead = (c, ch) => '<div class="pr-head"><span>آموزیک</span><span>' + esc(chapterLabel(c, ch)) + "</span></div>";
const lessonPrint = (ch, l) => '<section class="pr-lesson"><h2>' + esc(lsLabel(ch, l.lesson)) + "</h2>" + l.sections.map(sectionHTML).join("") + "</section>";
function wsPrint(w, c, ch, withAnswers) {
  return printHead(c, ch) + "<h2>" + esc(w.title) + '</h2><div class="pr-fields"><span>نام و نام خانوادگی:</span><span>تاریخ:</span></div><p>' + esc(w.description || "") + "</p>" +
    w.questions.map((q, i) => '<div class="pr-q"><b>' + toFa(i + 1) + ".</b><div>" + qHTML(q) + "</div></div>").join("") +
    (withAnswers ? '<div class="pr-answers"><h2>پاسخ‌نامه (ویژه‌ی معلم و والدین)</h2><ol>' + w.questions.map((q) => "<li>" + fmt(q.a) + "</li>").join("") + "</ol></div>" : "");
}

/* ---------- ۵) رویدادها ---------- */
let toastTimer;
function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1900); }
const paintFc = () => { document.getElementById("fc-root").innerHTML = fcRootHTML(); };
const paintQuiz = () => { document.getElementById("quiz-root").innerHTML = quizHTML(); };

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
    case "soon": toast("این فصل در نسخه‌ی نمونه نیست و به‌زودی اضافه می‌شود"); break;
    case "print-lesson": { const l = d.lessons.find((x) => x.id === el.dataset.id), ch = chOf(d, l); printNow(printHead(d.course, ch) + lessonPrint(ch, l)); break; }
    case "print-all-lessons": { const ch = findCh(d, el.dataset.ch); printNow(printHead(d.course, ch) + inLs(d.lessons, ch, "all").map((l) => lessonPrint(ch, l)).join("")); break; }
    case "print-ws": { const w = d.worksheets.find((x) => x.id === el.dataset.id); printNow(wsPrint(w, d.course, chOf(d, w), el.dataset.ans === "1")); break; }
    case "toggle-answers": { const box = document.getElementById("answers"); box.hidden = !box.hidden; el.textContent = box.hidden ? "دیدن پاسخ‌ها" : "پنهان کردن پاسخ‌ها"; break; }
    case "flip": state.fcFlipped = !state.fcFlipped; el.classList.toggle("flipped", state.fcFlipped); break;
    case "fc-prev": if (state.fcIndex > 0) { state.fcIndex--; state.fcFlipped = false; paintFc(); } break;
    case "fc-next": state.fcIndex = (state.fcIndex + 1) % state.fcList.length; state.fcFlipped = false; paintFc(); break;
    case "quiz-start": quiz = Object.assign({}, quiz, { phase: "q", i: 0, score: 0, picks: [] }); paintQuiz(); window.scrollTo(0, 0); break;
    case "quiz-pick": {
      if (quiz.picks[quiz.i] !== undefined) break;
      const k = Number(el.dataset.idx); quiz.picks[quiz.i] = k;
      if (k === quiz.items[quiz.i].answer) quiz.score++;
      paintQuiz();
      const fb = document.getElementById("fb"); if (fb) fb.scrollIntoView({ block: "nearest", behavior: "smooth" });
      break;
    }
    case "quiz-next":
      if (quiz.i >= quiz.items.length - 1) {
        quiz.phase = "result";
        const best = getBest(quiz.scope); if (best === null || quiz.score > best) putBest(quiz.scope, quiz.score);
      } else quiz.i++;
      paintQuiz(); window.scrollTo(0, 0);
      break;
    case "print-sheets": {
      const list = sheetCache[el.dataset.ch + "/" + el.dataset.ls] || [], n = Number(el.dataset.n);
      printImages(n ? [list[n - 1]] : list); break;
    }
    case "tool-run": toolRun(); break;
    case "reload": location.reload(); break;
  }
});
document.addEventListener("change", (e) => { if (e.target.id === "tl-ch") fillToolLessons(); });
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#fc-card")) { e.preventDefault(); e.target.click(); }
});
window.addEventListener("hashchange", () => render());
render();

/* ---------- ۶) ثبت service worker و نوار به‌روزرسانی ---------- */
function showUpdate(worker) {
  document.getElementById("update-bar").hidden = false;
  document.getElementById("update-btn").onclick = () => worker.postMessage({ type: "SKIP_WAITING" });
}
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" });
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdate(nw); });
      });
    } catch (err) { /* اگر ثبت نشد، اپ باز هم کار می‌کند ولی آفلاین نمی‌شود */ }
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!hadController || reloading) return; reloading = true; location.reload(); });
}
