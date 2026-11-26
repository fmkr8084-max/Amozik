/* ==========================================================
   service-worker.js  —  آفلاین‌کار کردن و به‌روزرسانی اپ
   ----------------------------------------------------------
   مهم: هر بار که هر فایلی از پروژه را عوض کردی (متن، رنگ، JSON، عکس ...)
   عدد نسخه‌ی پایین را یکی بالا ببر (v1 ← v2 ← v3 ...).
   این‌طوری گوشی‌هایی که اپ را نصب کرده‌اند، نسخه‌ی جدید را می‌گیرند.
   ========================================================== */
const CACHE_VERSION = "v1";
const CACHE_NAME = "amoozik-" + CACHE_VERSION;

/* فهرست فایل‌هایی که برای آفلاین بودن ذخیره می‌شوند.
   اگر فایل یا عکس جدیدی به پروژه اضافه کردی، مسیرش را اینجا هم بنویس. */
const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./data/course.json",
  "./data/lessons.json",
  "./data/worksheets.json",
  "./data/flashcards.json",
  "./data/quiz.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./images/jozve.webp",
  "./images/tamrin.webp",
  "./images/flashcard.webp",
  "./images/azmoon.webp",
  "./images/saved.webp",
  "./images/about.webp",
  "./images/home.webp"
  /* اگر فونت اضافه کردی، مسیرش را هم اینجا بنویس، مثلاً: "./fonts/MyFont.woff2" */
];

/* نصب: همه‌ی فایل‌ها را (مستقیم از شبکه، نه از حافظه‌ی قدیمی مرورگر) ذخیره می‌کنیم */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(FILES_TO_CACHE.map((url) => new Request(url, { cache: "reload" })))
    )
  );
  /* عمداً skipWaiting نمی‌زنیم؛ کاربر با زدن دکمه‌ی «به‌روزرسانی» نسخه‌ی جدید را فعال می‌کند */
});

/* فعال‌شدن: کش‌های قدیمی پاک می‌شوند */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("amoozik-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

/* وقتی کاربر دکمه‌ی «به‌روزرسانی» را زد */
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes("/data/")) {
    /* فایل‌های محتوا: اول شبکه، اگر نبود کش (تا محتوای جدید زودتر برسد) */
    event.respondWith(networkFirst(req));
  } else {
    /* بقیه‌ی فایل‌ها: اول کش (سریع و آفلاین) */
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(req, { cache: "no-store" });
    if (fresh && fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await cache.match(req);
    return cached || Response.error();
  }
}

async function cacheFirst(req) {
  const cached = await caches.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(req, fresh.clone());
    }
    return fresh;
  } catch (err) {
    if (req.mode === "navigate") {
      const page = await caches.match("./index.html");
      if (page) return page;
    }
    return Response.error();
  }
}
