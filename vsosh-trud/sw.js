/* ============================================================
   Service worker РґР»СЏ С‚СЂРµРЅР°Р¶С‘СЂР° В«РўСЂСѓРґ (С‚РµС…РЅРѕР»РѕРіРёСЏ) вЂ” Р’СЃРћРЁВ»
   РЎС‚СЂР°С‚РµРіРёСЏ: cache-first РґР»СЏ СЃС‚Р°С‚РёРєРё, network-first РґР»СЏ РґР°РЅРЅС‹С…
   (data/*.js РѕР±РЅРѕРІР»СЏСЋС‚СЃСЏ РїСЂРё РёР·РјРµРЅРµРЅРёРё РІРµСЂСЃРёРё РЅРёР¶Рµ).
   ------------------------------------------------------------
   РџСЂРё РёР·РјРµРЅРµРЅРёРё app.js / styles.css / index.html / data/*.js
   СѓРІРµР»РёС‡СЊС‚Рµ CACHE_VERSION вЂ” СѓСЃС‚Р°СЂРµРІС€РёРµ РєСЌС€Рё Р±СѓРґСѓС‚ СѓРґР°Р»РµРЅС‹.
   ============================================================ */

'use strict';

const CACHE_VERSION = 'vsosh-trud-v20';
const CACHE_NAME = 'vsosh-trud-cache-' + CACHE_VERSION;

const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './data/core.js',
  './data/tech.js',
  './data/home.js',
  './data/theory-extra.js',
  './data/tasks-extra.js',
  './data/trial-figures.js',
  './data/trial.js'
];

/* РЈСЃС‚Р°РЅРѕРІРєР°: РєСЌС€РёСЂСѓРµРј СЃС‚Р°С‚РёРєСѓ */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* РђРєС‚РёРІР°С†РёСЏ: СѓРґР°Р»СЏРµРј СЃС‚Р°СЂС‹Рµ РєСЌС€Рё */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key.indexOf('vsosh-trud-cache-') === 0 && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* Р—Р°РїСЂРѕСЃС‹ */
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  /* API РЅРµ РєСЌС€РёСЂСѓРµРј РЅРёРєРѕРіРґР° */
  if (url.pathname.indexOf('/api/') === 0) return;

  /* РќР°РІРёРіР°С†РёСЏ (HTML) вЂ” network-first СЃ С„РѕР»Р±СЌРєРѕРј РЅР° РєСЌС€, С‡С‚РѕР±С‹ РѕС„Р»Р°Р№РЅ
     РІСЃРµРіРґР° РѕС‚РєСЂС‹РІР°Р»СЃСЏ РіР»Р°РІРЅС‹Р№ СЌРєСЂР°РЅ */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put('./index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html');
      })
    );
    return;
  }

  /* РћСЃС‚Р°Р»СЊРЅР°СЏ СЃС‚Р°С‚РёРєР° вЂ” cache-first */
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && (res.type === 'basic' || res.type === 'cors')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});