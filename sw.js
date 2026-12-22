/* MyUTME service worker — always-fresh app shell, offline fallback, push notifications.
 * Release rule: change CACHE_NAME (e.g. v107 -> v108) every time you upload a new version.
 */
'use strict';

const CACHE_NAME = 'myutme-cache-v123';
const CACHE_PREFIX = 'myutme-cache-';
// Lessons and notes live in their own cache so a release never wipes them.
const CONTENT_CACHE = 'myutme-content-v1';

const REQUIRED_SHELL = ['./index.html', './offline-db.js'];
const OPTIONAL_SHELL = ['./manifest.json', './myutme-community.js', './icon-192.png', './icon-512.png'];
const CORE_RE = /\/(?:index\.html|offline-db\.js|manifest\.json|icon-192\.png|icon-512\.png)$/;
const LESSON_RE = /\/lessons\/(?:[^/]+\/)?[^/]+\.(?:html|woff2|ttf|jpg|png)$/i;
const NOTES_RE = /\/notes-[a-z0-9_-]+\.json$/i;
const QUESTIONS_RE = /\/questions-[a-z0-9_-]+\.json$/i;
const FETCH_TIMEOUT_MS = 5000;
const PAGE_TIMEOUT_MS = 12000;
const FAST_TIMEOUT_MS = 4000; // when a saved copy exists, only wait this long for the network

function absolute(url) { return new URL(url, self.registration.scope).href; }

function timedFetch(request, timeoutMs, cacheMode) {
  if (!timeoutMs || timeoutMs <= 0) return fetch(request, { cache: cacheMode || 'no-store' });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { cache: cacheMode || 'no-store', signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

async function findPreviousResponse(url) {
  const target = absolute(url);
  const keys = await caches.keys();
  for (const name of keys.filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME)) {
    const hit = await (await caches.open(name)).match(target);
    if (hit) return hit;
  }
  return null;
}

async function fetchAndStore(cache, url, timeoutMs) {
  const res = await timedFetch(absolute(url), timeoutMs, 'reload');
  if (!res || !res.ok) throw new Error('HTTP error for ' + url);
  await cache.put(absolute(url), res.clone());
  return res;
}

/* INSTALL: always download the NEW index.html / offline-db.js from the network.
 * The old cache is only a fallback if the network fails (so install still works on a bad connection). */
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const url of REQUIRED_SHELL) {
      try {
        await fetchAndStore(cache, url, 30000);
      } catch (err) {
        const old = await findPreviousResponse(url);
        if (!old) throw err;
        await cache.put(absolute(url), old.clone());
      }
    }
    // Manifest + icons: best effort, so name/icon changes reach the phone.
    await Promise.allSettled(OPTIONAL_SHELL.map(u => fetchAndStore(cache, u, 10000)));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(n => (n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME) ? caches.delete(n) : null));
    await self.clients.claim();
  })());
});

/* Network first (fresh = new versions show immediately), saved copy if offline or slow. */
async function freshFirst(event, request, cacheKey, timeoutMs) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(cacheKey);
  try {
    // With a saved copy, wait only 2.5s for the network to start answering, then use the saved copy.
    const res = await timedFetch(request, cached ? 2500 : timeoutMs, 'no-cache');
    if (res && res.ok) {
      // Save in the background. Never make the page wait for the save (this caused the stuck splash screen).
      event.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}));
      return res;
    }
    if (cached) return cached;
    return res;
  } catch (err) {
    if (cached) return cached;
    throw err;
  }
}

async function notesResponse(request) {
  const u = new URL(request.url);
  const key = u.origin + u.pathname;
  const cache = await caches.open(CONTENT_CACHE);
  const cached = await cache.match(key);
  try {
    const res = await timedFetch(key, cached ? 4000 : 20000, 'no-store');
    if (res && res.ok) { await cache.put(key, res.clone()); return res; }
    if (cached) return cached;
    return res;
  } catch (err) {
    if (cached) return cached;
    throw err;
  }
}

async function questionsResponse(request, event) {
  // Network first (so students always get the latest questions); if the network fails or is slow to answer,
  // use the copy saved from last time so a CBT still opens with a bad connection or offline.
  const u = new URL(request.url);
  const key = u.origin + u.pathname;
  const cache = await caches.open(CONTENT_CACHE);
  const cached = await cache.match(key);
  try {
    const res = await timedFetch(request, cached ? 10000 : 0, 'no-store');
    if (res && res.ok) { event.waitUntil(cache.put(key, res.clone()).catch(() => {})); return res; }
    if (cached) return cached;
    return res;
  } catch (err) {
    if (cached) return cached;
    throw err;
  }
}

async function isRealLesson(res) {
  try { return (await res.clone().text()).indexOf('lesson-content') !== -1; } catch (_) { return false; }
}

async function lessonResponse(request, event) {
  const u = new URL(request.url);
  const key = u.origin + u.pathname;
  const isHtml = /\.html$/i.test(u.pathname);
  const cache = await caches.open(CONTENT_CACHE);
  let cached = await cache.match(key);
  if (!cached) { // one-time carry-over from the old shared cache
    const keys = await caches.keys();
    for (const n of keys.filter(n => n.startsWith(CACHE_PREFIX))) {
      const hit = await (await caches.open(n)).match(key);
      if (hit) { cached = hit; await cache.put(key, hit.clone()); break; }
    }
  }
  const refresh = (async () => {
    const res = await fetch(key, { cache: 'no-cache' });
    if (res && res.ok) {
      if (!isHtml || await isRealLesson(res)) { await cache.put(key, res.clone()); return res; }
      return new Response('Lesson file not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
    return res;
  })();
  if (cached) { event.waitUntil(refresh.catch(() => {})); return cached; }
  return refresh;
}

async function cacheLessons(urls) {
  const cache = await caches.open(CONTENT_CACHE);
  await Promise.allSettled((urls || []).map(async url => {
    const u = new URL(absolute(url));
    if (u.origin !== self.location.origin || !LESSON_RE.test(u.pathname)) return;
    const key = u.origin + u.pathname;
    if (await cache.match(key)) return;
    const res = await fetch(key, { cache: 'no-cache' });
    if (res && res.ok && (!/\.html$/i.test(u.pathname) || await isRealLesson(res))) await cache.put(key, res.clone());
  }));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname;

  if (LESSON_RE.test(pathname)) { event.respondWith(lessonResponse(request, event)); return; }
  if (NOTES_RE.test(pathname)) { event.respondWith(notesResponse(request)); return; }
  if (QUESTIONS_RE.test(pathname)) { event.respondWith(questionsResponse(request, event)); return; }

  const isQuestionFile = /\.json$/i.test(pathname) &&
    /(eng|phy|chm|bio|math|lit|gov|eco|crs|irs|commerce|account|agric|geog|history|subject|question|topic)/i.test(pathname) &&
    !/manifest\.json$/i.test(pathname);

  // Opening the app: fresh index.html from the network, saved copy only if offline/slow.
  if (request.mode === 'navigate') {
    event.respondWith(freshFirst(event, request, absolute('./index.html'), PAGE_TIMEOUT_MS));
    return;
  }

  if (isQuestionFile) return; // question JSON goes straight to the network

  // Core files (index, offline-db, manifest, icons): fresh first.
  // Calls with a ?cb= cache-buster (used by the update checker) are fetched straight from the network.
  if (CORE_RE.test(pathname)) {
    if (url.search) return;
    event.respondWith(freshFirst(event, request, request, FETCH_TIMEOUT_MS));
    return;
  }

  // Everything else (large question files included): never abort early and never make the page
  // wait for the cache write; save a copy in the background for offline use.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const res = await fetch(request, { cache: 'no-store' });
      if (res && res.ok) event.waitUntil(cache.put(request, res.clone()).catch(() => {}));
      return res;
    } catch (err) {
      const cached = await cache.match(request);
      if (cached) return cached;
      throw err;
    }
  })());
});

async function refreshShell() {
  const cache = await caches.open(CACHE_NAME);
  return Promise.allSettled(['./index.html', './offline-db.js', './manifest.json']
    .map(u => fetchAndStore(cache, u, 8000).catch(() => null)));
}

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  else if (data.type === 'CHECK_UPDATE') {
    const port = event.ports && event.ports[0];
    event.waitUntil((async () => {
      let changed = false, ok = false;
      try {
        const cache = await caches.open(CACHE_NAME);
        const before = await cache.match(absolute('./index.html'));
        const beforeText = before ? await before.clone().text() : '';
        await refreshShell();
        const after = await cache.match(absolute('./index.html'));
        const afterText = after ? await after.clone().text() : '';
        changed = beforeText !== afterText; ok = true;
      } catch (_) {}
      if (port) port.postMessage({ ok, changed });
    })());
  }
  else if (data.type === 'CACHE_LESSONS') event.waitUntil(cacheLessons(data.urls));
});

/* Push notifications */
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (_) { payload = { body: event.data ? event.data.text() : '' }; }
  const title = payload.title || 'MyUTME';
  const options = {
    body: payload.body || 'You have a new update from MyUTME.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    data: { url: payload.url || (payload.data && payload.data.url) || './' },
    tag: payload.tag || 'myutme-notification',
    renotify: Boolean(payload.renotify)
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url ? event.notification.data.url : './';
  event.waitUntil((async () => {
    const targetUrl = new URL(target, self.registration.scope).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        try { if (client.navigate) await client.navigate(targetUrl); } catch (_) {}
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
  })());
});
