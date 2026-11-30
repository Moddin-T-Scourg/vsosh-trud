(function () {
  'use strict';

  var MODULES = Array.isArray(window.MODULES) ? window.MODULES : [];
  var CHEATSHEET = Array.isArray(window.CHEATSHEET) ? window.CHEATSHEET : [];
  var THEORY_EXTRA = window.THEORY_EXTRA || {};
  var TASKS_EXTRA = window.TASKS_EXTRA || {};

  MODULES.forEach(function (m) {
    var extra = THEORY_EXTRA[m.id];
    if (Array.isArray(extra) && extra.length) m.theory = (m.theory || []).concat(extra);
    var more = TASKS_EXTRA[m.id];
    if (Array.isArray(more) && more.length) m.tasks = (m.tasks || []).concat(more);
  });

  var GROUPS = {
    core: { label: 'Общая часть', short: 'Общая часть', desc: 'Вопросы, которые встречаются в заданиях обоих профилей' },
    tech: { label: 'Профиль ТТТТ', short: 'ТТТТ', desc: 'Техника, технологии и техническое творчество' },
    home: { label: 'Профиль КДДТ', short: 'КДДТ', desc: 'Культура дома, дизайн и технологии' }
  };

  var TYPE_LABEL = {
    single: 'Один ответ',
    multi: 'Несколько ответов',
    truefalse: 'Верно / неверно',
    match: 'Соответствие',
    order: 'Последовательность',
    classify: 'Классификация',
    number: 'Расчёт',
    short: 'Короткий ответ'
  };

  var PROFILE_KEY = 'vsosh-trud-profile-v1';
  var ROLE_KEY = 'vsosh-trud-role-v1';
  var TRIAL_HISTORY_KEY = 'vsosh-trud-trial-history-v1';
  var MISTAKES_KEY = 'vsosh-trud-mistakes-v1';
  var PLAN_KEY = 'vsosh-trud-plan-v1';
  var FAVORITES_KEY = 'vsosh-trud-favorites-v1';
  var SURVEY_KEY = 'vsosh-trud-survey-v1';
  var SCHEDULE_KEY = 'vsosh-trud-schedule-v1';
  var REMINDED_KEY = 'vsosh-trud-reminded-v1';
  var MODERN_KEY = 'vsosh-trud-modern-v11';
  var role = 'user';
  var profile = 'tech';
  var trialHistory = [];   // журнал попыток пробного тура
  var mistakeBank = [];    // «Мои ошибки»: неверно решённые задания
  var favoriteIds = [];    // избранное в банке заданий
  var prepPlan = null;     // план подготовки
  var survey = null;       // ответы начального опроса обучающегося
  var schedule = null;     // расписание занятий: { slots:[{day,from,mins}], remind: 20, on: true }
  var modernApplied = {};  // реестр внедрённых модернизаций
  var OWNER_TASK_KEY = 'vsosh-trud-owner-task-count-v1';
  var ownerTaskCountOn = false;
  function loadOwnerTaskCount() {
    try { ownerTaskCountOn = localStorage.getItem(OWNER_TASK_KEY) === 'on'; } catch (e) { ownerTaskCountOn = false; }
  }
  function saveOwnerTaskCount() {
    try { localStorage.setItem(OWNER_TASK_KEY, ownerTaskCountOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
  }
  function loadProfile() {
    try {
      var p = localStorage.getItem(PROFILE_KEY);
      if (p === 'tech' || p === 'home') profile = p;
    } catch (e) { /* sandboxed preview */ }
  }
  function saveProfile() {
    try { localStorage.setItem(PROFILE_KEY, profile); } catch (e) { /* ignore */ }
    syncToServer();
  }

  /* ---------------- site session (server-backed) ---------------- */
  var SESSION_KEY = 'vsosh-trud-site-session-v1';
  var SITE_MODE = 'file';
  var SESSION = null; // { id, name, role, token }
  var OWNER_DEVICE = false;
  (function () {
    try {
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        var h = location.hostname || '';
        OWNER_DEVICE = h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
      }
    } catch (e) { /* ignore */ }
  })();

  function siteEnabled() {
    try { return location.protocol === 'http:' || location.protocol === 'https:'; } catch (e) { return false; }
  }

  /* ---------------- local JSON helpers (with server mirror) ---------------- */
  function lsGetJson(key, def) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return def;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? def : v;
    } catch (e) { return def; }
  }
  function lsSetJson(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  /* ---------- авто-бэкап localStorage (раз в сутки) ----------
     Копия всех ключей проекта в vsosh-trud-backup-vX. При следующем
     запуске, если основной прогресс пуст, а бэкап есть — предложим
     восстановить из ближайшей копии (см. restoreLocalBackup). */
  var LOCAL_BACKUP_KEY = 'vsosh-trud-backup-v1';
  var LOCAL_BACKUP_LAST = 'vsosh-trud-backup-last-v1';
  function localBackupKeys() {
    return ['vsosh-trud-progress-v1', 'vsosh-trud-achievements-v1', 'vsosh-trud-settings-v1',
      'vsosh-trud-mistakes-v1', 'vsosh-trud-favorites-v1', 'vsosh-trud-plan-v1',
      'vsosh-trud-survey-v1', 'vsosh-trud-schedule-v1', 'vsosh-trud-trial-history-v1',
      'vsosh-trud-modern-v11', 'vsosh-trud-owner-task-count-v1'];
  }
  function runLocalBackupTick() {
    try {
      var last = 0;
      try { last = Number(localStorage.getItem(LOCAL_BACKUP_LAST)) || 0; } catch (e) { /* ignore */ }
      if (last && Date.now() - last < 20 * 3600 * 1000) return;
      var snap = {};
      localBackupKeys().forEach(function (k) {
        try { snap[k] = localStorage.getItem(k); } catch (e) { /* ignore */ }
      });
      snap._at = new Date().toISOString();
      lsSetJson(LOCAL_BACKUP_KEY, snap);
      try { localStorage.setItem(LOCAL_BACKUP_LAST, String(Date.now())); } catch (e) { /* ignore */ }
    } catch (e) { /* бэкап не критичен */ }
  }
  function localBackupAvailable() {
    try { return !!localStorage.getItem(LOCAL_BACKUP_KEY); } catch (e) { return false; }
  }
  function restoreLocalBackup() {
    try {
      var raw = localStorage.getItem(LOCAL_BACKUP_KEY);
      if (!raw) { toast('Резервная копия не найдена'); return false; }
      var snap = JSON.parse(raw);
      if (!snap || typeof snap !== 'object') { toast('Резервная копия повреждена'); return false; }
      var restored = 0;
      localBackupKeys().forEach(function (k) {
        if (snap[k] !== undefined && snap[k] !== null) {
          try { localStorage.setItem(k, snap[k]); restored++; } catch (e) { /* ignore */ }
        }
      });
      toast('Восстановлено из резервной копии (' + restored + ' разделов)');
      return true;
    } catch (e) { toast('Не удалось восстановить из резервной копии'); return false; }
  }
  function mirrorData() {
    if (!siteEnabled() || !SESSION) return;
    api('PUT', '/data', {
      trialHistory: trialHistory,
      mistakes: mistakeBank,
      favorites: favoriteIds,
      plan: prepPlan || null,
      survey: survey || null,
      schedule: schedule || null,
      modern: modernApplied
    }, function () { /* тихо */ });
  }
  function loadMine() {
    trialHistory = lsGetJson(TRIAL_HISTORY_KEY, []);
    mistakeBank = lsGetJson(MISTAKES_KEY, []);
    favoriteIds = lsGetJson(FAVORITES_KEY, []);
    prepPlan = lsGetJson(PLAN_KEY, null);
    survey = lsGetJson(SURVEY_KEY, null);
    schedule = lsGetJson(SCHEDULE_KEY, null);
    modernApplied = lsGetJson(MODERN_KEY, {});
    if (!Array.isArray(trialHistory)) trialHistory = [];
    if (!Array.isArray(mistakeBank)) mistakeBank = [];
    if (!Array.isArray(favoriteIds)) favoriteIds = [];
  }
  /* Загрузить персональные данные с сервера (журнал, ошибки, избранное, план) */
  function fetchMine() {
    if (!siteEnabled() || !SESSION) return;
    api('GET', '/me', null, function (err, status, data) {
      if (err || status !== 200 || !data) return;
      if (Array.isArray(data.trialHistory)) { trialHistory = data.trialHistory; lsSetJson(TRIAL_HISTORY_KEY, trialHistory); }
      if (Array.isArray(data.mistakes)) { mistakeBank = data.mistakes; lsSetJson(MISTAKES_KEY, mistakeBank); }
      if (Array.isArray(data.favorites)) { favoriteIds = data.favorites; lsSetJson(FAVORITES_KEY, favoriteIds); }
      if (data.plan && typeof data.plan === 'object') { prepPlan = data.plan; lsSetJson(PLAN_KEY, prepPlan); }
      if (data.survey && typeof data.survey === 'object') { survey = data.survey; lsSetJson(SURVEY_KEY, survey); }
      if (data.schedule && typeof data.schedule === 'object') { schedule = data.schedule; lsSetJson(SCHEDULE_KEY, schedule); }
      refreshSidebar();
      scheduleTick();
      if (typeof routeState !== 'undefined' && routeState && routeState.type === 'schedule' && viewEl && viewEl.innerHTML) {
        try { renderRoute(routeState); } catch (e) { /* ignore */ }
      }
    });
  }
  function apiUrl(path) { return '/api' + path; }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        SESSION = JSON.parse(raw);
        /* старые сессии без токена недействительны */
        if (!SESSION.token) SESSION = null;
      }
    } catch (e) { /* ignore */ }
  }
  function writeSession(s) {
    SESSION = s || null;
    try {
      if (SESSION) localStorage.setItem(SESSION_KEY, JSON.stringify(SESSION));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* ignore */ }
  }

  function api(method, path, body, cb) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, apiUrl(path), true);
    xhr.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
    if (SESSION && SESSION.token) xhr.setRequestHeader('Authorization', 'Bearer ' + SESSION.token);
    else if (body && body.token) xhr.setRequestHeader('Authorization', 'Bearer ' + body.token);
    xhr.onload = function () {
      var data = null;
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { /* ignore */ }
      cb(null, xhr.status, data);
    };
    xhr.onerror = function () { cb(new Error('Сеть недоступна')); };
    if (body && body.token) delete body.token;
    xhr.send(body ? JSON.stringify(body) : null);
  }

  function currentRole() {
    if (SESSION) return SESSION.role;
    return role; // legacy user/admin — в сайт-режиме не используется
  }

  function loadRole() {
    try {
      var r = localStorage.getItem(ROLE_KEY);
      if (r === 'user' || r === 'admin') role = r;
    } catch (e) { /* sandboxed preview */ }
    readSession();
  }
  function saveRole() {
    try { localStorage.setItem(ROLE_KEY, role); } catch (e) { /* ignore */ }
  }

  var THEME_KEY = 'vsosh-trud-theme-v1';
  var THEME_VARS_KEY = 'vsosh-trud-theme-vars-v1';
  var THEME_MODE_KEY = 'vsosh-trud-theme-mode-v1';
  var CD_TIME_KEY = 'vsosh-trud-cd-time-v1';

  var CD_TIME_LABEL = { past: 'Прошлое', present: 'Настоящее', future: 'Будущее' };
  var CD_TIME_NOTE = {
    past: 'Прошлое — тёплая винтажная палитра',
    present: 'Настоящее — исходный стиль зоны',
    future: 'Будущее — неон и сетка'
  };
  var cdTime = 'present';
  var BASE_THEMES = [
    { id: 'light', label: 'Светлая', full: 'Светлая тема' },
    { id: 'dark', label: 'Тёмная', full: 'Тёмная тема' },
    { id: 'chemical', label: 'Chemical Plant', full: 'Chemical Plant Zone' },
    { id: 'green', label: 'Green Hill', full: 'Green Hill Zone' }
  ];

  /* Дополнительные темы оформления (не зоны Sonic): 9 пресетов */
  function extraTheme(id, label, mode, a, b, c, bg1, bg2) {
    var t = zoneTheme(id, 'Своя тема', label, mode, a, b, c, bg1, bg2);
    t.extra = true;
    return t;
  }
  var EXTRA_THEMES = [
    extraTheme('ex-neon', 'Неон', 'dark', '#22d3ee', '#a855f7', '#f472b6', '#0a0620', '#03020a'),
    extraTheme('ex-lavender', 'Лаванда', 'light', '#8b5cf6', '#d946ef', '#6366f1', '#f5f0ff', '#fdf6ff'),
    extraTheme('ex-ocean', 'Океан', 'dark', '#0ea5e9', '#14b8a6', '#6366f1', '#04212e', '#020d13'),
    extraTheme('ex-ash', 'Пепел', 'light', '#64748b', '#94a3b8', '#475569', '#f1f5f9', '#e2e8f0'),
    extraTheme('ex-mars', 'Марс', 'dark', '#f97316', '#ef4444', '#eab308', '#200a06', '#0b0302'),
    extraTheme('ex-forest', 'Лес', 'light', '#16a34a', '#15803d', '#0f766e', '#eefaf0', '#e4f5e8'),
    extraTheme('ex-peach', 'Персик', 'light', '#fb7185', '#f97316', '#fbbf24', '#fff3ec', '#fdeee4'),
    extraTheme('ex-amber', 'Янтарь', 'light', '#d97706', '#b45309', '#92400e', '#fdf3e1', '#f9ead0'),
    extraTheme('ex-night', 'Ночь', 'dark', '#818cf8', '#38bdf8', '#a5b4fc', '#0b1026', '#04060f')
  ];

  function zoneTheme(id, game, label, mode, a, b, c, bg1, bg2) {
    var dark = mode === 'dark';
    var ink = dark ? '#eef4ff' : '#16233a';
    function soft(hex, pct) { return 'color-mix(in srgb, ' + hex + ' ' + pct + '%, transparent)'; }
    function mix(hex, pct, base) { return 'color-mix(in srgb, ' + hex + ' ' + pct + '%, ' + base + ')'; }
    return {
      id: id, game: game, label: label, full: label + ' · ' + game, mode: mode, zone: true,
      vars: {
        '--paper': bg1,
        '--surface': dark ? mix('#ffffff', 12, bg1) : '#ffffff',
        '--surface-2': dark ? mix('#ffffff', 22, bg1) : mix('#ffffff', 55, bg1),
        '--ink': ink,
        '--ink-2': mix(ink, 72, bg1),
        '--ink-3': mix(ink, 52, bg1),
        '--line': dark ? soft(ink, 18) : soft(ink, 14),
        '--line-2': dark ? soft(ink, 10) : soft(ink, 7),
        '--blue': a, '--blue-d': a, '--blue-soft': soft(a, 14),
        '--teal': b, '--teal-soft': soft(b, 14),
        '--rose': c, '--rose-soft': soft(c, 14),
        '--green': dark ? '#34d399' : '#15803d',
        '--green-soft': dark ? soft('#34d399', 14) : soft('#15803d', 12),
        '--red': dark ? '#f87171' : '#b42318',
        '--red-soft': dark ? soft('#f87171', 14) : soft('#b42318', 12),
        '--amber': dark ? '#fbbf24' : '#b45309',
        '--amber-soft': dark ? soft('#fbbf24', 12) : soft('#b45309', 12),
        '--cyan': b, '--pink': c,
        '--lime': dark ? '#a3e635' : '#4d7c0f',
        '--violet': a,
        '--accent-grad': 'linear-gradient(100deg, ' + a + ', ' + b + ')',
        '--hero-bg': 'radial-gradient(620px 380px at 88% -10%, ' + soft(b, 26) + ', transparent 62%), linear-gradient(160deg, ' + (dark ? bg1 : '#ffffff') + ', ' + bg2 + ')',
        '--body-bg': 'radial-gradient(900px 520px at 50% -10%, ' + soft(a, 18) + ', transparent 62%), linear-gradient(180deg, ' + bg1 + ', ' + bg2 + ')',
        '--tc-core': a, '--tc-tech': b, '--tc-home': c,
        '--shadow-sm': dark ? '0 1px 0 rgba(255,255,255,.03),0 10px 24px -20px rgba(0,0,0,.8)' : '0 1px 2px rgba(16,24,40,.06)',
        '--shadow': dark ? '0 24px 54px -34px rgba(0,0,0,.9)' : '0 22px 50px -32px rgba(16,24,40,.35)'
      }
    };
  }

  var ZONE_THEMES = [
    zoneTheme('s1-green-hill', 'Sonic 1', 'Green Hill', 'light', '#16a34a', '#0284c7', '#b45309', '#e9f7d5', '#f7fffb'),
    zoneTheme('s1-marble', 'Sonic 1', 'Marble', 'light', '#7c3aed', '#b45309', '#0f766e', '#f3e8ff', '#fdf6ec'),
    zoneTheme('s1-spring-yard', 'Sonic 1', 'Spring Yard', 'dark', '#8b5cf6', '#fbbf24', '#22d3ee', '#1a1033', '#0b0618'),
    zoneTheme('s1-labyrinth', 'Sonic 1', 'Labyrinth', 'dark', '#14b8a6', '#2563eb', '#84cc16', '#062b2f', '#04141c'),
    zoneTheme('s1-star-light', 'Sonic 1', 'Star Light', 'dark', '#60a5fa', '#fbbf24', '#38bdf8', '#0b1533', '#060a1c'),
    zoneTheme('s1-scrap-brain', 'Sonic 1', 'Scrap Brain', 'dark', '#84cc16', '#a855f7', '#ef4444', '#1b1220', '#0a0710'),
    zoneTheme('s1-final', 'Sonic 1', 'Final Zone', 'dark', '#ef4444', '#f59e0b', '#94a3b8', '#1a0a0d', '#080305'),

    zoneTheme('s2-emerald-hill', 'Sonic 2', 'Emerald Hill', 'light', '#22c55e', '#0ea5e9', '#f59e0b', '#e8fbe1', '#f2fbff'),
    zoneTheme('s2-chemical-plant', 'Sonic 2', 'Chemical Plant', 'dark', '#ff3ec8', '#22e6ff', '#8b5cf6', '#0a0f2b', '#050818'),
    zoneTheme('s2-aquatic-ruin', 'Sonic 2', 'Aquatic Ruin', 'dark', '#2dd4bf', '#b45309', '#38bdf8', '#072a2b', '#031417'),
    zoneTheme('s2-casino-night', 'Sonic 2', 'Casino Night', 'dark', '#a855f7', '#3b82f6', '#fbbf24', '#170d33', '#07051a'),
    zoneTheme('s2-hill-top', 'Sonic 2', 'Hill Top', 'light', '#65a30d', '#92400e', '#0ea5e9', '#f2f8dc', '#fef8ec'),
    zoneTheme('s2-mystic-cave', 'Sonic 2', 'Mystic Cave', 'dark', '#92400e', '#7c3aed', '#14b8a6', '#1c1108', '#0a0603'),
    zoneTheme('s2-oil-ocean', 'Sonic 2', 'Oil Ocean', 'dark', '#65a30d', '#0f766e', '#f97316', '#161a06', '#070a02'),
    zoneTheme('s2-metropolis', 'Sonic 2', 'Metropolis', 'dark', '#22d3ee', '#3b82f6', '#f472b6', '#071a2e', '#030914'),
    zoneTheme('s2-sky-chase', 'Sonic 2', 'Sky Chase', 'light', '#38bdf8', '#f59e0b', '#f472b6', '#e6f6ff', '#f8fdff'),
    zoneTheme('s2-wing-fortress', 'Sonic 2', 'Wing Fortress', 'dark', '#94a3b8', '#3b82f6', '#f87171', '#131a25', '#070b12'),
    zoneTheme('s2-death-egg', 'Sonic 2', 'Death Egg', 'dark', '#94a3b8', '#ef4444', '#fbbf24', '#171a20', '#08090c'),

    zoneTheme('s3-angel-island', 'Sonic 3', 'Angel Island', 'light', '#16a34a', '#0ea5e9', '#f59e0b', '#e7f8dd', '#eef9ff'),
    zoneTheme('s3-hydrocity', 'Sonic 3', 'Hydrocity', 'dark', '#2563eb', '#2dd4bf', '#8b5cf6', '#081a3a', '#030a18'),
    zoneTheme('s3-marble-garden', 'Sonic 3', 'Marble Garden', 'light', '#8b5cf6', '#0f766e', '#d97706', '#f1e9ff', '#eefaf6'),
    zoneTheme('s3-carnival-night', 'Sonic 3', 'Carnival Night', 'dark', '#a855f7', '#f472b6', '#facc15', '#1a0c2e', '#070312'),
    zoneTheme('s3-ice-cap', 'Sonic 3', 'Ice Cap', 'light', '#38bdf8', '#2dd4bf', '#64748b', '#e6f7ff', '#f7fdff'),
    zoneTheme('s3-launch-base', 'Sonic 3', 'Launch Base', 'dark', '#f97316', '#94a3b8', '#3b82f6', '#201208', '#0a0603'),

    zoneTheme('sk-mushroom-hill', 'Sonic & Knuckles', 'Mushroom Hill', 'light', '#16a34a', '#92400e', '#f59e0b', '#edf9df', '#fdf6e9'),
    zoneTheme('sk-flying-battery', 'Sonic & Knuckles', 'Flying Battery', 'dark', '#94a3b8', '#facc15', '#38bdf8', '#151a22', '#070a0f'),
    zoneTheme('sk-sandopolis', 'Sonic & Knuckles', 'Sandopolis', 'light', '#d97706', '#0f766e', '#92400e', '#fdf0d5', '#f7f3e6'),
    zoneTheme('sk-lava-reef', 'Sonic & Knuckles', 'Lava Reef', 'dark', '#ef4444', '#f97316', '#7c3aed', '#1e0a08', '#0a0302'),
    zoneTheme('sk-hidden-palace', 'Sonic & Knuckles', 'Hidden Palace', 'dark', '#3b82f6', '#8b5cf6', '#22d3ee', '#0b1033', '#04061a'),
    zoneTheme('sk-sky-sanctuary', 'Sonic & Knuckles', 'Sky Sanctuary', 'light', '#38bdf8', '#2dd4bf', '#64748b', '#eef8ff', '#fbfeff'),
    zoneTheme('sk-death-egg', 'Sonic & Knuckles', 'Death Egg', 'dark', '#94a3b8', '#ef4444', '#fbbf24', '#171a20', '#08090c'),

    zoneTheme('cd-palmtree-panic', 'Sonic CD', 'Palmtree Panic', 'light', '#22c55e', '#0ea5e9', '#f59e0b', '#e8fbe4', '#eefaff'),
    zoneTheme('cd-collision-chaos', 'Sonic CD', 'Collision Chaos', 'light', '#ec4899', '#8b5cf6', '#2dd4bf', '#fde8f4', '#f3ecff'),
    zoneTheme('cd-tidal-tempest', 'Sonic CD', 'Tidal Tempest', 'dark', '#14b8a6', '#2563eb', '#84cc16', '#06282a', '#031215'),
    zoneTheme('cd-quartz-quadrant', 'Sonic CD', 'Quartz Quadrant', 'light', '#d97706', '#92400e', '#0f766e', '#fdf1d8', '#f8f0e3'),
    zoneTheme('cd-wacky-workbench', 'Sonic CD', 'Wacky Workbench', 'light', '#f472b6', '#facc15', '#22d3ee', '#fdeaf3', '#fdfbe6'),
    zoneTheme('cd-stardust-speedway', 'Sonic CD', 'Stardust Speedway', 'dark', '#a855f7', '#f472b6', '#22d3ee', '#150a2b', '#060312'),
    zoneTheme('cd-metallic-madness', 'Sonic CD', 'Metallic Madness', 'dark', '#84cc16', '#94a3b8', '#ef4444', '#141c0b', '#060902'),

    zoneTheme('man-green-hill', 'Sonic Mania', 'Green Hill', 'light', '#16a34a', '#0284c7', '#b45309', '#e9f7d5', '#f7fffb'),
    zoneTheme('man-chemical-plant', 'Sonic Mania', 'Chemical Plant', 'dark', '#ff3ec8', '#22e6ff', '#8b5cf6', '#0a0f2b', '#050818'),
    zoneTheme('man-studiopolis', 'Sonic Mania', 'Studiopolis', 'dark', '#f472b6', '#22d3ee', '#fbbf24', '#1a0a1e', '#07030a'),
    zoneTheme('man-flying-battery', 'Sonic Mania', 'Flying Battery', 'dark', '#94a3b8', '#facc15', '#38bdf8', '#151a22', '#070a0f'),
    zoneTheme('man-press-garden', 'Sonic Mania', 'Press Garden', 'light', '#22d3ee', '#f472b6', '#3b82f6', '#e7fbff', '#fdf0f8'),
    zoneTheme('man-stardust-speedway', 'Sonic Mania', 'Stardust Speedway', 'dark', '#a855f7', '#f472b6', '#22d3ee', '#150a2b', '#060312'),
    zoneTheme('man-hydrocity', 'Sonic Mania', 'Hydrocity', 'dark', '#2563eb', '#2dd4bf', '#8b5cf6', '#081a3a', '#030a18'),
    zoneTheme('man-mirage-saloon', 'Sonic Mania', 'Mirage Saloon', 'light', '#f97316', '#8b5cf6', '#d97706', '#fdf0e3', '#f6eefe'),
    zoneTheme('man-oil-ocean', 'Sonic Mania', 'Oil Ocean', 'dark', '#65a30d', '#0f766e', '#f97316', '#161a06', '#070a02'),
    zoneTheme('man-lava-reef', 'Sonic Mania', 'Lava Reef', 'dark', '#ef4444', '#f97316', '#7c3aed', '#1e0a08', '#0a0302'),
    zoneTheme('man-metallic-madness', 'Sonic Mania', 'Metallic Madness', 'dark', '#84cc16', '#94a3b8', '#ef4444', '#141c0b', '#060902'),
    zoneTheme('man-titanic-monarch', 'Sonic Mania', 'Titanic Monarch', 'dark', '#7c3aed', '#ef4444', '#22d3ee', '#140a26', '#05020d')
  ];
  function blendHex(hex, target, pct) {
    function rgb(h) {
      h = String(h || '').replace('#', '');
      if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      if (h.length !== 6) return [0, 0, 0];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    var a = rgb(hex), b = rgb(target), out = '#';
    for (var i = 0; i < 3; i++) {
      var n = Math.max(0, Math.min(255, Math.round(a[i] + (b[i] - a[i]) * pct)));
      out += ('0' + n.toString(16)).slice(-2);
    }
    return out;
  }
  function cdVariant(z, period) {
    var blue = z.vars['--blue'], teal = z.vars['--teal'], rose = z.vars['--rose'];
    var a, b, c, bg1, bg2, mode;
    if (period === 'past') {
      mode = 'light';
      a = blendHex(blue, '#a5794a', 0.46);
      b = blendHex(teal, '#7c8b6a', 0.36);
      c = blendHex(rose, '#b0895a', 0.42);
      bg1 = blendHex(z.vars['--paper'], '#f4e8d3', 0.7);
      bg2 = blendHex('#fffaf1', blue, 0.04);
    } else {
      mode = 'dark';
      a = blendHex(blue, '#22e6ff', 0.12);
      b = blendHex(teal, '#22e6ff', 0.26);
      c = blendHex(rose, '#ff3ec8', 0.12);
      bg1 = blendHex(z.vars['--paper'], '#07142f', 0.7);
      bg2 = blendHex('#02060f', blue, 0.05);
    }
    var v = zoneTheme('cd-' + z.id + '-' + period, 'Sonic CD', z.label, mode, a, b, c, bg1, bg2);
    if (period === 'past') {
      v.vars['--body-bg'] += ', repeating-linear-gradient(0deg, rgba(120,90,50,.035) 0 1px, transparent 1px 4px)';
    } else {
      v.vars['--hero-bg'] += ', repeating-linear-gradient(90deg, rgba(34,230,255,.07) 0 1px, transparent 1px 54px), repeating-linear-gradient(0deg, rgba(255,62,200,.05) 0 1px, transparent 1px 54px)';
      v.vars['--body-bg'] += ', repeating-linear-gradient(90deg, rgba(34,230,255,.045) 0 1px, transparent 1px 64px)';
    }
    return v.vars;
  }
  ZONE_THEMES.forEach(function (z) {
    if (z.game !== 'Sonic CD') return;
    z.cd = true;
    z.periods = {
      present: z.vars,
      past: cdVariant(z, 'past'),
      future: cdVariant(z, 'future')
    };
  });
  var THEMES = BASE_THEMES.concat(ZONE_THEMES);
  function currentSeason() {
    var m = new Date().getMonth();
    if (m === 11 || m <= 1) return 'winter';
    if (m <= 4) return 'spring';
    if (m <= 7) return 'summer';
    return 'autumn';
  }
  var SEASON_LABEL = { winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень' };
  var SEASON_ADJ = { winter: 'зимняя', spring: 'весенняя', summer: 'летняя', autumn: 'осенняя' };
  var SEASON_WHEN = { winter: 'зимой', spring: 'весной', summer: 'летом', autumn: 'осенью' };
  function seasonTheme(id, season, label, a, b, c, bg1, bg2) {
    var t = zoneTheme(id, 'Сезон', label, 'light', a, b, c, bg1, bg2);
    t.season = season;
    t.full = 'Сезонная тема: ' + label;
    return t;
  }
  var SEASON_THEMES = [
    seasonTheme('season-winter', 'winter', 'Зима', '#2563eb', '#0891b2', '#64748b', '#eef7ff', '#ffffff'),
    seasonTheme('season-spring', 'spring', 'Весна', '#16a34a', '#ec4899', '#0ea5e9', '#f0fdf4', '#fdf2f8'),
    seasonTheme('season-summer', 'summer', 'Лето', '#0284c7', '#f59e0b', '#16a34a', '#eaf8ff', '#fffbe6'),
    seasonTheme('season-autumn', 'autumn', 'Осень', '#b45309', '#9f1239', '#d97706', '#fdf1de', '#f7e3c4')
  ];
  THEMES = THEMES.concat(SEASON_THEMES);
  THEMES = THEMES.concat(EXTRA_THEMES);
  var theme = 'chemical';
  var appliedThemeVars = [];

  function themeExists(id) {
    return THEMES.some(function (t) { return t.id === id; });
  }
  function themeIsCd() {
    var t = THEMES.filter(function (x) { return x.id === theme; })[0];
    return !!(t && t.cd);
  }
  function themeVars(t) {
    if (!t.cd) return t.vars;
    return (t.periods && t.periods[cdTime]) || t.vars;
  }
  function loadCdTime() {
    try {
      var v = localStorage.getItem(CD_TIME_KEY);
      if (v === 'past' || v === 'present' || v === 'future') cdTime = v;
    } catch (e) { /* sandboxed preview */ }
  }
  function saveCdTime() {
    try { localStorage.setItem(CD_TIME_KEY, cdTime); } catch (e) { /* ignore */ }
    syncToServer();
  }
  function themeLabel() {
    var t = THEMES.filter(function (x) { return x.id === theme; })[0];
    if (!t) return 'Chemical Plant Zone';
    return t.cd ? t.full + ' · ' + CD_TIME_LABEL[cdTime] : t.full;
  }
  function loadTheme() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      if (themeExists(t)) theme = t;
      var current = 'season-' + currentSeason();
      if (theme.indexOf('season-') === 0 && theme !== current) {
        theme = current;
        saveTheme();
      }
    } catch (e) { /* sandboxed preview */ }
  }
  function saveTheme() {
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
    syncToServer();
  }
  function clearThemeVars() {
    var root = document.documentElement;
    appliedThemeVars.forEach(function (k) {
      try { root.style.removeProperty(k); } catch (e) { /* ignore */ }
    });
    appliedThemeVars = [];
    try {
      root.style.colorScheme = '';
      root.removeAttribute('data-theme-kind');
      root.removeAttribute('data-cd-time');
      localStorage.removeItem(THEME_VARS_KEY);
      localStorage.removeItem(THEME_MODE_KEY);
    } catch (e) { /* ignore */ }
  }
  function applyTheme() {
    var t = THEMES.filter(function (x) { return x.id === theme; })[0] || BASE_THEMES[0];
    var root = document.documentElement;
    try {
      clearThemeVars();
      root.setAttribute('data-theme', t.id);
      if (!t.zone) return;
      var vars = themeVars(t);
      var stored = {};
      Object.keys(vars).forEach(function (k) {
        root.style.setProperty(k, vars[k]);
        appliedThemeVars.push(k);
        stored[k] = vars[k];
      });
      root.setAttribute('data-theme-kind', 'zone');
      if (t.cd) root.setAttribute('data-cd-time', cdTime);
      else root.removeAttribute('data-cd-time');
      root.style.colorScheme = t.mode;
      try {
        localStorage.setItem(THEME_VARS_KEY, JSON.stringify(stored));
        localStorage.setItem(THEME_MODE_KEY, t.mode);
      } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  var SETTINGS_KEY = 'vsosh-trud-settings-v1';
  var SETTING_DEFAULTS = { achievements: true, zones: true, seasons: true, holidays: true, snow: true, ringSound: true };
  var settings = Object.assign({}, SETTING_DEFAULTS);
  function loadSettings() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        Object.keys(SETTING_DEFAULTS).forEach(function (k) {
          if (typeof parsed[k] === 'boolean') settings[k] = parsed[k];
        });
      }
    } catch (e) { /* sandboxed preview */ }
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
    syncToServer();
  }

  /* ---------------- звук кольца (Sonic 1) ----------------
     При верном ответе — короткий «звон» кольца (высокая синусоида
     с быстрым спадом и лёгкой вибрато-модуляцией), как в Classic Sonic. */
  var _ringCtx = null;
  function playRingSound() {
    try {
      if (!settings.ringSound) return;
      if (typeof window.AudioContext === 'undefined' && typeof window.webkitAudioContext === 'undefined') return;
      if (!_ringCtx) {
        _ringCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (_ringCtx.state === 'suspended') _ringCtx.resume();
      var t = _ringCtx.currentTime;
      var osc = _ringCtx.createOscillator();
      var gain = _ringCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(988, t);
      osc.frequency.exponentialRampToValueAtTime(1319, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(932, t + 0.14);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(_ringCtx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    } catch (e) { /* звук не критичен */ }
  }
  function normalizeThemeBySettings() {
    var t = THEMES.filter(function (x) { return x.id === theme; })[0];
    if (!t || !t.zone || t.extra) return;
    var blocked = t.season ? !settings.seasons : !settings.zones;
    if (blocked) {
      theme = 'chemical';
      saveTheme();
    }
  }

  /* ---------------- holidays and snow ---------------- */
  var HOLIDAY_MODE_KEY = 'vsosh-trud-holiday-mode-v1';
  var HOLIDAY_DISMISS_KEY = 'vsosh-trud-holiday-dismissed-v1';
  var SNOW_KEY = 'vsosh-trud-snow-v1';
  var HOLIDAYS = [
    { id: 'new-year', title: 'Новый год', short: 'Новый год', until: 'Нового года', mark: '✦',
      start: [11, 10], end: [0, 5], day: [0, 1], a: '#ffd166', b: '#22d3ee', themeId: 'ex-night',
      lead: 'Гирлянды, снег и новогоднее настроение' },
    { id: 'christmas', title: 'Рождество Христово', short: 'Рождество', until: 'Рождества', mark: '★',
      start: [0, 6], end: [0, 8], day: [0, 7], a: '#ffd166', b: '#8ec5ff', themeId: 'ex-ocean',
      lead: 'Тихий вечер и рождественская звезда' },
    { id: 'defender', title: 'День защитника Отечества', short: '23 февраля', until: '23 февраля', mark: '★',
      start: [1, 15], end: [1, 24], day: [1, 23], a: '#d4af37', b: '#2f6b4f', themeId: 'ex-forest',
      lead: 'Строгий праздник силы и ответственности' },
    { id: 'women', title: 'Международный женский день', short: '8 Марта', until: '8 Марта', mark: '✿',
      start: [2, 1], end: [2, 9], day: [2, 8], a: '#ff8fc7', b: '#7bd88f', themeId: 'ex-peach',
      lead: 'Весенние цветы и тёплые слова' },
    { id: 'labour', title: 'Праздник Весны и Труда', short: '1 Мая', until: '1 Мая', mark: '✹',
      start: [3, 24], end: [4, 1], day: [4, 1], a: '#ff6b6b', b: '#7bd88f', themeId: 'ex-forest',
      lead: 'Весна, труд и общее дело' },
    { id: 'victory', title: 'День Победы', short: '9 Мая', until: '9 Мая', mark: '★',
      start: [4, 2], end: [4, 10], day: [4, 9], a: '#ffb703', b: '#d90429', themeId: 'ex-mars',
      lead: 'Память, благодарность и георгиевская лента' },
    { id: 'russia', title: 'День России', short: '12 июня', until: '12 июня', mark: '◆',
      start: [5, 5], end: [5, 13], day: [5, 12], a: '#3b82f6', b: '#ef4444', themeId: 'ex-neon',
      lead: 'День страны и её символов' },
    { id: 'unity', title: 'День народного единства', short: '4 ноября', until: '4 ноября', mark: '✦',
      start: [9, 28], end: [10, 5], day: [10, 4], a: '#d90429', b: '#3b82f6', themeId: 'ex-lavender',
      lead: 'Единство и общая история' }
  ];
  var holidayMode = 'auto';
  var holidayThemeMode = 'auto'; // 'auto' | 'off' | id праздника
  var snowOn = false;
  var HOLIDAY_THEME_KEY = 'vsosh-trud-holiday-theme-v1';

  function holidayById(id) {
    return HOLIDAYS.filter(function (h) { return h.id === id; })[0] || null;
  }
  function loadHolidayMode() {
    try {
      var v = localStorage.getItem(HOLIDAY_MODE_KEY);
      holidayMode = v === 'auto' || holidayById(v) ? v : 'auto';
    } catch (e) { holidayMode = 'auto'; }
    try {
      var t = localStorage.getItem(HOLIDAY_THEME_KEY);
      holidayThemeMode = t === 'off' || holidayById(t) ? t : 'auto';
    } catch (e) { holidayThemeMode = 'auto'; }
  }
  function saveHolidayMode() {
    try { localStorage.setItem(HOLIDAY_MODE_KEY, holidayMode); } catch (e) { /* ignore */ }
    try { localStorage.setItem(HOLIDAY_THEME_KEY, holidayThemeMode); } catch (e) { /* ignore */ }
    syncToServer();
  }
  function loadSnow() {
    try { snowOn = localStorage.getItem(SNOW_KEY) === 'on'; } catch (e) { snowOn = false; }
  }
  function saveSnow() {
    try { localStorage.setItem(SNOW_KEY, snowOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
    syncToServer();
  }
  function holidayWindow(h, d) {
    var n = (d.getMonth() + 1) * 100 + d.getDate();
    var s = (h.start[0] + 1) * 100 + h.start[1];
    var e = (h.end[0] + 1) * 100 + h.end[1];
    return s <= e ? n >= s && n <= e : n >= s || n <= e;
  }
  function autoHoliday(d) {
    for (var i = 0; i < HOLIDAYS.length; i++) {
      if (holidayWindow(HOLIDAYS[i], d)) return HOLIDAYS[i];
    }
    return null;
  }
  function holidaySeasonYear(h, d) {
    if (h.id === 'new-year' && d.getMonth() === 11) return d.getFullYear() + 1;
    return d.getFullYear();
  }
  function holidayDismissed(h, d) {
    try {
      var raw = localStorage.getItem(HOLIDAY_DISMISS_KEY);
      var v = raw ? JSON.parse(raw) : null;
      return !!(v && v.id === h.id && v.year === holidaySeasonYear(h, d));
    } catch (e) { return false; }
  }
  function dismissHoliday(h, d) {
    try {
      localStorage.setItem(HOLIDAY_DISMISS_KEY, JSON.stringify({ id: h.id, year: holidaySeasonYear(h, d) }));
    } catch (e) { /* ignore */ }
  }
  function holidayDays(h, d) {
    var today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var target = Date.UTC(d.getFullYear(), h.day[0], h.day[1]);
    if (target < today) target = Date.UTC(d.getFullYear() + 1, h.day[0], h.day[1]);
    return Math.round((target - today) / 86400000);
  }
  function holidayCountdown(h, d) {
    var days = holidayDays(h, d);
    if (days === 0) return 'Сегодня — ' + h.short;
    if (days === 1) return 'Завтра — ' + h.short;
    return 'До ' + h.until + ' — ' + days + ' ' + plural(days, ['день', 'дня', 'дней']);
  }
  function activeHoliday(d) {
    if (!settings.holidays) return null;
    var h = holidayMode !== 'auto' ? holidayById(holidayMode) : autoHoliday(d);
    if (!h) return null;
    if (holidayMode === 'auto' && holidayDismissed(h, d)) return null;
    return h;
  }
  function paintHoliday() {
    var root = document.documentElement;
    var strip = $('#holidayStrip');
    var h = activeHoliday(new Date());
    if (!h) {
      root.removeAttribute('data-holiday');
      root.style.removeProperty('--holiday-a');
      root.style.removeProperty('--holiday-b');
      if (strip) strip.hidden = true;
      return;
    }
    root.setAttribute('data-holiday', h.id);
    root.style.setProperty('--holiday-a', h.a);
    root.style.setProperty('--holiday-b', h.b);

    /* Тема праздника: автоматически по активному празднику, по выбранному
       празднику вручную или не менять тему вовсе (off). */
    var pick = holidayThemeMode !== 'auto' ? holidayById(holidayThemeMode) : h;
    var wantTheme = (holidayThemeMode !== 'off' && pick && pick.themeId && themeExists(pick.themeId))
      ? pick.themeId : null;
    if (wantTheme && wantTheme !== theme) {
      theme = wantTheme;
      saveTheme();
      applyTheme();
      renderSidebar();
    }

    if (!strip) return;
    var mark = $('#holidayMark'), title = $('#holidayTitle'), count = $('#holidayCount'), close = $('#holidayClose');
    if (mark) mark.textContent = h.mark;
    if (title) title.textContent = h.title;
    if (count) count.textContent = holidayCountdown(h, new Date());
    if (close) close.hidden = holidayMode !== 'auto';
    strip.setAttribute('data-holiday-id', h.id);
    strip.title = h.lead;
    strip.hidden = false;
  }
  function paintSnow() {
    var layer = $('#snowLayer');
    if (!layer) return;
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var on = !!settings.snow && snowOn && !reduced;
    document.documentElement.setAttribute('data-snow', on ? 'on' : 'off');
    if (!on) {
      layer.innerHTML = '';
      layer.dataset.built = '';
      return;
    }
    if (layer.dataset.built === '1') return;
    layer.innerHTML = '';
    var count = innerWidth < 700 ? 26 : 48;
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('i');
      flake.className = 'snow-flake';
      flake.style.left = (Math.random() * 100).toFixed(2) + '%';
      flake.style.setProperty('--s', (3 + Math.random() * 5).toFixed(1) + 'px');
      flake.style.setProperty('--d', (7 + Math.random() * 8).toFixed(1) + 's');
      flake.style.setProperty('--delay', (-Math.random() * 12).toFixed(1) + 's');
      flake.style.setProperty('--drift', (Math.random() * 80 - 40).toFixed(0) + 'px');
      flake.style.setProperty('--o', (0.35 + Math.random() * 0.5).toFixed(2));
      layer.appendChild(flake);
    }
    layer.dataset.built = '1';
  }

  var TOTAL_TASKS = 0;
  MODULES.forEach(function (m, i) {
    m.index = i;
    m.number = String(i + 1).padStart(2, '0');
    (m.tasks || []).forEach(function (t) { TOTAL_TASKS++; });
  });

  /* C3: лимиты занятий */
  var LIMITS_KEY = 'vsosh-trud-limits-v1';
  var limits = { on: false, dailyMin: 60, breakEveryMin: 45, breakMin: 10 };
  function loadLimits() {
    try {
      var raw = localStorage.getItem(LIMITS_KEY);
      var p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object') {
        if (typeof p.on === 'boolean') limits.on = p.on;
        if (typeof p.dailyMin === 'number') limits.dailyMin = p.dailyMin;
        if (typeof p.breakEveryMin === 'number') limits.breakEveryMin = p.breakEveryMin;
        if (typeof p.breakMin === 'number') limits.breakMin = p.breakMin;
      }
    } catch (e) { /* ignore */ }
  }
  function saveLimits() {
    try { localStorage.setItem(LIMITS_KEY, JSON.stringify(limits)); } catch (e) { /* ignore */ }
  }
  function limitsDayKey() {
    var x = new Date();
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  var LIMIT_STATE_KEY = 'vsosh-trud-limit-state-v1';
  function limitsState() {
    try {
      var raw = localStorage.getItem(LIMIT_STATE_KEY);
      var s = raw ? JSON.parse(raw) : null;
      if (!s || !s.day || s.day !== limitsDayKey()) return { day: limitsDayKey(), sessionStart: Date.now(), spentMin: 0, lastBreakAt: Date.now() };
      return s;
    } catch (e) { return { day: limitsDayKey(), sessionStart: Date.now(), spentMin: 0, lastBreakAt: Date.now() }; }
  }
  function saveLimitsState(s) {
    try { localStorage.setItem(LIMIT_STATE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  /* Сколько минут практики уже набрано за сегодня (по активности заданий) */
  function limitsTodayMin() {
    var s = limitsState();
    return Math.floor((Date.now() - s.sessionStart) / 60000) + (s.spentMin || 0);
  }
  /* Возвращает объект блокировки, если работать нельзя, иначе null */
  function limitsBlock() {
    if (!limits.on) return null;
    var s = limitsState();
    var today = limitsTodayMin();
    if (today >= limits.dailyMin) {
      return { kind: 'daily', msg: 'Дневной лимит ' + limits.dailyMin + ' минут исчерпан. Отдохните и продолжите завтра.' };
    }
    var sinceBreak = Math.round((Date.now() - s.lastBreakAt) / 60000);
    if (sinceBreak >= limits.breakEveryMin) {
      return { kind: 'break', msg: 'Пора на перерыв: займитесь ' + limits.breakMin + ' минут чем-то другим, затем вернитесь.' };
    }
    return null;
  }
  function limitsStartSession() {
    if (!limits.on) return;
    var s = limitsState();
    saveLimitsState(Object.assign({}, s, { sessionStart: Date.now() }));
  }
  function limitsMarkBreak() {
    if (!limits.on) return;
    var s = limitsState();
    var spent = Math.floor((Date.now() - s.sessionStart) / 60000);
    saveLimitsState(Object.assign({}, s, { spentMin: (s.spentMin || 0) + Math.max(0, spent), sessionStart: Date.now(), lastBreakAt: Date.now() }));
  }
  /* Накопить полные минуты практики с последнего коммита */
  function limitsCommit() {
    if (!limits.on) return;
    var s = limitsState();
    var spent = Math.floor((Date.now() - s.sessionStart) / 60000);
    if (spent <= 0) return;
    saveLimitsState(Object.assign({}, s, { spentMin: (s.spentMin || 0) + spent, sessionStart: Date.now() }));
  }
  /* Гейт перед стартом тренажёра: если лимит/перерыв — показать блок и вернуть true */
  function limitsGate(after) {
    var b = limitsBlock();
    if (!b) return false;
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:999;display:flex;align-items:center;justify-content:center;padding:16px';
    var body = '<div class="panel admin-gate" style="max-width:420px"><div class="panel-body"><div class="kicker">' +
      (b.kind === 'daily' ? 'Самоконтроль · лимит' : 'Самоконтроль · перерыв') + '</div>' +
      '<h1 style="font-size:20px">' + (b.kind === 'daily' ? 'Сегодня уже достаточно' : 'Пора отдохнуть') + '</h1>' +
      '<p>' + esc(b.msg) + '</p>' +
      '<p class="hint">Текущий счёт сегодня: ~' + limitsTodayMin() + ' мин.</p>' +
      '<div class="task-actions" style="margin-top:18px">' +
      (b.kind === 'daily'
        ? '<button type="button" class="btn btn-ghost" id="limitsClose">Выйти</button>'
        : '<button type="button" class="btn btn-primary" id="limitsUnlock">Начать занятие</button>' +
          '<button type="button" class="btn btn-ghost" id="limitsClose">Отмена</button>') +
      '</div></div></div>';
    overlay.innerHTML = body;
    document.body.appendChild(overlay);
    overlay.querySelector('#limitsClose').addEventListener('click', function () { overlay.remove(); });
    if (b.kind === 'break') {
      overlay.querySelector('#limitsUnlock').addEventListener('click', function () {
        overlay.remove();
        limitsMarkBreak();
        toast('Перерыв отмечен — можно заниматься');
        if (after) after();
      });
    }
    return true;
  }

  var KEY = 'vsosh-trud-progress-v1';
  var ACTIVITY_KEY = 'vsosh-trud-activity-v1';
  var activity = {}; // { 'YYYY-MM-DD': { right: n, wrong: n } }
  var memory = {};
  function actDayKey(d) {
    var x = d || new Date();
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function actLog(ok) {
    var k = actDayKey();
    activity[k] = activity[k] || { right: 0, wrong: 0 };
    if (ok) activity[k].right++; else activity[k].wrong++;
    try { localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity)); } catch (e) { /* ignore */ }
  }
  function loadActivity() {
    try {
      var raw = localStorage.getItem(ACTIVITY_KEY);
      activity = raw ? JSON.parse(raw) : {};
      if (!activity || typeof activity !== 'object' || Array.isArray(activity)) activity = {};
    } catch (e) { activity = {}; }
  }
  var store = {
    data: {},
    load: function () {
      try {
        var raw = localStorage.getItem(KEY);
        this.data = raw ? JSON.parse(raw) : {};
        if (!this.data || typeof this.data !== 'object') this.data = {};
      } catch (e) { this.data = Object.assign({}, memory); }
      loadActivity();
    },
    save: function () {
      memory = Object.assign({}, this.data);
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* sandboxed preview */ }
      syncToServer();
    },
    get: function (id) { return this.data[id]; },
    set: function (id, v) { this.data[id] = v; this.save(); },
    reset: function () { this.data = {}; this.save(); }
  };

  /* ---------------- server sync ---------------- */
  var _syncTimer = null;
  function syncToServer() {
    if (!siteEnabled() || !SESSION) return;
    var payload = {
      progress: store.data,
      achievements: achievements,
      settings: settings,
      holidayMode: holidayMode,
      holidayThemeMode: holidayThemeMode,
      profile: profile
    };
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(function () {
      api('PUT', '/sync', payload, function (err, status) {
        if (err || (status !== 200 && status !== 201)) { /* молчим, повторится при следующей смене */ }
        mirrorData();
      });
    }, 400);
  }

  /* ---------------- achievements ---------------- */
  var ACH_KEY = 'vsosh-trud-achievements-v1';
  var ACHIEVEMENTS = [
    { id: 'step', mark: '➜', title: 'Первый шаг', unit: 'task',
      desc: 'Вы открыли первое задание и сделали первый шаг.',
      comment: 'Впереди долгий путь',
      goal: function (c) { return { now: Math.min(c.answered, 1), need: 1 }; } },
    { id: 'ring', mark: '◉', title: 'Первое кольцо', unit: 'task',
      desc: 'Первый верный ответ — кольцо со звоном собрано.',
      comment: 'Начало положено',
      goal: function (c) { return { now: Math.min(c.right, 1), need: 1 }; } },
    { id: 'five', mark: '⑤', title: 'Разминка', unit: 'task',
      desc: 'Пять верных ответов — разминка пройдена.',
      comment: 'Кольца уже звенят',
      goal: function (c) { return { now: c.right, need: 5 }; } },
    { id: 'spindash', mark: '⟫', title: 'Спин-дэш', unit: 'task',
      desc: '10 верных ответов: разгон пошёл.',
      comment: 'Разгон только начинается',
      goal: function (c) { return { now: c.right, need: 10 }; } },
    { id: 'quarter', mark: '¼', title: 'Четверть пути', unit: 'task',
      desc: 'Верно решена четверть заданий профиля.',
      comment: 'Первый поворот позади',
      goal: function (c) { return { now: c.right, need: Math.max(1, Math.ceil(c.total / 4)) }; } },
    { id: 'zone', mark: '▣', title: 'Зона пройдена', unit: 'topic',
      desc: 'Тема закрыта полностью — все задания решены верно.',
      comment: 'Ещё одна зона на карте',
      goal: function (c) { return { now: c.closed, need: 1 }; } },
    { id: 'clean', mark: '✓', title: 'Чистая зона', unit: 'topic',
      desc: 'Тема закрыта без единой ошибки.',
      comment: 'Ни одной ошибки — так держать',
      goal: function (c) { return { now: c.perfectClosed, need: 1 }; } },
    { id: 'third', mark: '⅓', title: 'Треть пути', unit: 'task',
      desc: 'Верно решена треть заданий вашего профиля',
      comment: 'Треть дистанции — уже не шутка',
      goal: function (c) { return { now: c.right, need: Math.max(1, Math.ceil(c.total / 3)) }; } },
    { id: 'emerald', mark: '◆', title: 'Изумруд Хаоса', unit: 'topic',
      desc: 'Закрыто три темы — сила растёт.',
      comment: 'Изумруды собираются в коллекцию',
      goal: function (c) { return { now: c.closed, need: 3 }; } },
    { id: 'half', mark: '½', title: 'Половина', unit: 'task',
      desc: 'Верно решена половина заданий профиля',
      comment: 'Экватор пройден',
      goal: function (c) { return { now: c.right, need: Math.max(1, Math.ceil(c.total / 2)) }; } },
    { id: 'five-zones', mark: '⬟', title: 'Пять зон', unit: 'topic',
      desc: 'Закрыто пять тем — карта открывается.',
      comment: 'Карта открывается',
      goal: function (c) { return { now: c.closed, need: 5 }; } },
    { id: 'speed', mark: '≫', title: 'Скорость звука', unit: 'task',
      desc: '50 верных ответов. Быстрее, чем звук.',
      comment: 'Скорость звука — не предел',
      goal: function (c) { return { now: c.right, need: 50 }; } },
    { id: 'seven-zones', mark: '⬢', title: 'Семь зон', unit: 'topic',
      desc: 'Закрыто семь тем — половина карты позади.',
      comment: 'Половина карты позади',
      goal: function (c) { return { now: c.closed, need: 7 }; } },
    { id: 'super', mark: '✦', title: 'Супер Соник', unit: 'topic',
      desc: 'Закрыто 10 тем — можно включать суперформу.',
      comment: 'Суперформа близко',
      goal: function (c) { return { now: c.closed, need: 10 }; } },
    { id: 'all-started', mark: '◎', title: 'Разведка', unit: 'topic',
      desc: 'Вы заглянули в каждую тему профиля хотя бы раз.',
      comment: 'Везде по одному шагу',
      goal: function (c) { return { now: c.touchedTopics, need: c.moduleCount || 1 }; } },
    { id: 'two-thirds', mark: '⅔', title: 'Две трети', unit: 'task',
      desc: 'Верно решены две трети заданий профиля.',
      comment: 'Финиш всё ближе',
      goal: function (c) { return { now: c.right, need: Math.max(1, Math.ceil(c.total * 2 / 3)) }; } },
    { id: 'accuracy', mark: '⌖', title: 'Снайпер', unit: 'percent',
      desc: 'Не меньше 20 ответов и точность 80%.',
      comment: 'Каждый ответ — в цель',
      goal: function (c) {
        var pct = c.answered ? Math.round(c.right / c.answered * 100) : 0;
        return { now: c.answered >= 20 ? pct : 0, need: 80 };
      } },
    { id: 'dozen-zones', mark: '❖', title: 'Дюжина зон', unit: 'topic',
      desc: 'Закрыто двенадцать тем — почти вся карта.',
      comment: 'Почти вся карта',
      goal: function (c) { return { now: c.closed, need: 12 }; } },
    { id: 'hundred', mark: '100', title: 'Сотня', unit: 'task',
      desc: '100 верных ответов — сотня колец в кармане.',
      comment: 'Юбилейная сотня',
      goal: function (c) { return { now: c.right, need: 100 }; } },
    { id: 'ninety', mark: '90', title: 'Почти у цели', unit: 'task',
      desc: 'Верно решено 90% заданий профиля.',
      comment: 'Остался последний рывок',
      goal: function (c) { return { now: c.right, need: Math.max(1, Math.ceil(c.total * 0.9)) }; } },
    { id: 'all', mark: '★', title: 'Ты смог, у тебя получилось', unit: 'task',
      desc: 'Ёжик Сонник гордится вами',
      comment: 'Весь профиль пройден — это только начало',
      goal: function (c) { return { now: c.right, need: c.total || 1 }; } }
  ];
  var achievements = {};

  function loadAchievements() {
    try {
      var raw = localStorage.getItem(ACH_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      achievements = parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { achievements = {}; }
  }
  function saveAchievements() {
    try { localStorage.setItem(ACH_KEY, JSON.stringify(achievements)); } catch (e) { /* sandboxed preview */ }
    syncToServer();
  }
  function achievementContext() {
    var right = 0, total = 0, wrong = 0, closed = 0, perfectClosed = 0, touchedTopics = 0;
    var modules = scopedModules();
    modules.forEach(function (m) {
      var r = moduleResult(m);
      total += r.total;
      right += r.right;
      wrong += r.wrong;
      if (r.total && r.right === r.total) {
        closed++;
        if (!r.wrong) perfectClosed++;
      }
      if (r.right + r.wrong > 0) touchedTopics++;
    });
    return {
      right: right, total: total, wrong: wrong, answered: right + wrong,
      closed: closed, perfectClosed: perfectClosed,
      touchedTopics: touchedTopics, moduleCount: modules.length
    };
  }
  function achievementGoal(a, c) {
    try { return a.goal(c) || { now: 0, need: 1 }; }
    catch (e) { return { now: 0, need: 1 }; }
  }
  function achievementReached(a, c) {
    var g = achievementGoal(a, c);
    return g.need > 0 && g.now >= g.need;
  }
  function nextAchievement(c) {
    var best = null;
    ACHIEVEMENTS.forEach(function (a) {
      if (achievements[a.id]) return;
      var g = achievementGoal(a, c);
      var p = g.need ? Math.min(1, g.now / g.need) : 0;
      if (!best || p > best.p) best = { a: a, g: g, p: p };
    });
    return best;
  }
  function checkAchievements(silent) {
    if (!settings.achievements) return [];
    var c = achievementContext(), got = [];
    ACHIEVEMENTS.forEach(function (a) {
      if (achievements[a.id]) return;
      if (achievementReached(a, c)) { achievements[a.id] = Date.now(); got.push(a); }
    });
    if (!got.length) return got;
    saveAchievements();
    if (!silent) {
      var last = got[got.length - 1];
      setTimeout(function () { toast('Достижение: ' + last.title); }, 650);
    }
    return got;
  }
  function resetAchievements() {
    achievements = {};
    saveAchievements();
  }
  function achievementsBlock() {
    var c = achievementContext();
    var next = nextAchievement(c);
    var rest = next ? Math.max(0, next.g.need - next.g.now) : 0;
    var unitForms = {
      topic: ['тема', 'темы', 'тем'],
      percent: ['процент', 'процента', 'процентов'],
      task: ['задание', 'задания', 'заданий']
    };
    var restForms = unitForms[next && next.a.unit] || unitForms.task;
    var html = '<div class="sec-head"><div><div class="kicker">Достижения</div><h2>Награды за прогресс</h2></div>' +
      '<p>' + (next
        ? 'Следующая награда — «' + next.a.title + '», осталось ' + rest + ' ' + plural(rest, restForms)
        : 'Все достижения получены — закрепите результат в пробном туре') + '</p></div>';
    html += '<div class="ach-grid">';
    ACHIEVEMENTS.forEach(function (a) {
      var unlocked = !!achievements[a.id];
      var g = achievementGoal(a, c);
      var shown = Math.min(g.now, g.need);
      var pct = g.need ? Math.min(100, Math.round(g.now / g.need * 100)) : 0;
      var when = '';
      if (unlocked) {
        try { when = new Date(achievements[a.id]).toLocaleDateString('ru-RU'); }
        catch (e) { when = ''; }
      }
      html += '<article class="ach ' + (unlocked ? 'is-on' : 'is-off') + '">' +
        '<div class="ach-medal" aria-hidden="true">' + a.mark + '</div>' +
        '<h3>' + a.title + '</h3>' +
        '<p>' + a.desc + '<span class="ach-note">' + a.comment + '</span></p>' +
        '<div class="ach-foot">' +
        '<span class="ach-tag">' + (unlocked ? 'получено' + (when ? ' · ' + when : '') : shown + ' / ' + g.need) + '</span>' +
        '<span class="ach-bar"><span style="width:' + pct + '%"></span></span>' +
        '</div></article>';
    });
    html += '</div>';
    return html;
  }

  function moduleStats(m) {
    var total = (m.tasks || []).length, done = 0;
    (m.tasks || []).forEach(function (t) { if (store.get(t.id) === 'right') done++; });
    return { total: total, done: done };
  }

  function moduleResult(m) {
    var right = 0, wrong = 0, dots = [], wrongList = [];
    (m.tasks || []).forEach(function (t, i) {
      var s = store.get(t.id);
      if (s === 'right') { right++; dots.push('ok'); }
      else if (s === 'wrong') { wrong++; dots.push('no'); wrongList.push(i); }
      else dots.push('');
    });
    return {
      total: (m.tasks || []).length,
      right: right,
      wrong: wrong,
      done: right + wrong,
      dots: dots,
      wrongList: wrongList
    };
  }

  function checkpointInner(m) {
    var r = moduleResult(m);
    var has = r.done > 0;
    var all = r.total > 0 && r.right === r.total;
    var title = all ? 'Тема закрыта' : (has ? 'Вы уже решали эту тему' : 'Проверьте себя по теме');
    var lead;
    if (all) {
      lead = 'Все ' + r.total + ' ' + plural(r.total, ['задание', 'задания', 'заданий']) + ' решены верно. Можно закрепить результат.';
    } else if (has) {
      lead = 'Верно ' + r.right + ' из ' + r.total + (r.wrong ? ', ошибок: ' + r.wrong : '') + '. ' +
        (r.wrong ? 'Разберите ошибки — и тема закроется.' : 'Осталось дойти до конца.');
    } else {
      lead = 'Теория позади. Дальше ' + r.total + ' ' + plural(r.total, ['задание', 'задания', 'заданий']) + ' — проверьте, что запомнили.';
    }

    var dots = r.dots.map(function (d, i) {
      return '<button type="button" class="cp-dot ' + d + '" data-act="go-task" data-i="' + i + '" aria-label="Задание ' + (i + 1) + '">' + (i + 1) + '</button>';
    }).join('');

    var side;
    if (has) {
      side = '<div class="cp-score"><b>' + r.right + '</b> / ' + r.total + '</div>' +
        '<div class="cp-bar"><span class="ok" style="width:' + (r.right / r.total * 100) + '%"></span>' +
        '<span class="no" style="width:' + (r.wrong / r.total * 100) + '%"></span></div>' +
        '<div class="cp-legend"><span class="ok">верно ' + r.right + '</span><span class="no">ошибки ' + r.wrong + '</span></div>';
    } else {
      side = '<div class="cp-count">' + r.total + '</div><div class="cp-count-label">' + plural(r.total, ['задание', 'задания', 'заданий']) + '</div>';
    }

    var primaryLabel = all ? 'Повторить задания' : (has ? 'Продолжить' : 'Пройти задания');
    var primaryAct = all ? 'go-first' : (has ? 'go-next' : 'go-first');
    var actions = '<button type="button" class="btn btn-primary" data-act="' + primaryAct + '">' + primaryLabel + '</button>';
    if (r.wrong) actions += '<button type="button" class="btn btn-outline" data-act="go-wrong">Разобрать ошибки</button>';

    return '<div class="cp-in">' +
      '<div class="cp-info">' +
      '<div class="cp-kicker">Теория · проверка</div>' +
      '<h2>' + title + '</h2>' +
      '<p>' + lead + '</p>' +
      '<div class="cp-dots">' + dots + '</div>' +
      '</div>' +
      '<div class="cp-side">' + side + '</div>' +
      '<div class="cp-actions">' + actions + '</div>' +
      '</div>';
  }

  function renderCheckpoint(m) {
    return '<section class="checkpoint g-' + m.group + '" id="checkpoint" data-module="' + m.id + '">' + checkpointInner(m) + '</section>';
  }

  function currentModule() {
    if (routeState.type !== 'module') return null;
    return MODULES.filter(function (x) { return x.id === routeState.id; })[0] || null;
  }

  function firstIndex(m, mode) {
    for (var i = 0; i < m.tasks.length; i++) {
      var s = store.get(m.tasks[i].id);
      if (mode === 'wrong' && s === 'wrong') return i;
      if (mode === 'next' && s !== 'right') return i;
    }
    return -1;
  }

  function scrollToTask(m, i) {
    if (!m || !m.tasks[i]) return;
    var el = document.querySelector('[data-task="' + m.tasks[i].id + '"]');
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    catch (e) { el.scrollIntoView(); }
    el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 1600);
  }

  function handleCheckpointAction(btn, act) {
    var m = currentModule();
    if (!m || !m.tasks.length) return;
    var idx = 0;
    if (act === 'go-task') idx = Number(btn.dataset.i) || 0;
    else if (act === 'go-wrong') idx = firstIndex(m, 'wrong');
    else if (act === 'go-next') idx = firstIndex(m, 'next');
    if (idx < 0) idx = 0;
    scrollToTask(m, idx);
  }

  function refreshCheckpoint() {
    var m = currentModule();
    var cp = document.getElementById('checkpoint');
    if (!m || !cp) return;
    cp.innerHTML = checkpointInner(m);
  }

  function setupCheckpointReveal() {
    var cp = document.getElementById('checkpoint');
    if (!cp || !('IntersectionObserver' in window)) return;
    cp.classList.add('cp-armed');
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          cp.classList.add('is-in');
          io.disconnect();
          break;
        }
      }
    }, { threshold: 0.25 });
    io.observe(cp);
  }

  function scopedModules() {
    return MODULES.filter(function (m) { return m.group === 'core' || m.group === profile; });
  }

  function moduleNumber(m) {
    var list = scopedModules();
    var i = list.indexOf(m);
    return i === -1 ? m.number : String(i + 1).padStart(2, '0');
  }

  function globalStats() {
    var done = 0, total = 0;
    scopedModules().forEach(function (m) {
      var st = moduleStats(m);
      done += st.done;
      total += st.total;
    });
    return { done: done, total: total };
  }

  function refreshSidebar() {
    MODULES.forEach(function (m) {
      var a = document.querySelector('.sb-item[data-id="' + m.id + '"]');
      if (!a) return;
      var st = moduleStats(m);
      var dots = a.querySelectorAll('.sb-dot');
      for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < st.done);
    });
  }

  function refreshModuleCounters() {
    if (routeState.type !== 'module') return;
    var m = MODULES.filter(function (x) { return x.id === routeState.id; })[0];
    if (!m) return;
    var st = moduleStats(m);
    var label = st.done + ' / ' + st.total;
    var c = document.querySelector('[data-count]');
    if (c) c.textContent = label;
    var s = document.querySelector('[data-solved]');
    if (s) s.textContent = label;
  }

  /* ---------------- utils ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function plural(n, forms) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (n % 1 !== 0) return forms[1]; // дробные: 0,5 балла, 1,5 балла
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function roleLabel(r) {
    if (r === 'owner') return 'Владелец';
    if (r === 'admin') return 'Администратор';
    return 'Обучающийся';
  }

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  var LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З'];

  /* ---------------- progress chrome ---------------- */
  function paintProgress() {
    var s = globalStats();
    var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    var fill = $('#topProgressFill');
    var label = $('#topProgressLabel');
    if (fill) fill.style.width = pct + '%';
    if (label) label.textContent = s.done + ' / ' + s.total;
  }

  /* ---------------- sidebar ---------------- */
  function renderSidebar() {
    var box = $('#sidebarIn');
    if (!box) return;
    var html = '';
    html += '<div class="sb-profile">' +
      '<div class="sb-group-label" style="padding-top:0">Мой профиль</div>' +
      '<div class="profile-switch" role="group" aria-label="Профиль олимпиады">' +
      '<button type="button" data-profile="tech" class="' + (profile === 'tech' ? 'active' : '') + '" aria-pressed="' + (profile === 'tech') + '">ТТТТ</button>' +
      '<button type="button" data-profile="home" class="' + (profile === 'home' ? 'active' : '') + '" aria-pressed="' + (profile === 'home') + '">КДДТ</button>' +
      '</div></div>';
    html += '<div class="sb-role"><div class="sb-group-label">Режим доступа</div>' +
      (siteEnabled()
        ? '<div class="sb-session">' +
          '<div class="sb-session-name">' + (SESSION ? esc(SESSION.name) : 'Гость') + '</div>' +
          '<div class="sb-session-role">' + (SESSION ? roleLabel(SESSION.role) : 'не вошли') + '</div>' +
          '<button type="button" class="sb-item" data-go="#/panel"><span class="sb-num">⚙</span><span class="sb-item-label">Моя панель</span></button>' +
          (SESSION && (SESSION.role === 'admin' || SESSION.role === 'owner')
            ? '<button type="button" class="sb-item" data-go="#/panel"><span class="sb-num">🛠</span><span class="sb-item-label">Админ-панель</span></button>' : '') +
          (SESSION && SESSION.role === 'owner'
            ? '<button type="button" class="sb-item" data-go="#/panel"><span class="sb-num">🏠</span><span class="sb-item-label">Панель владельца</span></button>' : '') +
          '</div>'
        : '<div class="profile-switch role-switch" role="group" aria-label="Режим доступа">' +
          '<button type="button" data-role="user" class="' + (role === 'user' ? 'active' : '') + '" aria-pressed="' + (role === 'user') + '">Ученик</button>' +
          '<button type="button" data-role="admin" class="' + (role === 'admin' ? 'active' : '') + '" aria-pressed="' + (role === 'admin') + '">Админ</button>' +
          '</div>') +
      '</div>';
    html += '<div class="sb-theme"><div class="sb-group-label">Тема</div>' +
      '<div class="theme-grid" role="group" aria-label="Базовая тема">' +
      BASE_THEMES.map(function (t) {
        return '<button type="button" class="theme-opt' + (theme === t.id ? ' active' : '') + '" data-theme-choice="' + t.id + '"' +
          ' aria-pressed="' + (theme === t.id) + '" title="' + t.full + '">' +
          '<span class="th-dot th-' + t.id + '" aria-hidden="true"></span>' + t.label + '</button>';
      }).join('') +
      '</div>';
    if (settings.zones) {
      var games = [];
      ZONE_THEMES.forEach(function (z) { if (games.indexOf(z.game) === -1) games.push(z.game); });
      html += '<select id="zoneTheme" class="zone-select" aria-label="Зона из игр Sonic">' +
        '<option value="">Зона из игр Sonic…</option>';
      games.forEach(function (g) {
        html += '<optgroup label="' + g + '">' +
          ZONE_THEMES.filter(function (z) { return z.game === g; }).map(function (z) {
            return '<option value="' + z.id + '"' + (theme === z.id ? ' selected' : '') + '>' + z.label + '</option>';
          }).join('') +
          '</optgroup>';
      });
      html += '</select>';
    }
    html += '<select id="extraTheme" class="zone-select" aria-label="Своя тема">' +
      '<option value="">Своя тема…</option>' +
      EXTRA_THEMES.map(function (t) {
        return '<option value="' + t.id + '"' + (theme === t.id ? ' selected' : '') + '>' + t.label + '</option>';
      }).join('') +
      '</select>';
    if (settings.zones && themeIsCd()) {
      html += '<div class="sb-time"><div class="sb-group-label">Время Sonic CD</div>' +
        '<div class="time-grid" role="group" aria-label="Время Sonic CD">' +
        ['past', 'present', 'future'].map(function (p) {
          return '<button type="button" class="time-opt' + (cdTime === p ? ' is-on' : '') + '"' +
            ' data-cd-time-choice="' + p + '" aria-pressed="' + (cdTime === p) + '">' + CD_TIME_LABEL[p] + '</button>';
        }).join('') +
        '</div><p class="season-hint">' + CD_TIME_NOTE[cdTime] + '</p></div>';
    }
    html += '</div>';
    if (settings.seasons) {
      var season = currentSeason();
      html += '<div class="sb-season"><div class="sb-group-label">Сезон</div>' +
        '<div class="season-grid" role="group" aria-label="Сезонная тема">' +
        SEASON_THEMES.map(function (s) {
          var now = s.season === season;
          var on = theme === s.id;
          return '<button type="button" class="season-opt' + (now ? ' is-now' : '') + (on ? ' is-on' : '') + '"' +
            ' data-season-choice="' + s.id + '"' + (now ? '' : ' disabled') +
            ' aria-pressed="' + on + '" title="' + (now ? s.full : 'Доступна только ' + SEASON_WHEN[s.season]) + '">' +
            s.label + (now ? '<span class="season-now">сейчас</span>' : '') + '</button>';
        }).join('') +
        '</div><p class="season-hint">Сейчас ' + SEASON_LABEL[season].toLowerCase() + ' — доступна ' + SEASON_ADJ[season] + ' тема</p></div>';
    }
    if (settings.snow) {
      html += '<div class="sb-snow"><div class="sb-group-label">Оформление</div>' +
        '<button type="button" class="snow-toggle' + (snowOn ? ' is-on' : '') + '" data-snow-toggle aria-pressed="' + snowOn + '">' +
        '<span class="snow-toggle-icon" aria-hidden="true">❄</span><span>Снегопад</span>' +
        '<span class="snow-state">' + (snowOn ? 'вкл' : 'выкл') + '</span></button></div>';
    }
    html += '<div class="sb-search">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '<input type="search" id="sbSearch" placeholder="Найти тему" aria-label="Поиск темы">' +
      '</div>';

    /* Модернизация 1–9: личные разделы — журнал, ошибки, билет, банк, план */
    html += '<div class="sb-mine"><div class="sb-group-label">Мои результаты</div>' +
      '<button type="button" class="sb-item" data-go="#/journal"><span class="sb-num">📗</span><span class="sb-item-label">Журнал попыток</span></button>' +
      '<button type="button" class="sb-item" data-go="#/mistakes"><span class="sb-num">✎</span><span class="sb-item-label">Работа над ошибками</span></button>' +
      '<button type="button" class="sb-item" data-go="#/bank"><span class="sb-num">★</span><span class="sb-item-label">Банк заданий</span></button>' +
      '<button type="button" class="sb-item" data-go="#/plan"><span class="sb-num">🗓</span><span class="sb-item-label">План подготовки</span></button>' +
      '<button type="button" class="sb-item" data-go="#/schedule"><span class="sb-num">⏰</span><span class="sb-item-label">Расписание занятий</span></button>' +
      '<button type="button" class="sb-item" data-go="#/welcome"><span class="sb-num">📝</span><span class="sb-item-label">' + (surveyFilled() ? 'Анкета подготовки' : 'Начальный опрос') + '</span></button>' +
      '</div>';
    html += '<div class="sb-mine"><div class="sb-group-label">Тренажёр</div>' +
      '<button type="button" class="sb-item" data-go="#/ticket"><span class="sb-num">🎲</span><span class="sb-item-label">Случайный билет</span></button>' +
      '<button type="button" class="sb-item" data-go="#/re"><span class="sb-num">🏆</span><span class="sb-item-label">Реальные варианты РЭ</span></button>' +
      '<button type="button" class="sb-item" data-go="#/rating"><span class="sb-num">📊</span><span class="sb-item-label">Рейтинг</span></button>' +
      '</div>';

    ['core', 'tech', 'home'].forEach(function (g) {
      if (g !== 'core' && g !== profile) return;
      var items = MODULES.filter(function (m) { return m.group === g; });
      if (!items.length) return;
      html += '<div class="sb-group" data-group="' + g + '">';
      html += '<div class="sb-group-label">' + GROUPS[g].label + '</div>';
      items.forEach(function (m) {
        var st = moduleStats(m);
        var dots = '';
        for (var i = 0; i < Math.min(st.total, 6); i++) {
          dots += '<span class="sb-dot' + (i < st.done ? ' on' : '') + '"></span>';
        }
        html += '<button type="button" class="sb-item g-' + g + '" data-go="#/m/' + m.id + '" data-id="' + m.id + '" data-title="' + m.title.toLowerCase() + '">' +
          '<span class="sb-num">' + moduleNumber(m) + '</span>' +
          '<span class="sb-item-label">' + m.title + '</span>' +
          '<span class="sb-dots">' + dots + '</span>' +
          '</button>';
      });
      html += '</div>';
    });

    html += '<div class="sb-group"><div class="sb-group-label">Режимы</div>' +
      '<button type="button" class="sb-item" data-go="#/trainer" data-id="trainer"><span class="sb-num">→</span><span class="sb-item-label">Тренажёр и пробный тур</span></button>' +
      '<button type="button" class="sb-item" data-go="#/cheatsheet" data-id="cheatsheet"><span class="sb-num">Σ</span><span class="sb-item-label">Шпаргалка</span></button>' +
      (role === 'admin'
        ? '<button type="button" class="sb-item" data-go="#/admin" data-id="admin"><span class="sb-num">⚙</span><span class="sb-item-label">Панель настройки</span></button>'
        : '') +
      '</div>';

    box.innerHTML = html;

    var search = $('#sbSearch');
    if (search) {
      search.addEventListener('input', function () {
        var q = this.value.trim().toLowerCase();
        $$('.sb-item[data-id]').forEach(function (a) {
          if (a.dataset.id === 'trainer' || a.dataset.id === 'cheatsheet' || a.dataset.id === 'admin') return;
          var hit = !q || (a.dataset.title || '').indexOf(q) !== -1 || a.textContent.toLowerCase().indexOf(q) !== -1;
          a.style.display = hit ? '' : 'none';
        });
        $$('.sb-group').forEach(function (g) {
          var visible = $$('.sb-item', g).some(function (a) { return a.style.display !== 'none'; });
          if (g.dataset.group) g.style.display = visible ? '' : 'none';
        });
      });
    }
    bindNav(box);
  }

  function markSidebar(route) {
    $$('.sb-item').forEach(function (a) {
      var on = route.type === 'module' ? a.dataset.id === route.id : a.dataset.id === route.type;
      a.classList.toggle('is-active', !!on);
    });
  }

  /* ---------------- theory renderer ---------------- */
  function renderBlock(b) {
    switch (b.t) {
      case 'h': return '<h3>' + b.x + '</h3>';
      case 'p': return '<p>' + b.x + '</p>';
      case 'ul': return '<ul>' + b.x.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul>';
      case 'ol': return '<ol>' + b.x.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ol>';
      case 'note':
        return '<div class="note' + (b.tone === 'blue' ? ' note-blue' : '') + '">' +
          (b.title ? '<b>' + b.title + '.</b> ' : '') + b.x + '</div>';
      case 'formula':
        return '<div class="formula"><div class="f-main">' + b.x + '</div>' +
          (b.note ? '<div class="f-note">' + b.note + '</div>' : '') + '</div>';
      case 'table':
        return '<div class="table-wrap"><table>' +
          (b.head ? '<thead><tr>' + b.head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead>' : '') +
          '<tbody>' + b.rows.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>' +
          (b.cap ? '<div class="footnote" style="border:0;margin-top:8px;padding:0">' + b.cap + '</div>' : '');
      case 'terms':
        return '<dl class="terms">' + b.x.map(function (p) {
          return '<div class="term"><dt>' + p[0] + '</dt><dd>' + p[1] + '</dd></div>';
        }).join('') + '</dl>';
      default: return '';
    }
  }

  /* ---------------- task renderers ---------------- */
  function taskHead(t, i) {
    var st = store.get(t.id);
    var stateText = st === 'right' ? 'решено верно' : (st === 'wrong' ? 'была ошибка' : '');
    return '<div class="task-head">' +
      '<span class="task-num">Задание ' + (i + 1) + '</span>' +
      '<span class="task-type">' + (TYPE_LABEL[t.type] || 'Задание') + '</span>' +
      '<span class="task-state">' + stateText + '</span>' +
      '</div>';
  }

  function taskBody(t) {
    var body = '';

    if (t.type === 'single' || t.type === 'multi') {
      var multi = t.type === 'multi';
      body = '<div class="opts">' + t.options.map(function (o, k) {
        return '<label class="opt' + (multi ? ' cb' : '') + '">' +
          '<input type="' + (multi ? 'checkbox' : 'radio') + '" name="q-' + t.id + '" value="' + k + '">' +
          '<span class="mark" aria-hidden="true"></span>' +
          '<span>' + o + '</span>' +
          '</label>';
      }).join('') + '</div>';
    } else if (t.type === 'truefalse') {
      body = '<div class="tf-list">' + t.statements.map(function (s, k) {
        return '<div class="tf-row" data-tf="' + k + '">' +
          '<div class="tf-text">' + s.x + '</div>' +
          '<div class="seg">' +
          '<label><input type="radio" name="tf-' + t.id + '-' + k + '" value="1"><span>Верно</span></label>' +
          '<label><input type="radio" name="tf-' + t.id + '-' + k + '" value="0"><span>Неверно</span></label>' +
          '</div></div>';
      }).join('') + '</div>';
    } else if (t.type === 'match') {
      body = '<div class="match-grid">' + t.left.map(function (l, k) {
        return '<div class="match-row" data-match="' + k + '">' +
          '<div class="m-left"><b>' + LETTERS[k] + '.</b> ' + l + '</div>' +
          '<select aria-label="Соответствие для пункта ' + LETTERS[k] + '">' +
          '<option value="">— выбрать —</option>' +
          t.right.map(function (r, j) {
            return '<option value="' + j + '">' + (j + 1) + '. ' + r + '</option>';
          }).join('') +
          '</select></div>';
      }).join('') + '</div>';
    } else if (t.type === 'order') {
      body = '<div class="order-wrap" data-order="' + t.id + '">' +
        '<div class="order-hint">Нажимайте на элементы в правильном порядке — они выстроятся в цепочку. Нажмите на номер, чтобы вернуть элемент.</div>' +
        '<div class="order-list" data-role="seq"></div>' +
        '<div class="place-pool" data-role="pool">' + t.items.map(function (it, k) {
          return '<button type="button" class="pchip" data-i="' + k + '">' + it + '</button>';
        }).join('') + '</div>' +
        '</div>';
    } else if (t.type === 'classify') {
      body = '<div class="place" data-classify="' + t.id + '">' +
        '<div class="place-pool" data-role="pool">' + t.items.map(function (it, k) {
          return '<button type="button" class="pchip" data-i="' + k + '">' + it.x + '</button>';
        }).join('') + '</div>' +
        '<div class="bins">' + t.bins.map(function (b, j) {
          return '<div class="bin" data-bin="' + j + '">' +
            '<div class="bin-title">' + b + '</div>' +
            '<div class="bin-items" data-role="binitems"></div>' +
            '</div>';
        }).join('') + '</div>' +
        '</div>';
    } else if (t.type === 'number') {
      body = '<div class="num-row">' +
        '<input type="text" inputmode="decimal" placeholder="Ответ" aria-label="Числовой ответ" autocomplete="off">' +
        (t.unit ? '<span class="num-unit">' + t.unit + '</span>' : '') +
        '</div>';
    } else if (t.type === 'short') {
      body = '<div class="num-row">' +
        '<input type="text" placeholder="Ответ запишите словом" aria-label="Короткий ответ" autocomplete="off">' +
        '</div>';
    }

    return body;
  }

  function renderTask(t, i) {
    var st = store.get(t.id);
    return '<article class="task' + (st ? ' previously' : '') + '" data-task="' + t.id + '" data-type="' + t.type + '"' +
      (st ? ' data-state="' + st + '"' : '') + '>' +
      taskHead(t, i) +
      '<div class="task-q">' + t.q + '</div>' +
      (t.figure ? '<div class="exam-fig" style="margin:0 0 14px">' + t.figure + (t.figcap ? '<div class="fig-cap">' + t.figcap + '</div>' : '') + '</div>' : '') +
      (t.table ? '<div class="trial-table-wrap" style="margin:0 0 14px">' + t.table + '</div>' : '') +
      taskBody(t) +
      '<div class="task-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="check">Проверить</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="reset" hidden>Ещё раз</button>' +
      '<span class="hint">' + (t.type === 'multi' ? 'Выберите все верные варианты' : '') + '</span>' +
      '</div>' +
      '<div class="feedback" role="status"></div>' +
      '</article>';
  }

  /* ---------------- answer reading / checking ---------------- */
  function readAnswer(task, root) {
    if (task.type === 'single') {
      var r = $('input:checked', root);
      return r ? Number(r.value) : null;
    }
    if (task.type === 'multi') {
      var v = $$('input:checked', root).map(function (i) { return Number(i.value); }).sort();
      return v.length ? v : null;
    }
    if (task.type === 'truefalse') {
      var arr = task.statements.map(function (s, k) {
        var r = $('input[name="tf-' + task.id + '-' + k + '"]:checked', root);
        return r ? r.value === '1' : null;
      });
      return arr.some(function (x) { return x === null; }) ? null : arr;
    }
    if (task.type === 'match') {
      var sels = $$('select', root).map(function (s) { return s.value === '' ? null : Number(s.value); });
      return sels.some(function (x) { return x === null; }) ? null : sels;
    }
    if (task.type === 'order') {
      var ow = $('[data-order]', root);
      var seq = (ow && ow.__seq) || [];
      return seq.length === task.items.length ? seq.slice() : null;
    }
    if (task.type === 'classify') {
      var cw = $('[data-classify]', root);
      var asg = (cw && cw.__assign) || {};
      var out = [];
      for (var i = 0; i < task.items.length; i++) {
        if (asg[i] === undefined) return null;
        out.push(asg[i]);
      }
      return out;
    }
    if (task.type === 'number') {
      var inp = $('input[type="text"]', root);
      if (!inp) return null;
      var raw = inp.value.trim().replace(/\s/g, '').replace(',', '.');
      if (raw === '') return null;
      var num = Number(raw);
      return isNaN(num) ? null : num;
    }
    if (task.type === 'short') {
      var sh = $('.num-row input[type="text"]', root);
      if (!sh) return null;
      var v = sh.value.trim();
      return v === '' ? null : norm(v);
    }
    return null;
  }

  function norm(s) {
    return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function isCorrect(task, ans) {
    if (ans === null || ans === undefined) return false;
    switch (task.type) {
      case 'single': return ans === task.answer;
      case 'multi': return eq(ans, task.answer.slice().sort(function (a, b) { return a - b; }));
      case 'truefalse': return eq(ans, task.statements.map(function (s) { return s.v; }));
      case 'match': return eq(ans, task.answer);
      case 'order': return eq(ans, task.answer);
      case 'classify': return eq(ans, task.items.map(function (it) { return it.b; }));
      case 'number':
        var tol = task.tol === undefined ? 0.01 : task.tol;
        return Math.abs(ans - task.answer) <= tol + 1e-9;
      case 'short':
        var list = [task.answer].concat(task.variants || []).map(norm);
        return list.indexOf(norm(ans)) !== -1;
    }
    return false;
  }

  function correctText(task) {
    switch (task.type) {
      case 'single': return task.options[task.answer];
      case 'multi': return task.answer.map(function (i) { return task.options[i]; }).join('; ');
      case 'truefalse':
        return task.statements.map(function (s, k) {
          return LETTERS[k] + ' — ' + (s.v ? 'верно' : 'неверно');
        }).join(', ');
      case 'match':
        return task.left.map(function (l, k) {
          return LETTERS[k] + ' → ' + (task.answer[k] + 1);
        }).join(', ');
      case 'order':
        return task.answer.map(function (i) { return task.items[i]; }).join(' → ');
      case 'classify':
        return task.items.map(function (it) { return it.x + ' — ' + task.bins[it.b]; }).join('; ');
      case 'number': return String(task.answer).replace('.', ',') + (task.unit ? ' ' + task.unit : '');
      case 'short': return task.answer;
    }
    return '';
  }

  function applyMarks(task, root, ok) {
    root.classList.add('locked');
    if (task.type === 'single' || task.type === 'multi') {
      var chosen = $$('input:checked', root).map(function (i) { return Number(i.value); });
      var right = task.type === 'single' ? [task.answer] : task.answer;
      $$('.opt', root).forEach(function (o, k) {
        if (right.indexOf(k) !== -1) o.classList.add('is-right');
        if (chosen.indexOf(k) !== -1 && right.indexOf(k) === -1) o.classList.add('is-wrong');
      });
    } else if (task.type === 'truefalse') {
      $$('.tf-row', root).forEach(function (row, k) {
        var val = $('input:checked', row);
        var got = val ? val.value === '1' : null;
        row.classList.add(got === task.statements[k].v ? 'is-right' : 'is-wrong');
      });
    } else if (task.type === 'match') {
      $$('.match-row', root).forEach(function (row, k) {
        var sel = $('select', row);
        var got = sel.value === '' ? null : Number(sel.value);
        row.classList.add(got === task.answer[k] ? 'is-right' : 'is-wrong');
      });
    } else if (task.type === 'order') {
      var ow = $('[data-order]', root);
      var seq = (ow && ow.__seq) || [];
      $$('.order-item', root).forEach(function (item, pos) {
        var idx = Number(item.dataset.i);
        item.classList.add(seq[pos] === task.answer[pos] ? 'is-right' : 'is-wrong');
        item.querySelector('.oi-x').textContent = '';
      });
    } else if (task.type === 'classify') {
      var cw = $('[data-classify]', root);
      var asg = (cw && cw.__assign) || {};
      $$('.pchip', root).forEach(function (chip) {
        var i = Number(chip.dataset.i);
        chip.classList.add(asg[i] === task.items[i].b ? 'is-right' : 'is-wrong');
      });
    } else if (task.type === 'number') {
      var inp = $('input[type="text"]', root);
      inp.classList.add(ok ? 'is-right' : 'is-wrong');
    } else if (task.type === 'short') {
      var sh = $('.num-row input[type="text"]', root);
      if (sh) sh.classList.add(ok ? 'is-right' : 'is-wrong');
    }
  }

  function showFeedback(root, ok, task) {
    var fb = $('.feedback', root);
    if (!fb) return;
    fb.className = 'feedback show ' + (ok ? 'ok' : 'no');
    var icon = ok
      ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5 6 12l7.5-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var head = ok ? 'Верно' : 'Есть ошибка';
    var why = '';
    if (!ok && (task.type === 'single' || task.type === 'multi')) {
      var chosenEls = $$('input:checked', root).map(function (i) { return Number(i.value); });
      var rightIdx = task.type === 'single' ? [task.answer] : task.answer;
      var wrongPick = chosenEls.filter(function (k) { return rightIdx.indexOf(k) === -1; });
      var missedPick = rightIdx.filter(function (k) { return chosenEls.indexOf(k) === -1; });
      var pickNum = function (list) {
        return list.map(function (k) { return String(k + 1) + '. ' + task.options[k]; }).join('; ') || '—';
      };
      why = wrongPick.length
        ? '<p style="margin-top:6px"><b>Почему неверно:</b> вы отметили ' + pickNum(wrongPick) + (missedPick.length ? ' и не отметили ' + pickNum(missedPick) : '') + '.</p>'
        : (missedPick.length ? '<p style="margin-top:6px"><b>Почему неверно:</b> не хватает верного: ' + pickNum(missedPick) + '.</p>' : '');
    }
    var ans = ok ? '' : '<p style="margin-top:6px"><b>Правильный ответ:</b> ' + correctText(task) + '</p>';
    fb.innerHTML = '<div class="fb-title">' + icon + head + '</div>' + why + '<p>' + (task.explain || '') + '</p>' + ans;
  }

  function evaluate(task, root, opts) {
    opts = opts || {};
    var ans = readAnswer(task, root);
    if (ans === null) {
      if (!opts.silent) toast(task.type === 'order' ? 'Соберите последовательность полностью' : 'Сначала выберите ответ');
      return null;
    }
    var ok = isCorrect(task, ans);
    applyMarks(task, root, ok);
    showFeedback(root, ok, task);
    root.dataset.state = ok ? 'correct' : 'wrong';
    var stateEl = $('.task-state', root);
    if (stateEl) stateEl.textContent = ok ? 'решено верно' : 'была ошибка';
    var checkBtn = $('[data-act="check"]', root);
    var resetBtn = $('[data-act="reset"]', root);
    if (checkBtn) checkBtn.hidden = true;
    if (resetBtn) {
      resetBtn.hidden = false;
      resetBtn.textContent = 'Ещё раз';
    }
    store.set(task.id, ok ? 'right' : 'wrong');
    actLog(ok); /* C1: трекер активности по дням */
    paintProgress();
    refreshSidebar();
    refreshModuleCounters();
    refreshCheckpoint();
    markSidebar(currentRoute());
    if (ok) playRingSound();
    checkAchievements(false);
    return ok;
  }

  function resetTask(task, root) {
    root.classList.remove('locked');
    root.dataset.state = store.get(task.id) || '';
    $$('.is-right,.is-wrong', root).forEach(function (n) { n.classList.remove('is-right', 'is-wrong'); });
    $$('input', root).forEach(function (i) { i.checked = false; });
    $$('select', root).forEach(function (s) { s.value = ''; });
    var inp = $('.num-row input', root);
    if (inp) { inp.value = ''; inp.classList.remove('is-right', 'is-wrong'); }
    var fb = $('.feedback', root);
    if (fb) { fb.className = 'feedback'; fb.innerHTML = ''; }
    var checkBtn = $('[data-act="check"]', root);
    var resetBtn = $('[data-act="reset"]', root);
    if (checkBtn) checkBtn.hidden = false;
    if (resetBtn) resetBtn.hidden = true;

    if (task.type === 'order') {
      var ow = $('[data-order]', root);
      if (ow) { ow.__seq = []; paintOrder(task, ow); }
    }
    if (task.type === 'classify') {
      var cw = $('[data-classify]', root);
      if (cw) { cw.__assign = {}; cw.__picked = null; paintClassify(task, cw); }
    }
  }

  /* ---------------- order / classify painting ---------------- */
  function paintOrder(task, root) {
    var seq = root.__seq || [];
    var seqBox = $('[data-role="seq"]', root);
    var pool = $('[data-role="pool"]', root);
    if (!seqBox || !pool) return;
    seqBox.innerHTML = seq.map(function (idx, pos) {
      return '<button type="button" class="order-item" data-pos="' + pos + '">' +
        '<span class="oi-num done">' + (pos + 1) + '</span>' +
        '<span>' + task.items[idx] + '</span>' +
        '<span class="oi-x" aria-hidden="true">×</span>' +
        '</button>';
    }).join('');
    $$('.pchip', pool).forEach(function (chip) {
      var used = seq.indexOf(Number(chip.dataset.i)) !== -1;
      chip.style.display = used ? 'none' : '';
    });
    if (seq.length) pool.style.display = 'flex'; else pool.style.display = 'flex';
  }

  function paintClassify(task, root) {
    var asg = root.__assign || {};
    var pool = $('[data-role="pool"]', root);
    if (!pool) return;
    var chips = {};
    $$('.pchip', pool).forEach(function (c) { chips[c.dataset.i] = c; });

    $$('.bin', root).forEach(function (bin) {
      var j = Number(bin.dataset.bin);
      var items = $('[data-role="binitems"]', bin);
      if (!items) return;
      items.innerHTML = '';
      Object.keys(asg).forEach(function (key) {
        if (asg[key] !== j) return;
        var chip = chips[key];
        if (!chip) return;
        var clone = chip.cloneNode(true);
        clone.classList.add('placed');
        clone.classList.remove('picked');
        items.appendChild(clone);
        chip.style.display = 'none';
      });
    });
    Object.keys(chips).forEach(function (key) {
      if (asg[key] === undefined) chips[key].style.display = '';
    });
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    var scoped = scopedModules();
    var s = globalStats();
    var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    var next = null;
    for (var i = 0; i < scoped.length; i++) {
      var st = moduleStats(scoped[i]);
      if (st.done < st.total) { next = scoped[i]; break; }
    }
    if (!next) next = scoped[0];

    var isTech = profile === 'tech';
    var profileName = isTech ? 'ТТТТ' : 'КДДТ';
    var otherName = isTech ? 'КДДТ' : 'ТТТТ';
    var profileFull = isTech
      ? 'Техника, технологии и техническое творчество'
      : 'Культура дома, дизайн и технологии';

    var counts = { core: 0, tech: 0, home: 0 };
    MODULES.forEach(function (m) { counts[m.group]++; });

    /* Модернизация 13: баннер начального опроса, пока он не пройден */
    var surveyHtml = '';
    if (!surveyFilled()) {
      surveyHtml = '<div class="panel" style="margin-bottom:20px"><div class="panel-body surv-banner">' +
        '<div><div class="kicker">Персональный план</div><b class="surv-banner-title">Начни с опроса — сайт подберёт темп, темы и расписание</b>' +
        '<p class="hint" style="margin:4px 0 0">4 вопроса за минуту. Ответы можно изменить в любой момент.</p></div>' +
        '<button type="button" class="btn btn-primary" data-go="#/welcome">Пройти опрос</button>' +
        '</div></div>';
    } else if (schedule && schedule.slots && schedule.slots.length) {
      var nx = scheduleNext();
      surveyHtml = '<div class="panel" style="margin-bottom:20px"><div class="panel-body surv-banner">' +
        '<div><div class="kicker">Твоё расписание</div><b class="surv-banner-title">' + (nx ? 'Ближайшее занятие: ' + scheduleSlotLabelPref(nx) : 'Занятий на этой неделе больше нет') + '</b>' +
        '<p class="hint" style="margin:4px 0 0">Напомним за ' + ((schedule && schedule.remind) || 20) + ' минут до начала. ' + scheduleWeekLabel() + '.</p></div>' +
        '<button type="button" class="btn btn-outline" data-go="#/schedule">Расписание</button>' +
        '</div></div>';
    }

    var html = '<div class="wrap-wide">';
    html += '<section class="hero"><div class="hero-in">' +
      '<div class="eyebrow">ВсОШ · труд (технология) · профиль ' + profileName + '</div>' +
      '<h1>Теория, которую <em>спрашивают</em> на муниципальном и региональном этапе</h1>' +
      '<p>Профиль «' + profileFull + '»: ' + scoped.length + ' тем, разбор типовых формулировок и интерактивные задания. Всё работает офлайн, прогресс сохраняется в браузере.</p>' +
      '<div class="hero-actions">' +
      '<button type="button" class="btn btn-primary" data-go="#/m/' + next.id + '">' + (s.done ? 'Продолжить: ' + next.title : 'Начать подготовку') + '</button>' +
      '<button type="button" class="btn btn-ghost" data-go="#/trainer">Пробный тур</button>' +
      '</div>' +
      '<div class="facts">' +
      '<div class="fact"><b>' + scoped.length + '</b><span>тем в вашем профиле</span></div>' +
      '<div class="fact"><b>' + s.total + '</b><span>' + plural(s.total, ['задание', 'задания', 'заданий']) + ' в тренажёре</span></div>' +
      '<div class="fact"><b>2</b><span>профиля олимпиады</span></div>' +
      '<div class="fact"><b>' + pct + '%</b><span>пройдено вами</span></div>' +
      '</div></div></section>';

    html += surveyHtml;

    html += '<div class="sec-head"><div><div class="kicker">Маршрут</div><h2>Общая часть и профиль ' + profileName + '</h2></div>' +
      '<p>Общая часть нужна обоим профилям</p></div>';
    html += '<div class="grid-2">';

    html += '<div class="track g-core card-link" role="button" tabindex="0" data-go="#/m/' + firstOf('core') + '">' +
      '<div class="track-top"><span class="track-badge">Общая часть</span><span class="sb-num">' + counts.core + '</span></div>' +
      '<h3>' + GROUPS.core.label + '</h3>' +
      '<p>' + GROUPS.core.desc + ': производство, проект, экономика, профессии, охрана труда, черчение.</p>' +
      '<div class="track-foot"><span>Тем: <b>' + counts.core + '</b></span><span>с них начинают</span></div>' +
      '</div>';

    if (isTech) {
      html += '<div class="track g-tech card-link" role="button" tabindex="0" data-go="#/m/' + firstOf('tech') + '">' +
        '<div class="track-top"><span class="track-badge">Ваш профиль</span><span class="sb-num">' + counts.tech + '</span></div>' +
        '<h3>ТТТТ</h3>' +
        '<p>' + GROUPS.tech.desc + ': древесина, металлы и пластмассы, машины и планетарные передачи, электрические цепи, роботы, 3D.</p>' +
        '<div class="track-foot"><span>Тем: <b>' + counts.tech + '</b></span><span>техника и технологии</span></div>' +
        '</div>';
    } else {
      html += '<div class="track g-home card-link" role="button" tabindex="0" data-go="#/m/' + firstOf('home') + '">' +
        '<div class="track-top"><span class="track-badge">Ваш профиль</span><span class="sb-num">' + counts.home + '</span></div>' +
        '<h3>КДДТ</h3>' +
        '<p>' + GROUPS.home.desc + ': текстиль, швейная машина, конструирование, кулинария, дом.</p>' +
        '<div class="track-foot"><span>Тем: <b>' + counts.home + '</b></span><span>технологии дома</span></div>' +
        '</div>';
    }

    html += '</div>';

    html += '<div class="profile-note">Показаны общая часть и профиль <b>' + profileName + '</b>. ' +
      'Профиль ' + otherName + ' скрыт из меню — <button type="button" class="btn btn-outline btn-sm" data-profile="' +
      (isTech ? 'home' : 'tech') + '">открыть ' + otherName + '</button></div>';

    if (settings.achievements) html += achievementsBlock();

    html += '<div class="sec-head"><div><div class="kicker">Формат</div><h2>Как устроен теоретический тур</h2></div>' +
      '<p><button type="button" class="link-btn" data-go="#/cheatsheet" style="color:var(--blue)">Шпаргалка по формулам →</button></p></div>';
    html += '<div class="grid-3">' +
      '<div class="card"><h3>Задания с выбором</h3><p>Один или несколько верных ответов. За неполный выбор балл не начисляют, поэтому читайте формулировку до конца: «выберите все верные».</p></div>' +
      '<div class="card"><h3>Соответствия и порядок</h3><p>Классика олимпиады: сопоставить инструмент и операцию, расставить этапы проекта, распределить материалы по группам.</p></div>' +
      '<div class="card"><h3>Расчёт и кейс</h3><p>Закон Ома, стоимость электроэнергии, себестоимость изделия, расход материала. В конце — открытый вопрос или кейс на 3–5 баллов.</p></div>' +
      '</div>';

    html += '<div class="sec-head"><div><div class="kicker">Порядок работы</div><h2>Как заниматься по сайту</h2></div></div>';
    html += '<div class="grid-3">' +
      '<div class="card"><h3>1. Прочитайте теорию</h3><p>В каждой теме — только то, что реально встречается в заданиях: определения, классификации, таблицы, формулы.</p></div>' +
      '<div class="card"><h3>2. Закройте и ответьте</h3><p>Задания по теме идут сразу после теории. Ошибка не страшна: сразу видно объяснение и верный ответ.</p></div>' +
      '<div class="card"><h3>3. Соберите пробный тур</h3><p>В тренажёре можно взять 20–30 случайных заданий с таймером и посмотреть, где теряются баллы.</p></div>' +
      '</div>';

    html += '<div class="footnote"><b>Важно.</b> Темы собраны по разделам предмета «Труд (технология)» и типам заданий теоретического тура. Конкретный набор вопросов на каждом этапе определяет региональная предметно-методическая комиссия, поэтому используйте сайт как систему повторения, а не как «слив» варианта. Официальные задания и ответы прошлых лет публикуются на vos.olimpiada.ru.</div>';
    html += '</div>';
    return html;
  }

  function firstOf(group) {
    var m = MODULES.filter(function (x) { return x.group === group; })[0];
    return m ? m.id : MODULES[0].id;
  }

  function viewModule(id) {
    var m = MODULES.filter(function (x) { return x.id === id; })[0];
    if (!m) return '<div class="wrap"><div class="empty">Тема не найдена. <button type="button" class="link-btn" data-go="#/" style="color:var(--blue)">На главную</button></div></div>';
    var st = moduleStats(m);

    var html = '<div class="wrap">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>' + GROUPS[m.group].label + '</span></div>';
    html += '<header class="mod-head g-' + m.group + '">' +
      '<div class="mod-head-top"><div class="mod-num">' + moduleNumber(m) + '</div>' +
      '<span class="chip">' + GROUPS[m.group].label + '</span>' +
      (st.done === st.total && st.total ? '<span class="chip chip-ok">тема закрыта</span>' : '') +
      '</div>' +
      '<h1>' + m.title + '</h1>' +
      '<p class="mod-sub">' + m.summary + '</p>' +
      '<div class="chips">' +
      '<span class="chip">Заданий: <b>' + st.total + '</b></span>' +
      '<span class="chip">Верно решено: <b data-solved>' + st.done + ' / ' + st.total + '</b></span>' +
      (m.exam ? '<span class="chip">' + m.exam + '</span>' : '') +
      '</div></header>';

    html += '<div class="block-title">Теория</div>';
    html += '<article class="theory" style="--mc:var(' + (m.group === 'core' ? '--teal' : m.group === 'tech' ? '--blue' : '--rose') + ')">' +
      (m.theory || []).map(renderBlock).join('') + '</article>';

    html += renderCheckpoint(m);

    html += '<div class="block-title" id="tasksSection">Интерактивные задания <span class="count" data-count>' + st.done + ' / ' + st.total + '</span></div>';
    html += '<div class="tasks" data-tasks>' +
      (m.tasks || []).map(function (t, i) { return renderTask(t, i); }).join('') + '</div>';

    var navList = scopedModules();
    var navPos = navList.indexOf(m);
    if (navPos === -1) { navList = MODULES; navPos = m.index; }
    var prev = navList[navPos - 1], next = navList[navPos + 1];
    html += '<div class="sec-head" style="margin-top:40px">' +
      (prev ? '<button type="button" class="btn btn-outline btn-sm" data-go="#/m/' + prev.id + '">← ' + prev.title + '</button>' : '<span></span>') +
      (next ? '<button type="button" class="btn btn-outline btn-sm" data-go="#/m/' + next.id + '">' + next.title + ' →</button>' : '<button type="button" class="btn btn-outline btn-sm" data-go="#/trainer">Пробный тур →</button>') +
      '</div>';
    html += '</div>';
    return html;
  }

  function viewCheatsheet() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Шпаргалка</span></div>';
    html += '<header class="mod-head"><h1>Шпаргалка: формулы, числа, классификации</h1>' +
      '<p class="mod-sub">Одна страница для повторения за день до тура. Печатается на А4 — кнопка ниже.</p>' +
      '<div class="chips"><span class="chip">Формулы</span><span class="chip">Единицы</span><span class="chip">Классификации</span><span class="chip">Частые ловушки</span></div>' +
      '</header>';
    html += '<div class="task-actions" style="margin:0 0 20px"><button type="button" class="btn btn-primary btn-sm" id="printBtn">Распечатать</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="resetProgress">Сбросить прогресс</button></div>';
    html += '<div class="cheat-grid">';
    CHEATSHEET.forEach(function (c) {
      html += '<section class="cheat"><h3><span class="dot"></span>' + c.title + '</h3>' + c.html + '</section>';
    });
    html += '</div>';
    html += '<div class="footnote">Значения даны в учебном округлении, достаточном для олимпиадных расчётов. Если в задании указаны свои данные — считайте по ним.</div>';
    html += '</div>';
    return html;
  }

  function viewTrainer() {
    var html = '<div class="wrap">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Пробный тур</span></div>';
    var wCommon = TRIAL_POOL.filter(function (t) { return t.part === 'common'; }).reduce(function (s, t) { return s + (t.weight || 0); }, 0);
    var wSpecial = TRIAL_POOL.filter(function (t) { return t.part === 'special'; }).reduce(function (s, t) { return s + (t.weight || 0); }, 0);
    var wCreative = TRIAL_POOL.filter(function (t) { return t.part === 'creative'; }).length;
    html += '<header class="mod-head"><h1>Пробный тур · региональный этап</h1>' +
      '<p class="mod-sub">Полный вариант по образцу РЭ ВсОШ по труду (технологии): общая часть, специальная часть и творческое задание. Максимум 30 баллов, время 120 минут.</p>' +
      '<div class="chips"><span class="chip">Общая часть — ' + fmtScore(wCommon) + ' баллов</span><span class="chip">Специальная часть — ' + fmtScore(wSpecial) + ' баллов</span><span class="chip">Творческое задание — 5 баллов (из ' + wCreative + ' на выбор)</span></div>' +
      '</header>';
    html += '<div id="trainerBox">' + trainerSetup() + '</div>';
    html += '</div>';
    return html;
  }

  function trainerSetup() {
    var stat = '<div class="panel"><div class="panel-head"><h2>Соберите вариант</h2>' +
      '<span class="chip">' + TRIAL_POOL.length + ' заданий в пуле</span></div>' +
      '<div class="panel-body">' +
      '<div class="setup-grid">' +
      '<div class="field"><label for="trMode">Режим</label>' +
      '<select id="trMode">' +
      '<option value="exam">Зачёт — полный тур (120 минут)</option>' +
      '<option value="practice">Тренировка — с проверкой сразу</option>' +
      '</select>' +
      '<div class="hint">В зачёте ответы проверяются в конце, как на олимпиаде.</div></div>' +
      '<div class="field"><label for="trScope">Какой вариант</label>' +
      '<select id="trScope">' +
      '<option value="full">Полный — общая + специальная + творческое</option>' +
      '<option value="common">Только общая часть</option>' +
      '<option value="special">Только специальная часть</option>' +
      '<option value="ticket">Случайный билет — N заданий из всей базы</option>' +
      '</select>' +
      '<div class="hint">Творческое задание входит только в полный вариант. Билет собирается случайно из всех тем и обоих профилей.</div></div>' +
      '<div class="field" id="ticketNumField" hidden><label for="trNum">Заданий в билете</label>' +
      '<select id="trNum">' +
      '<option value="10">10 заданий</option>' +
      '<option value="15">15 заданий</option>' +
      '<option value="20" selected>20 заданий</option>' +
      '<option value="25">25 заданий</option>' +
      '<option value="30">30 заданий</option>' +
      '</select>' +
      '<div class="hint">Случайная выборка из всего банка: общая часть и оба профиля.</div></div>' +
      '</div>' +
      '<div class="task-actions"><button type="button" class="btn btn-primary" id="startTrainer">Начать</button>' +
      '<span class="hint" id="poolInfo"></span></div>' +
      '</div></div>';
    return stat;
  }

  function poolFor(profile) {
    var list = [];
    MODULES.forEach(function (m) {
      if (profile === 'all' || profile === 'mix') list = list.concat(m.tasks.map(function (t) { return { t: t, m: m }; }));
      else if (m.group === profile) list = list.concat(m.tasks.map(function (t) { return { t: t, m: m }; }));
    });
    return list;
  }

  function shuffle(a) {
    var arr = a.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /* ---------------- trainer runtime ---------------- */
  var exam = null;
  var timerId = null;

  var TRIAL_PARTS = {
    common:   { label: 'Общая часть', start: 1 },
    special:  { label: 'Специальная часть', start: 9 },
    creative: { label: 'Творческое задание', start: 26 }
  };
  var TRIAL_TIME = 120 * 60; // 120 минут

  /* Модернизация 5: случайный билет — N заданий из всего банка (обе части и оба профиля) */
  function ticketItems(n) {
    var num = parseInt(n, 10) || 20;
    var pool = [];
    MODULES.forEach(function (m) {
      (m.tasks || []).forEach(function (t) {
        var task = typeof t === 'object' && t && t.id ? t : null;
        if (task && (task.ans !== undefined || task.options || task.type)) pool.push(task);
      });
    });
    // Если заданий меньше запрошенного — берём все (
    if (!pool.length) return [];
    var picked = shuffle(pool).slice(0, Math.min(num, pool.length));
    return picked;
  }

  function trialByScope(scope) {
    if (scope === 'common') return TRIAL_POOL.filter(function (t) { return t.part === 'common'; });
    if (scope === 'special') return TRIAL_POOL.filter(function (t) { return t.part === 'special'; });
    // Полный вариант: все задания обшей/специальной частей + одно случайное творческое
    var nonCreative = TRIAL_POOL.filter(function (t) { return t.part !== 'creative'; });
    var creatives = TRIAL_POOL.filter(function (t) { return t.part === 'creative'; });
    var pick = creatives.length ? [creatives[Math.floor(Math.random() * creatives.length)]] : [];
    return nonCreative.concat(pick);
  }

  function startTrainer() {
    if (limitsGate(startTrainer)) return;
    var mode = $('#trMode').value;
    var scope = $('#trScope').value;
    var picked = scope === 'ticket' ? ticketItems($('#trNum').value) : shuffle(trialByScope(scope));
    if (!picked.length) { toast('В этой части пока нет заданий'); return; }
    var maxWeight = picked.reduce(function (s, t) { return s + ((t.weight !== undefined ? t.weight : 1) || 0); }, 0);

    if (scope === 'ticket') { /* весь билет — тренировка с проверкой сразу */
      mode = 'practice';
    }

    exam = {
      mode: mode,
      items: picked,
      answers: {},
      startedAt: Date.now(),
      limit: mode === 'exam' ? TRIAL_TIME : 0,
      maxWeight: maxWeight,
      scope: scope
    };

    renderExam();
  }

  function renderExam() {
    var box = $('#trainerBox');
    if (!box || !exam) return;
    var html = '';
    var head = exam.mode === 'exam' ? 'Зачёт' : 'Тренировка';
    html += '<div class="panel" style="margin-bottom:16px"><div class="panel-head">' +
      '<div class="exam-top">' +
      (exam.mode === 'exam' ? '<span class="timer" id="examTimer">--:--</span>' : '<span class="chip">' + head + '</span>') +
      '<span class="chip">' + exam.items.length + ' ' + plural(exam.items.length, ['задание', 'задания', 'заданий']) + '</span>' +
      '<span class="chip">макс. ' + fmtScore(exam.maxWeight) + ' баллов</span>' +
      (exam.mode === 'exam' ? '<span class="chip">120 минут</span>' : '') +
      '</div>' +
      '<div class="task-actions" style="margin:0"><button type="button" class="btn btn-primary btn-sm" id="finishExam">' +
      (exam.mode === 'exam' ? 'Завершить и проверить' : 'Подвести итог') + '</button></div>' +
      '</div></div>';

    var isTicket = exam.scope === 'ticket';
    var parts = ['common', 'special'];
    if (isTicket) parts = ['ticket'];
    if (exam.scope === 're') parts = ['re'];
    if (exam.scope === 'full') parts.push('creative');
    if (exam.scope === 'common') parts = ['common'];
    if (exam.scope === 'special') parts = ['special'];

    parts.forEach(function (p) {
      var items = exam.items.filter(function (t) { return p === 'ticket' || p === 're' ? t.part === undefined : t.part === p; });
      if (!items.length) return;
      var start = (p === 'ticket' || p === 're') ? 1 : TRIAL_PARTS[p].start;
      var title = p === 'ticket' ? 'Случайный билет · ' + items.length + ' ' + plural(items.length, ['задание', 'задания', 'заданий'])
        : (p === 're' ? 'Ваш вариант · ' + items.length + ' ' + plural(items.length, ['задание', 'задания', 'заданий'])
          : TRIAL_PARTS[p].label);
      html += '<div class="panel"><div class="panel-head"><h2>' + title + '</h2>' +
        (p !== 'creative' ? '<span class="chip">' + items.reduce(function (s, t) { return s + ((t.weight !== undefined ? t.weight : 1) || 0); }, 0) + ' баллов</span>' : '<span class="chip">5 баллов</span>') +
        '</div><div class="panel-body' + (p === 'creative' ? ' trial-creative' : '') + '">';
      items.forEach(function (t, i) {
        var num = start + i;
        if (p === 'creative') {
          html += creativeBody(t, num);
        } else {
          html += "<div class='exam-q' data-examq='" + t.id + "'>" +
            "<div class='q-num'>Вопрос " + num + " · " + fmtScore(t.weight !== undefined ? t.weight : 1) + " " + plural(t.weight !== undefined ? t.weight : 1, ['балл', 'балла', 'баллов']) + "</div>" +
            "<div class='q-text'>" + t.q + '</div>' +
            (t.figure ? '<div class="exam-fig">' + t.figure + (t.figcap ? '<div class="fig-cap">' + t.figcap + '</div>' : '') + '</div>' : '') +
            examBody(t) +
            '<div class="q-answer"><b>ОТВЕТ:</b> <span class="ans-placeholder"></span></div>' +
            '</div>';
        }
      });
      html += '</div></div>';
    });

    box.innerHTML = html;
    if (exam.mode === 'exam') startTimer();
    else {
      var topEl = $('#topTimer');
      if (topEl) { topEl.hidden = true; topEl.textContent = ''; }
    }
  }

  function creativeBody(t, num) {
    var html = "<div class='exam-q exam-creative' data-examq='" + t.id + "'>";
    html += "<div class='q-num'>Задание " + num + " · 5 баллов</div>";
    html += '<div class="q-text">' + (t.q || '') + '</div>';
    if (t.figure) html += '<div class="exam-fig">' + t.figure + (t.figcap ? '<div class="fig-cap">' + t.figcap + '</div>' : '') + '</div>';
    // Этапы работы (как в реальном ТЗ олимпиады)
    if (t.steps && t.steps.length) {
      html += '<ol class="trial-steps">' + t.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
    }
    if (t.notes && t.notes.length) {
      html += '<div class="note note-blue" style="margin-top:10px"><b>Примечание.</b> ' + t.notes.join(' ') + '</div>';
    }
    // Критерии оценивания
    if (t.criteria && t.criteria.length) {
      html += '<div class="trial-criteria"><h4>Критерии оценивания (5 баллов):</h4><ul>' +
        t.criteria.map(function (c) { return '<li>' + c + '</li>'; }).join('') + '</ul></div>';
    }
    html += '<div class="trial-answer-box"><label for="cr-ans-" class="trial-ans-label"><b>Ваш ответ:</b></label>' +
      '<textarea class="trial-textarea" placeholder="Впишите ответ по пунктам ТЗ.\n1) Эскиз (описание формы и размеров);\n2) Технологические операции;\n3) Соединение деталей;\n4) Техника безопасности..." rows="8"></textarea></div>';
    // Чек-лист самооценки — как на реальной олимпиаде
    if (t.criteria && t.criteria.length) {
      html += '<div class="trial-selfcheck"><h4>Самооценка по критериям</h4>' +
        t.criteria.map(function (c, k) {
          return '<label class="self-item"><input type="checkbox" data-sel="' + k + '"><span>' + c + '</span></label>';
        }).join('') +
        '</div>';
    }
    html += '<div class="task-actions" style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-act="check">Проверить себя</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="reset" hidden>Сбросить</button></div>';
    html += '<div class="feedback" role="status"></div>';
    html += '</div>';
    return html;
  }

  function checkCreativeSelf(root) {
    // самооценка: сколько критериев отмечено из общего числа
    var boxes = $$('.self-item input[data-sel]', root);
    var done = $$('.self-item input[data-sel]:checked', root).length;
    var out = done + ' из ' + boxes.length + ' критериев отмечено как выполненные';
    var fb = $('.feedback', root);
    if (!fb) return;
    fb.className = 'feedback fb-ok';
    fb.innerHTML = '<div class="fb-title">💡 Самооценка</div><p>' + out +
      '. Отметка по этому разделу не выставляется автоматически: сверьте ответ с критериями и попросите учителя проверить эскиз и технологию.</p>' +
      (done === boxes.length && boxes.length ? '<p style="color:var(--green)">✓ Все критерии отмечены — отличная работа, так держать!</p>' : '') +
      (done < boxes.length && boxes.length ? '<p style="color:var(--ink-3)">Осталось «добить»: ' + (boxes.length - done) + ' пункт(а).</p>' : '');
    var btn = $('[data-act="check"]', root);
    var rst = $('[data-act="reset"]', root);
    if (btn) btn.hidden = true;
    if (rst) { rst.hidden = false; rst.textContent = 'Сбросить'; }
    boxes.forEach(function (b) { b.closest('.self-item').classList.toggle('on', b.checked); });
  }

  function resetCreativeSelf(root) {
    $$('.self-item input[data-sel]', root).forEach(function (b) {
      b.checked = false;
      b.closest('.self-item').classList.remove('on');
    });
    var ta = $('.trial-textarea', root);
    if (ta) ta.value = '';
    var fb = $('.feedback', root);
    if (fb) { fb.className = 'feedback'; fb.innerHTML = ''; }
    var btn = $('[data-act="check"]', root);
    var rst = $('[data-act="reset"]', root);
    if (btn) btn.hidden = false;
    if (rst) rst.hidden = true;
  }

  function examBody(t) {
    var tableHtml = t.table ? '<div class="trial-table-wrap">' + t.table + '</div>' : '';
    if (t.type === 'single' || t.type === 'multi') {
      return tableHtml + '<div class="opts">' + t.options.map(function (o, k) {
        return '<label class="opt' + (t.type === 'multi' ? ' cb' : '') + '">' +
          '<input type="' + (t.type === 'multi' ? 'checkbox' : 'radio') + '" name="ex-' + t.id + '" value="' + k + '">' +
          '<span class="mark" aria-hidden="true"></span><span>' + o + '</span></label>';
      }).join('') + '</div>';
    }
    return '<div class="task" data-task="' + t.id + '" data-type="' + t.type + '" style="border:0;box-shadow:none;padding:0;background:transparent">' +
      tableHtml + taskBody(t) + '</div>';
  }

  function fmtScore(v) {
    return String(v).replace('.', ',');
  }

  function startTimer() {
    clearInterval(timerId);
    var el = $('#examTimer');
    var topEl = $('#topTimer');
    if (topEl) {
      topEl.hidden = false;
      topEl.classList.remove('warn', 'danger');
    }
    var warned5 = false, warned1 = false;
    if (el) el.classList.remove('warn');
    timerId = setInterval(function () {
      var left = exam.limit - Math.floor((Date.now() - exam.startedAt) / 1000);
      if (left <= 0) {
        clearInterval(timerId);
        el.textContent = '00:00';
        if (topEl) { topEl.hidden = true; topEl.textContent = ''; }
        finishExam(true);
        return;
      }
      var mm = String(Math.floor(left / 60)).padStart(2, '0');
      var ss = String(left % 60).padStart(2, '0');
      var label = mm + ':' + ss;
      el.textContent = label;
      el.classList.toggle('warn', left < 300);
      /* Модернизация 3: таймер в шапке + предупреждения за 5 и 1 минуту */
      if (topEl) {
        topEl.textContent = '⏱ ' + label + (exam.mode === 'exam' ? ' · зачёт' : '');
        topEl.classList.toggle('warn', left < 300 && left >= 60);
        topEl.classList.toggle('danger', left < 60);
      }
      if (left === 300 && !warned5) { warned5 = true; toast('Осталось 5 минут!'); }
      if (left === 60 && !warned1) { warned1 = true; toast('Осталась 1 минута — завершите ответы'); }
    }, 500);
  }

  function finishExam(auto) {
    clearInterval(timerId);
    limitsCommit();
    var topEl = $('#topTimer');
    if (topEl) { topEl.hidden = true; topEl.textContent = ''; }
    if (!exam) return;
    var results = exam.items.map(function (t) {
      var root = $('[data-examq="' + t.id + '"]');
      var ans = t.type === 'creative' ? null : (root ? readAnswer(t, root) : null);
      var ok = t.type === 'creative' ? null : isCorrect(t, ans);
      var got = ok ? (t.weight !== undefined ? t.weight : 1) : 0;
      return { item: t, ok: ok, ans: ans, got: got };
    });

    var nonCreative = results.filter(function (r) { return r.item.part !== 'creative'; });
    var right = nonCreative.filter(function (r) { return r.ok; }).length;
    var total = results.reduce(function (s, r) { return s + r.got; }, 0);
    var maxTotal = exam.maxWeight;
    var pct = maxTotal ? Math.round(total / maxTotal * 100) : 0;
    var verdict = pct >= 80 ? 'Уровень призёра регионального этапа: уверенный результат.'
      : pct >= 60 ? 'Хорошо: база есть, добивайте темы с ошибками.'
      : pct >= 40 ? 'Средний результат: вернитесь к теории проблемных тем.'
      : 'Пока рано: пройдите темы по порядку и повторите попытку.';

    /* Модернизация 1,2,4: сохраняем попытку в журнал + детали по заданиям + банк ошибок */
    var seconds = Math.max(1, Math.round((Date.now() - exam.startedAt) / 1000));
    var attempt = {
      id: 'att' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
      mode: exam.mode,
      scope: exam.scope,
      at: new Date().toISOString(),
      seconds: seconds,
      total: maxTotal,
      got: total,
      pct: pct,
      right: right,
      count: nonCreative.length,
      auto: !!auto,
      scopeLabel: scopeLabel(exam.scope),
      modeLabel: exam.mode === 'exam' ? 'Зачёт' : 'Тренировка',
      details: nonCreative.map(function (r) { return { id: r.item.id, ok: !!r.ok, w: r.item.weight !== undefined ? r.item.weight : 1 }; })
    };
    trialHistory.unshift(attempt);
    if (trialHistory.length > 200) trialHistory.length = 200;
    lsSetJson(TRIAL_HISTORY_KEY, trialHistory);

    /* Банк ошибок (модернизация 4): задания, на которые ответили неверно в туре.
       Дополнено (B1): интервальные повторения — при неверном ответе задание ставится
       «в очередь» с nextAt через 1 день; при каждом последующем верном решении
       интервал растягивается 1 → 3 → 7 дней, при новом неверном — сбрасывается на 1 день. */
    var REVIEW_INTERVALS = [1, 3, 7]; // дни
    var now = Date.now();
    var dayMs = 24 * 3600 * 1000;
    var wrongList = nonCreative.filter(function (r) { return !r.ok; });
    var wrongCount = {};
    (wrongList.length ? wrongList : []).forEach(function (r) {
      var prev = mistakeBank.filter(function (p) { return p.id === r.item.id; })[0];
      mistakeBank = mistakeBank.filter(function (m) { return m.id !== r.item.id; });
      wrongCount[r.item.id] = (wrongCount[r.item.id] || 0) + 1;
      mistakeBank.unshift({
        id: r.item.id,
        at: attempt.at,
        attemptId: attempt.id,
        wrongCount: wrongCount[r.item.id] || 1,
        lastWrongAt: now,
        stage: 0,               // сброс: снова день 1
        nextAt: now + dayMs,    // повторить через 1 день
        due: false
      });
    });
    /* Правильно решённые в этом туре задания уходят из очереди повторений */
    nonCreative.filter(function (r) { return r.ok && mistakeBank.some(function (m) { return m.id === r.item.id; }); }).forEach(function (r) {
      mistakeBank = mistakeBank.map(function (m) {
        if (m.id !== r.item.id) return m;
        var st = Math.min((Number(m.stage) || 0) + 1, REVIEW_INTERVALS.length - 1);
        return Object.assign({}, m, {
          stage: st,
          nextAt: now + dayMs * REVIEW_INTERVALS[Math.min(st, REVIEW_INTERVALS.length - 1)],
          lastWrongAt: m.lastWrongAt || now
        });
      });
    });
    if (mistakeBank.length > 500) mistakeBank.length = 500;
    lsSetJson(MISTAKES_KEY, mistakeBank);
    mirrorData();

    var html = '<div class="panel">';
    html += '<div class="score-hero">' +
      '<div class="ring">' +
      '<svg width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="46" fill="none" stroke="#e8ebf1" stroke-width="9"/>' +
      '<circle cx="52" cy="52" r="46" fill="none" stroke="' + (pct >= 60 ? '#15803d' : pct >= 40 ? '#b45309' : '#b42318') + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (2 * Math.PI * 46) + '" stroke-dashoffset="' + (2 * Math.PI * 46 * (1 - pct / 100)) + '"/></svg>' +
      '<div class="ring-val">' + pct + '%</div></div>' +
      '<div><h2>' + fmtScore(total) + ' из ' + fmtScore(maxTotal) + ' баллов</h2>' +
      '<p>' + verdict + '</p>' +
      (auto ? '<p style="color:#b42318;margin-top:6px">Время вышло — вариант проверен автоматически.</p>' : '') +
      '</div></div>';
    html += '<div class="panel-body">' + results.map(function (r, i) {
      var ico = r.item.part === 'creative' ? '★' : (r.ok ? '✓' : '✕');
      var cls = r.item.part === 'creative' ? 'ok' : (r.ok ? 'ok' : 'no');
      return '<div class="result-row">' +
        '<span class="result-ico ' + cls + '">' + ico + '</span>' +
        '<span class="rr-q">' + (i + 1) + '. ' + r.item.q.replace(/<[^>]+>/g, ' ').slice(0, 110) + '</span>' +
        '<span class="rr-mod">' + fmtScore(r.got) + ' б.</span>' +
        '</div>';
    }).join('') + '</div>';
    /* Модернизация 2: разбор неверных ответов прямо на экране результатов */
    var wrongNow = results.filter(function (r) { return r.ok === false; });
    if (wrongNow.length) {
      html += '<div class="panel-body" style="border-top:1px solid var(--line)">' +
        '<div class="sec-head"><div><div class="kicker">Работа над ошибками</div><h2>Разбор ' + wrongNow.length + ' ' + plural(wrongNow.length, ['неверного ответа', 'неверных ответов', 'неверных ответов']) + '</h2></div>' +
        '<p>Правильные ответы и пояснения — повторно их лучше решить самостоятельно.</p></div>' +
        wrongNow.map(function (r) {
          var correct = correctText(r.item);
          var explain = r.item.explain ? '<p style="margin:4px 0 0">' + r.item.explain + '</p>' : '';
          return '<div class="wrong-debrief"><b>' + esc(r.item.q.replace(/<[^>]+>/g, ' ')) + '</b>' +
            '<div class="wd-answer">Правильный ответ: <b>' + esc(correct) + '</b></div>' +
            explain + '</div>';
        }).join('') + '</div>';
    }
    html += '<div class="panel-body" style="border-top:1px solid var(--line);display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-primary" id="againTrainer">Собрать новый вариант</button>' +
      (wrongNow.length ? '<button type="button" class="btn btn-outline" id="retryWrong">Повторить только ошибки (' + wrongNow.length + ')</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-go="#/journal">Журнал попыток</button>' +
      '<button type="button" class="btn btn-ghost" data-go="#/mistakes">Мои ошибки</button>' +
      '<button type="button" class="btn btn-outline" data-go="#/trainer">Настройки варианта</button>' +
      '</div></div>';

    /* B5: протокол итога — отдельный печатный блок с деталями */
    var protocolHtml = protocolBody(attempt, results, total, maxTotal, pct, verdict);
    var proto = '<div class="panel" id="examProtocol" style="margin-top:18px"><div class="panel-body">' +
      '<div class="sec-head"><div><div class="kicker">Б5 · Протокол</div><h2>Протокол итога</h2></div>' +
      '<button type="button" class="btn btn-outline btn-sm" id="printProtocol" data-print="vsosh-trud-protocol">Печать / сохранить в PDF</button></div>' +
      protocolHtml + '</div></div>';
    html += proto;

    $('#trainerBox').innerHTML = html;
    bindNav($('#trainerBox'));
    paintProgress();
    refreshSidebar();
    markSidebar({ type: 'trainer' });
    var rw = $('#retryWrong');
    if (rw) rw.addEventListener('click', function () {
      retryWrongAttempt(attempt);
    });
    var pp = $('#printProtocol');
    if (pp) pp.addEventListener('click', printProtocol);
  }

  /* B5: содержимое печатного протокола олимпиадной попытки */
  function protocolBody(attempt, results, total, maxTotal, pct, verdict) {
    var when = tryFmt(new Date(attempt.at));
    var rows = results.map(function (r, i) {
      var ok = r.item.part === 'creative' ? '—' : (r.ok ? 'верно' : 'ошибка');
      var cls = r.item.part === 'creative' ? '' : (r.ok ? 'ok' : 'no');
      return '<tr class="' + cls + '"><td>' + (i + 1) + '</td>' +
        '<td>' + esc(r.item.q.replace(/<[^>]+>/g, ' ')) + '</td>' +
        '<td>' + fmtScore(r.got) + ' / ' + fmtScore(r.item.weight !== undefined ? r.item.weight : 1) + '</td>' +
        '<td>' + ok + '</td></tr>';
    }).join('');
    return '<table class="pt-table"><caption>Протокол · ' + esc(attempt.scopeLabel || 'вариант') + ' · ' + when + ' · ' + fmtDur(attempt.seconds) + '</caption>' +
      '<thead><tr><th>№</th><th>Задание</th><th>Баллы</th><th>Результат</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td colspan="2"><b>Итого: ' + fmtScore(total) + ' из ' + fmtScore(maxTotal) + ' баллов (' + pct + '%)</b></td>' +
      '<td colspan="2"><b>' + esc(verdict) + '</b></td></tr></tfoot></table>';
  }

  function tryFmt(d) {
    try { return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  function printProtocol() {
    var node = document.getElementById('protocolPrintRoot');
    if (!node) {
      try {
        var proto = document.getElementById('examProtocol');
        if (proto) {
          var w = window.open('', '_blank', 'width=760,height=900');
          if (!w) { toast('Браузер заблокировал окно печати — разрешите всплывающие окна'); return; }
          var baseCss = proto.ownerDocument.querySelector('style, link[rel="stylesheet"]');
          w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Протокол</title>' +
            (baseCss ? baseCss.outerHTML : '') + '</head><body class="print-body">' +
            proto.innerHTML + '</body></html>');
          w.document.close();
          setTimeout(function () { w.focus(); w.print(); }, 350);
          return;
        }
      } catch (e) { toast('Не удалось открыть печать'); return; }
    }
    var c = node.innerHTML;
    var w2 = window.open('', '_blank');
    if (!w2) { toast('Браузер заблокировал окно печати'); return; }
    w2.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Протокол</title></head><body>' + c + '</body></html>');
    w2.document.close();
    setTimeout(function () { w2.focus(); w2.print(); }, 350);
  }

  function scopeLabel(s) {
    return s === 'common' ? 'Общая часть' : s === 'special' ? 'Специальная часть' : s === 'ticket' ? 'Случайный билет' : 'Полный вариант';
  }

  /* Модернизация 2: повторить только задания, где были ошибки, как тренировку */
  function retryWrongAttempt(attempt) {
    if (!attempt || !attempt.details) return;
    var ids = attempt.details.filter(function (d) { return !d.ok; }).map(function (d) { return d.id; });
    var items = ids.map(function (id) {
      var t = findTask(id);
      return t && t.part !== 'creative' ? t : null;
    }).filter(Boolean);
    if (!items.length) { toast('Ошибок в этой попытке не было'); return; }
    exam = {
      mode: 'practice',
      items: shuffle(items),
      answers: {},
      startedAt: Date.now(),
      limit: 0,
      maxWeight: items.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0),
      scope: 'retry-wrong'
    };
    navigateTo('#/trainer');
    renderExam();
    toast('Повторяем только задания с ошибками: ' + items.length);
    var box = $('#trainerBox');
    if (box) box.scrollIntoView({ block: 'start' });
  }

  /* ================ Модернизация 1/6/7: журнал попыток пробного тура ================ */
  function fmtDur(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    if (h) return h + ' ч ' + m + ' мин';
    if (m) return m + ' мин ' + r + ' с';
    return r + ' с';
  }
  function fmtWhen(iso) {
    try { return new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return iso || ''; }
  }
  function journalRow(a, i, selected) {
    var badge = a.mode === 'exam' ? '<span class="chip">Зачёт</span>' : '<span class="chip chip-ok">Тренировка</span>';
    var autoBadge = a.auto ? '<span class="chip chip-warn">время вышло</span>' : '';
    var cls = selected === a.id ? ' class="jr-on"' : '';
    return '<div class="journal-row"' + cls + ' data-jid="' + a.id + '">' +
      '<div class="jr-left"><div class="jr-score">' + fmtScore(a.got) + ' <small>/ ' + fmtScore(a.total) + '</small></div>' +
      '<div class="jr-meta">' + fmtWhen(a.at) + ' · ' + a.modeLabel + ' · ' + a.scopeLabel + '</div>' +
      '<div class="jr-meta">время ' + fmtDur(a.seconds) + (a.right !== undefined ? ' · верно ' + a.right + ' из ' + a.count : '') + '</div></div>' +
      '<div class="jr-right">' + badge + autoBadge +
      '<div class="jr-pct" style="--p:' + (a.pct || 0) + '"><span></span><b>' + (a.pct || 0) + '%</b></div>' +
      '</div></div>';
  }
  function viewJournal() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Журнал попыток</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Результаты</div><h1>Журнал попыток пробного тура</h1>' +
      '<p class="mod-sub">Каждая попытка сохраняется автоматически. Нажмите на строку, чтобы повторить её или посмотреть детали.</p></div>' +
      '<span class="chip">' + plural(trialHistory.length, ['попытка', 'попытки', 'попыток']) + '</span></header>';
    if (!trialHistory.length) {
      html += '<div class="panel"><div class="panel-body empty">Пока нет ни одной попытки. ' +
        '<button type="button" class="btn btn-primary" data-go="#/trainer">Пройти пробный тур</button></div></div>';
    } else {
      var best = trialHistory.reduce(function (a, b) { return (b.pct || 0) > (a.pct || 0) ? b : a; }, trialHistory[0]);
      var avg = Math.round(trialHistory.reduce(function (s, a) { return s + (a.pct || 0); }, 0) / trialHistory.length);
      var acc = partAccuracy(trialHistory);
      html += '<div class="stats-grid">' +
        '<div class="stat-card"><b>' + trialHistory.length + '</b><span>попыток</span></div>' +
        '<div class="stat-card"><b>' + fmtScore(best.got) + '/' + fmtScore(best.total) + '</b><span>лучший результат</span></div>' +
        '<div class="stat-card"><b>' + avg + '%</b><span>среднее</span></div>' +
        '<div class="stat-card"><b>' + trialHistory.filter(function (x) { return x.pct >= 60; }).length + '</b><span>проходных (60%+)</span></div>' +
        '</div>';
      /* Модернизация 6: график баллов и точность по разделам */
      html += '<div class="panel"><div class="panel-body"><div class="sec-head"><div><div class="kicker">Динамика</div><h2>Баллы по попыткам</h2></div></div>' +
        '<div class="exam-fig" style="margin:6px 0 4px">' + journalChart(trialHistory) + '</div>' +
        '<div class="hint" style="margin-top:6px">Точность по разделам (доля верных заданий): общие вопросы — ' + pct1(acc.common) + ', специальные — ' + pct1(acc.special) + '</div></div></div>';
      /* Модернизация 7: экспорт */
      html += '<div class="panel"><div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
        '<b style="margin-right:8px">Экспорт:</b>' +
        '<button type="button" class="btn btn-outline" data-exp="json">Скачать JSON</button>' +
        '<button type="button" class="btn btn-outline" data-exp="csv">Скачать CSV</button>' +
        '<button type="button" class="btn btn-outline" data-exp="print">Печать / PDF</button>' +
        '</div></div>';
      html += '<div class="panel"><div class="journal-list">' + trialHistory.map(function (a) { return journalRow(a); }).join('') + '</div></div>';
      html += '<div class="panel"><div class="panel-body" id="journalDetail">' +
        '<p class="hint">Выберите попытку, чтобы увидеть детали и повторить её.</p></div></div>';
    }
    html += '</div>';
    return html;
  }

  function bindJournal() {
    /* Экспорт (модернизация 7) */
    var ex = $$('[data-exp]');
    ex.forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-exp');
        if (k === 'json') exportJournalJSON();
        else if (k === 'csv') exportJournalCSV();
        else if (k === 'print') printJournal();
      });
    });
    var rows = $$('.journal-row');
    rows.forEach(function (r) {
      r.addEventListener('click', function () {
        rows.forEach(function (x) { x.classList.toggle('jr-on', x === r); });
        var a = null;
        for (var i = 0; i < trialHistory.length; i++) if (trialHistory[i].id === r.getAttribute('data-jid')) { a = trialHistory[i]; break; }
        if (!a) return;
        var det = $('#journalDetail');
        if (!det) return;
        var wrong = (a.details || []).filter(function (d) { return !d.ok; });
        det.innerHTML = '<div class="sec-head"><div><div class="kicker">Попытка</div><h2>' + fmtWhen(a.at) + ' · ' + a.modeLabel + ' · ' + a.scopeLabel + '</h2></div>' +
          '<p>' + fmtScore(a.got) + ' из ' + fmtScore(a.total) + ' баллов (' + (a.pct || 0) + '%), верно ' + (a.right !== undefined ? a.right + ' из ' + a.count : '?') + ', время ' + fmtDur(a.seconds) + (a.auto ? ', время вышло' : '') + '</p></div>' +
          (wrong.length ? '<div class="wrong-debrief" style="margin-top:10px"><b>Задания с ошибками:</b><br>' +
            wrong.map(function (d) { var t = findTask(d.id); return '<span class="rr-q" style="display:block">' + (t ? esc(t.q.replace(/<[^>]+>/g, ' ')) : d.id) + '</span>'; }).join('') + '</div>' : '') +
          '<div class="task-actions" style="margin-top:12px">' +
          '<button type="button" class="btn btn-primary" data-jretry="' + a.id + '">Повторить эту попытку</button>' +
          (wrong.length ? '<button type="button" class="btn btn-outline" data-jwrong="' + a.id + '">Повторить только ошибки</button>' : '') +
          '<button type="button" class="btn btn-ghost" data-jdel="' + a.id + '">Удалить</button>' +
          '</div>';
        var rb = det.querySelector('[data-jretry]');
        if (rb) rb.addEventListener('click', function () { retryAttempt(a); });
        var wb = det.querySelector('[data-jwrong]');
        if (wb) wb.addEventListener('click', function () { retryWrongAttempt(a); });
        var db = det.querySelector('[data-jdel]');
        if (db) db.addEventListener('click', function () {
          trialHistory = trialHistory.filter(function (x) { return x.id !== a.id; });
          lsSetJson(TRIAL_HISTORY_KEY, trialHistory);
          mirrorData();
          viewEl.innerHTML = viewJournal();
          bindJournal();
          toast('Попытка удалена из журнала');
        });
      });
    });
  }

  /* ================ Модернизация 4: «Мои ошибки» — банк неверно решённых заданий ================ */
  function viewMistakes() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Мои ошибки</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Работа над ошибками</div><h1>Мои ошибки</h1>' +
      '<p class="mod-sub">Задания, в которых вы ошибались. Интервал повторения: 1 → 3 → 7 дней. Верный ответ — задание уходит из банка; новая ошибка — снова день 1.</p></div>' +
      '<span class="chip">' + mistakeBank.length + '</span></header>';
    /* B1: интервальные повторения — задания, у которых наступил срок повторения */
    var nowMs = Date.now();
    var dueItems = mistakeBank.filter(function (m) { return !!(m.nextAt) && m.nextAt <= nowMs; });
    var laterItems = mistakeBank.filter(function (m) { return !(m.nextAt) || m.nextAt > nowMs; });
    if (!mistakeBank.length) {
      html += '<div class="panel"><div class="panel-body empty">Банк пуст — отличная работа! Ошибки будут появляться здесь после пробных туров.' +
        '<button type="button" class="btn btn-primary" data-go="#/trainer" style="margin-left:10px">Пройти тур</button></div></div>';
    } else {
      if (dueItems.length) {
        html += '<div class="sec-head"><div><div class="kicker">К повторению</div><h2>Сегодня ' + dueItems.length + '</h2></div>' +
          '<p>Интервал истёк — повторите сейчас, пока помните контекст</p></div>';
        html += '<div class="panel"><div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary" data-re=due>Повторить ' + dueItems.length + ' сейчас</button>' +
          '<span class="hint" style="align-self:center">Верно — интервал вырастет до 3 и 7 дней; ошибка — день 1 снова.</span></div></div>';
        html += '<div id="mistakeList">' + dueItems.map(function (m, i) {
          var t = findTask(m.id);
          if (!t) return '';
          return '<div class="bank-tile" data-mid="' + m.id + '">' +
            '<div class="tag">повтор ' + (Number(m.stage) + 1) + '/3</div>' +
            '<div class="tag">' + (m.n || 1) + '×</div>' +
            '<h4>' + t.q + '</h4>' +
            '<p class="hint">' + esc(correctText(t)) + '</p>' +
            '<div class="wrong-debrief">' + (t.explain ? esc(t.explain) : 'Пояснение: посмотрите верный ответ выше и номер урока по теме.') + '</div>' +
            '<div class="task-actions"><button type="button" class="btn btn-outline" data-reid="' + m.id + '">Перерешать</button>' +
            '<button type="button" class="btn btn-ghost" data-mdel="' + m.id + '">Убрать</button></div>' +
            '</div>';
        }).join('') + '</div>';
      }
      html += '<div class="panel"><div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap">' +
        '<button type="button" class="btn btn-outline" data-re=all>Все ' + mistakeBank.length + ' ошибок</button>' +
        '<button type="button" class="btn btn-ghost" data-mclear=1>Очистить банк</button>' +
        '<span class="hint" style="align-self:center">Банк пополняется после пробных туров; повторение засчитывается как тренировка.</span>' +
        '</div></div>';
      if (laterItems.length) {
        html += '<div class="sec-head" style="margin-top:22px"><div><div class="kicker">Позже</div><h2>Запланировано: ' + laterItems.length + '</h2></div>' +
          '<p>Задания, которые вернутся в очередь через интервал</p></div>';
        html += '<div class="panel" id="mistakeLater"><div class="panel-body">' +
          laterItems.map(function (m) {
            var t = findTask(m.id);
            if (!t) return '';
            var days = m.nextAt ? Math.max(1, Math.round((m.nextAt - nowMs) / (24 * 3600 * 1000))) : '—';
            return '<div class="arow">' +
              '<span class="arow-name" style="cursor:default">' + esc(t.q.replace(/<[^>]+>/g, ' ')) + '</span>' +
              '<span class="arow-num">' + (m.n || 1) + '×</span>' +
              '<span class="arow-err">через ' + days + ' дн.</span>' +
              '</div>';
          }).join('') + '</div></div>';
      }
    }
    html += '</div>';
    return html;
  }

  function bindMistakes() {
    var all = $$('[data-re="all"]');
    all.forEach(function (b) { b.addEventListener('click', function () { redoWrongBank(); }); });
    var due = $$('[data-re="due"]');
    due.forEach(function (b) {
      b.addEventListener('click', function () {
        var items = mistakeBank.filter(function (m) { return !!(m.nextAt) && m.nextAt <= Date.now(); }).map(function (m) { return findTask(m.id); }).filter(Boolean);
        if (!items.length) { toast('Сейчас нет заданий к повторению'); return; }
        exam = { mode: 'practice', items: shuffle(items), answers: {}, startedAt: Date.now(), limit: 0, maxWeight: items.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0), scope: 'bank', mistakeMode: true, review: true };
        navigateTo('#/trainer');
        renderExam();
      });
    });
    var cl = $$('[data-mclear="1"]');
    cl.forEach(function (b) {
      b.addEventListener('click', function () {
        mistakeBank = [];
        lsSetJson(MISTAKES_KEY, mistakeBank);
        mirrorData(); refreshSidebar();
        viewEl.innerHTML = viewMistakes(); bindMistakes();
        toast('Банк ошибок очищен');
      });
    });
    $$('[data-reid]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = findTask(b.getAttribute('data-reid'));
        if (!t) return;
        exam = { mode: 'practice', items: [t], answers: {}, startedAt: Date.now(), limit: 0, maxWeight: t.weight !== undefined ? t.weight : 1, scope: 'one', mistakeMode: true };
        navigateTo('#/trainer');
        renderExam();
      });
    });
    $$('[data-mdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-mdel');
        mistakeBank = mistakeBank.filter(function (x) { return x.id !== id; });
        lsSetJson(MISTAKES_KEY, mistakeBank);
        mirrorData(); refreshSidebar();
        viewEl.innerHTML = viewMistakes(); bindMistakes();
        toast('Задание убрано из банка');
      });
    });
  }

  function redoWrongBank() {
    var items = mistakeBank.map(function (m) { return findTask(m.id); }).filter(Boolean);
    if (!items.length) { toast('Банк пуст'); return; }
    exam = { mode: 'practice', items: shuffle(items), answers: {}, startedAt: Date.now(), limit: 0, maxWeight: items.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0), scope: 'bank', mistakeMode: true };
    navigateTo('#/trainer');
    renderExam();
  }

  function pct1(o) { return o && o.n ? Math.round(o.r / o.n * 100) + '%' : '—'; }

  /* Повторить попытку целиком (тот же набор заданий) */
  function retryAttempt(a) {
    if (!a || !a.details) return;
    var items = a.details.map(function (d) {
      var t = findTask(d.id);
      return t && t.part !== 'creative' ? t : null;
    }).filter(Boolean);
    if (!items.length) { toast('Задания уже недоступны'); return; }
    exam = {
      mode: a.mode,
      items: shuffle(items),
      answers: {},
      startedAt: Date.now(),
      limit: a.mode === 'exam' ? TRIAL_TIME : 0,
      maxWeight: items.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0),
      scope: a.scope
    };
    navigateTo('#/trainer');
    renderExam();
    toast('Повторяем попытку от ' + fmtWhen(a.at));
  }

  /* ================ Модернизация 6: динамика — график баллов и точность по разделам ================ */
  function journalChart(history) {
    if (!history || history.length < 1) return '';
    var W = 640, H = 220, pad = 30;
    var list = history.slice(0, 30).reverse(); // старые слева
    var maxPct = Math.max.apply(null, list.map(function (a) { return a.pct || 0; }));
    if (maxPct < 10) maxPct = 10;
    var step = (W - pad * 2) / Math.max(1, list.length - 1);
    var pts = list.map(function (a, i) {
      var x = pad + i * step;
      var y = H - pad - (a.pct || 0) / maxPct * (H - pad * 2);
      return [x, y, a];
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = 'M' + pts[0][0].toFixed(1) + ' ' + (H - pad) + ' ' + line + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - pad) + ' Z';
    var dots = pts.map(function (p) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5" fill="' + (p[2].pct >= 60 ? '#15803d' : '#b42318') + '"><title>' + (p[2].pct || 0) + '% · ' + fmtWhen(p[2].at) + '</title></circle>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Динамика баллов по попыткам" style="width:100%;height:auto;max-height:240px">' +
      '<defs><linearGradient id="jgFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".25"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#cbd5e1" stroke-width="1"/>' +
      '<path d="' + area + '" fill="url(#jgFill)"/>' +
      '<path d="' + line + '" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      dots +
      '<text x="' + pad + '" y="' + (H - pad + 16) + '" font-size="11" fill="#64748b">1</text>' +
      '<text x="' + (W - pad - 30) + '" y="' + (H - pad + 16) + '" font-size="11" fill="#64748b">' + list.length + '</text>' +
      '<text x="' + pad + '" y="16" font-size="11" fill="#64748b">% верных баллов</text>' +
      '</svg>';
  }

  function partAccuracy(history) {
    // Точность по разделам: доля верных заданий в common/special по всем попыткам
    var acc = { common: { r: 0, n: 0 }, special: { r: 0, n: 0 } };
    history.forEach(function (a) {
      (a.details || []).forEach(function (d) {
        var t = findTask(d.id);
        var part = t && t.part === 'special' ? 'special' : 'common';
        if (acc[part] === undefined) acc[part] = { r: 0, n: 0 };
        acc[part].n++;
        if (d.ok) acc[part].r++;
      });
    });
    return acc;
  }

  /* ================ Модернизация 7: экспорт журнала в JSON/CSV и печать ================ */
  function downloadFile(name, content, type) {
    try {
      var blob = new Blob([content], { type: type || 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      return true;
    } catch (e) { toast('Скачивание недоступно в этом окне'); return false; }
  }
  function exportJournalJSON() {
    var payload = { exportedAt: new Date().toISOString(), attempts: trialHistory.slice(0, 200) };
    downloadFile('vsosh-trud-journal.json', JSON.stringify(payload, null, 2), 'application/json');
    toast('Журнал выгружен в JSON');
  }
  function exportJournalCSV() {
    var sep = ';';
    var head = ['дата', 'режим', 'вариант', 'баллы', 'максимум', 'процент', 'верно', 'заданий', 'время_с', 'авто'].join(sep);
    var rows = trialHistory.map(function (a) {
      return [fmtWhen(a.at), a.modeLabel, a.scopeLabel, String(a.got).replace('.', ','), String(a.total).replace('.', ','), a.pct, a.right, a.count, a.seconds, a.auto ? 'да' : 'нет'].join(sep);
    });
    downloadFile('vsosh-trud-journal.csv', '\uFEFF' + head + '\n' + rows.join('\n'), 'text/csv;charset=utf-8');
    toast('Журнал выгружен в CSV');
  }
  function printJournal() {
    try { window.print(); } catch (e) { toast('Печать недоступна в этом окне'); }
  }

  /* ================ Модернизация 5: случайный билет ================ */
  function viewTicket() {
    var html = '<div class="wrap">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Случайный билет</span></div>';
    html += '<header class="mod-head"><h1>Случайный билет</h1>' +
      '<p class="mod-sub">Тренировочный билет из случайных заданий всего банка: общая часть, ваш профиль и задания второго профиля. Удобно проверять общий уровень перед туром.</p>' +
      '<div class="chips"><span class="chip">10–30 заданий</span><span class="chip">все темы</span><span class="chip">оба профиля</span></div>' +
      '</header>';
    html += '<div id="trainerBox">' + trainerSetupTicket() + '</div>';
    html += '</div>';
    return html;
  }

  function trainerSetupTicket() {
    var stat = '<div class="panel"><div class="panel-head"><h2>Соберите случайный билет</h2>' +
      '<span class="chip">' + allBankCount() + ' заданий в банке</span></div>' +
      '<div class="panel-body">' +
      '<div class="setup-grid">' +
      '<div class="field"><label for="trModeTicket">Режим</label>' +
      '<select id="trModeTicket">' +
      '<option value="practice" selected>Тренировка — с проверкой сразу</option>' +
      '<option value="exam">Зачёт — с таймером 120 минут</option>' +
      '</select>' +
      '<div class="hint">В зачёте ответы проверяются в конце, как на олимпиаде.</div></div>' +
      '<div class="field"><label for="trNumTicket">Сколько заданий</label>' +
      '<select id="trNumTicket">' +
      '<option value="10">10</option>' +
      '<option value="15">15</option>' +
      '<option value="20" selected>20</option>' +
      '<option value="25">25</option>' +
      '<option value="30">30</option>' +
      '</select>' +
      '<div class="hint">Сколько заданий включить в билет (не больше размера банка).</div></div>' +
      '</div>' +
      '<div class="task-actions"><button type="button" class="btn btn-primary" id="startTicket">Собрать билет</button>' +
      '<span class="hint" id="poolInfo"></span></div>' +
      '</div></div>';
    return stat;
  }

  function allBankCount() {
    var n = 0;
    MODULES.forEach(function (m) { n += (m.tasks || []).filter(function (t) { return t && t.id; }).length; });
    return n;
  }

  function bindTicket() {
    var startBtn = $('#startTicket');
    if (startBtn) startBtn.addEventListener('click', startTicket);
  }

  function startTicket() {
    if (limitsGate(startTicket)) return;
    var mode = ($('#trModeTicket') || {}).value || 'practice';
    var num = parseInt(($('#trNumTicket') || {}).value, 10) || 20;
    var picked = ticketItems(num);
    if (!picked.length) { toast('Банк заданий пуст'); return; }
    var maxWeight = picked.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0);
    exam = {
      mode: mode,
      items: picked,
      answers: {},
      startedAt: Date.now(),
      limit: mode === 'exam' ? TRIAL_TIME : 0,
      maxWeight: maxWeight,
      scope: 'ticket'
    };
    renderExam();
  }

  /* ================ Модернизация 11: банк заданий — поиск, фильтры, избранное ================ */
  var bankFilter = { q: '', group: '', type: '', fav: false };
  var bankBodyCache = {};
  function bankAll() {
    var out = [];
    MODULES.forEach(function (m) {
      (m.tasks || []).forEach(function (t) {
        if (t && t.id) out.push({ t: t, m: m, body: bankBodyCache[t.id] !== undefined ? bankBodyCache[t.id] : (bankBodyCache[t.id] = stripTaskBody(t)) });
      });
    });
    return out;
  }
  function stripTaskBody(t) {
    var s = (t.q || '') + ' ' + (t.explain || '');
    if (t.options) s += ' ' + t.options.join(' ');
    if (t.left) s += ' ' + t.left.join(' ');
    if (t.right) s += ' ' + t.right.join(' ');
    if (t.statements) s += ' ' + t.statements.map(function (x) { return x.x; }).join(' ');
    if (t.items) s += ' ' + t.items.map(function (x) { return typeof x === 'string' ? x : (x.x || ''); }).join(' ');
    if (t.bins) s += ' ' + t.bins.join(' ');
    return norm(s);
  }
  function isFav(id) { return favoriteIds.indexOf(id) !== -1; }
  function toggleFav(id, cb) {
    var i = favoriteIds.indexOf(id);
    if (i === -1) favoriteIds.push(id); else favoriteIds.splice(i, 1);
    lsSetJson(FAVORITES_KEY, favoriteIds);
    mirrorData();
    if (cb) cb();
    toast(isFav(id) ? 'Добавлено в избранное ★' : 'Убрано из избранного');
  }
  function renderBankCard(item, idx) {
    var t = item.t, m = item.m;
    var fav = isFav(t.id);
    var typeLabel = TYPE_LABEL[t.type] || t.type;
    return '<div class="bank-tile" data-id="' + t.id + '">' +
      '<div class="bank-tile-top">' +
      '<div class="tags">' +
      '<span class="tag tag-group-' + m.group + '">' + GROUPS[m.group].short + '</span>' +
      '<span class="tag">' + esc(typeLabel) + '</span>' +
      '<span class="tag">' + esc(m.title) + '</span>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm fav-btn' + (fav ? ' fav-on' : '') + '" data-fav="' + t.id + '" aria-pressed="' + fav + '" title="В избранное">' + (fav ? '★' : '☆') + '</button>' +
      '</div>' +
      '<h4>' + t.q + '</h4>' +
      (t.table ? '<div class="trial-table-wrap" style="margin:8px 0">' + t.table + '</div>' : '') +
      '<div class="bank-body" hidden>' + taskBody(t) + '</div>' +
      '<div class="wrong-debrief" hidden>' + (t.explain ? '<b>Пояснение:</b> ' + t.explain : '<b>Пояснение:</b> ' + correctText(t)) + '</div>' +
      '<div class="task-actions" style="margin-top:10px">' +
      '<button type="button" class="btn btn-outline btn-sm" data-expand="' + t.id + '">Развернуть</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-solve="' + t.id + '">Решить</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-goto-mod="' + m.id + '">В тему</button>' +
      '</div>' +
      '</div>';
  }
  function bankMatches(item) {
    var f = bankFilter;
    if (f.fav && !isFav(item.t.id)) return false;
    if (f.group && item.m.group !== f.group) return false;
    if (f.type && item.t.type !== f.type) return false;
    if (f.q && item.body.indexOf(f.q) === -1) return false;
    return true;
  }
  function viewBank() {
    var list = bankAll();
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Банк заданий</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Поиск и повторение</div><h1>Банк заданий</h1>' +
      '<p class="mod-sub">Все задания тренажёра в одном месте: поиск по тексту, фильтры по части и типу, избранное для быстрого повторения.</p></div>' +
      '<span class="chip">' + list.length + ' заданий</span></header>';
    html += '<div class="panel"><div class="panel-body">' +
      '<div class="bank-filters">' +
      '<input type="search" id="bankQ" placeholder="Поиск по тексту задания…" value="' + esc(bankFilter.q) + '">' +
      '<select id="bankGroup" aria-label="Часть">' +
      '<option value="">Все части</option>' +
      '<option value="core"' + (bankFilter.group === 'core' ? ' selected' : '') + '>Общая часть</option>' +
      '<option value="tech"' + (bankFilter.group === 'tech' ? ' selected' : '') + '>ТТТТ</option>' +
      '<option value="home"' + (bankFilter.group === 'home' ? ' selected' : '') + '>КДДТ</option>' +
      '</select>' +
      '<select id="bankType" aria-label="Тип задания">' +
      '<option value="">Все типы</option>' +
      Object.keys(TYPE_LABEL).map(function (k) {
        return '<option value="' + k + '"' + (bankFilter.type === k ? ' selected' : '') + '>' + TYPE_LABEL[k] + '</option>';
      }).join('') +
      '</select>' +
      '<label class="fav-filter"><input type="checkbox" id="bankFav"' + (bankFilter.fav ? ' checked' : '') + '> Только избранное</label>' +
      '</div>' +
      '<div class="hint" id="bankCount"></div>' +
      '<div id="bankList"></div>' +
      '</div></div>';
    html += '</div>';
    return html;
  }
  function bankRenderList() {
    var box = $('#bankList');
    if (!box) return;
    var list = bankAll().filter(bankMatches);
    var cnt = $('#bankCount');
    if (cnt) cnt.textContent = 'Показано: ' + list.length + ' из ' + bankAll().length;
    box.innerHTML = list.length ? list.map(renderBankCard).join('') : '<div class="empty">Ничего не найдено. Попробуйте изменить фильтры.</div>';
    var ev = $$('.bank-tile .fav-btn', box);
    ev.forEach(function (b) {
      b.addEventListener('click', function () {
        toggleFav(b.getAttribute('data-fav'), function () {
          bankRenderList();
        });
      });
    });
    $$('[data-expand]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tile = b.closest('.bank-tile');
        if (!tile) return;
        var body = $('.bank-body', tile);
        var wr = $('.wrong-debrief', tile);
        var on = body && !body.hidden;
        if (body) body.hidden = !on;
        if (wr) wr.hidden = !on;
        b.textContent = on ? 'Развернуть' : 'Свернуть';
      });
    });
    $$('[data-solve]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var t = findTask(b.getAttribute('data-solve'));
        if (!t) return;
        exam = { mode: 'practice', items: [t], answers: {}, startedAt: Date.now(), limit: 0, maxWeight: t.weight !== undefined ? t.weight : 1, scope: 'one', mistakeMode: true };
        navigateTo('#/trainer');
        renderExam();
      });
    });
    $$('[data-goto-mod]', box).forEach(function (b) {
      b.addEventListener('click', function () { navigateTo('#/m/' + b.getAttribute('data-goto-mod')); });
    });
  }
  function bindBank() {
    var q = $('#bankQ');
    if (q) q.addEventListener('input', function () { bankFilter.q = norm(this.value); bankRenderList(); });
    var g = $('#bankGroup');
    if (g) g.addEventListener('change', function () { bankFilter.group = this.value; bankRenderList(); });
    var ty = $('#bankType');
    if (ty) ty.addEventListener('change', function () { bankFilter.type = this.value; bankRenderList(); });
    var f = $('#bankFav');
    if (f) f.addEventListener('change', function () { bankFilter.fav = this.checked; bankRenderList(); });
    bankRenderList();
  }

  /* ================ Модернизация 9: план подготовки ================ */
  function makePrepPlan() {
    var scoped = scopedModules();
    var order = [];
    var focusSet = {};
    if (prepPlan && prepPlan.focus) prepPlan.focus.forEach(function (id) { focusSet[id] = 1; });
    scoped.forEach(function (m) {
      var st = moduleStats(m);
      var wrong = 0;
      (m.tasks || []).forEach(function (t) {
        if (mistakeBank.some(function (x) { return x.id === t.id; })) wrong++;
      });
      order.push({ m: m, st: st, wrong: wrong, focus: !!focusSet[m.id] });
    });
    order.sort(function (a, b) {
      var pa = a.st.done / Math.max(1, a.st.total), pb = b.st.done / Math.max(1, b.st.total);
      if (a.focus !== b.focus) return a.focus ? -1 : 1;
      if (a.wrong !== b.wrong) return b.wrong - a.wrong;
      return pa - pb;
    });
    return order;
  }
  function planDaysLeft() {
    var p = prepPlan || {};
    if (!p.deadline) return null;
    var d = new Date(p.deadline);
    if (isNaN(d)) return null;
    return Math.ceil((d - new Date()) / 86400000);
  }
  function planSave() {
    lsSetJson(PLAN_KEY, prepPlan);
    mirrorData();
  }
  function viewPlan() {
    var order = makePrepPlan();
    var days = planDaysLeft();
    var focusIds = prepPlan && prepPlan.focus ? prepPlan.focus : [];
    var focusSet = {};
    focusIds.forEach(function (id) { focusSet[id] = 1; });
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>План подготовки</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">От слабого к сильному</div><h1>План подготовки</h1>' +
      '<p class="mod-sub">Темы расставлены по приоритету: сначала те, где больше ошибок и меньше прогресса, а также темы из твоего опроса. План пересчитывается автоматически.</p></div>' +
      '<span class="chip">' + (days === null ? 'срок не задан' : (days >= 0 ? 'до тура ' + days + ' ' + plural(days, ['день', 'дня', 'дней']) : 'тур прошёл')) + '</span></header>';
    if (surveyFilled()) {
      var chipHtml = '';
      if (focusIds.length) {
        chipHtml += '<div class="panel"><div class="panel-body"><div class="surv-summary-title">По твоему опросу — подтянуть эти темы</div><div class="chips">' + planFocusTags().join('') + '</div>' +
          '<p class="hint" style="margin-top:8px">Занятие по плану: ~' + ((prepPlan && prepPlan.sessionMins) || 50) + ' мин. <button type="button" class="link-btn" data-go="#/schedule" style="color:var(--blue)">Расписание и напоминания →</button></p></div></div>';
      } else {
        chipHtml += '<div class="panel"><div class="panel-body"><p class="hint">Сначала пройди <button type="button" class="link-btn" data-go="#/welcome" style="color:var(--blue)">начальный опрос</button> — план станет персональным, а в разделе «Расписание» можно задать удобные дни и часы.</p></div></div>';
      }
      html += chipHtml;
    }
    html += '<div class="panel"><div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<b>Дата тура (РЭ):</b>' +
      '<input type="date" id="planDeadline" value="' + ((prepPlan && prepPlan.deadline) || '') + '">' +
      '<button type="button" class="btn btn-primary btn-sm" id="planSet">Задать срок</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="planClear">Сбросить</button>' +
      '<span class="hint" style="align-self:center">Доступно: тема → задания → пробный тур.</span>' +
      '</div></div>';
    if (!order.length) {
      html += '<div class="panel"><div class="panel-body empty">Нет тем для плана.</div></div>';
    } else {
      html += '<div class="panel"><div class="plan-list">' + order.map(function (o, i) {
        var st = o.st;
        var pct = st.total ? Math.round(st.done / st.total * 100) : 0;
        var w = o.wrong;
        var inFocus = !!focusSet[o.m.id];
        var mark = (inFocus ? '<span class="tag tag-focus">по опросу</span>' : '') + (w ? '<span class="tag tag-warn">' + w + ' ош.</span>' : (pct === 100 ? '<span class="tag tag-ok">готово</span>' : ''));
        return '<div class="plan-row' + (inFocus ? ' is-focus' : '') + '">' +
          '<div class="plan-idx">' + (i + 1) + '</div>' +
          '<div class="plan-main">' +
          '<div class="plan-title">' + esc(o.m.title) + ' ' + mark + '</div>' +
          '<div class="plan-bar"><span style="width:' + pct + '%"></span></div>' +
          '<div class="plan-meta">' + st.done + ' из ' + st.total + ' заданий · ' + pct + '%</div>' +
          '</div>' +
          '<button type="button" class="btn btn-outline btn-sm" data-go="#/m/' + o.m.id + '">Открыть</button>' +
          '</div>';
      }).join('') + '</div></div>';
    }
    html += '<div class="footnote">Порядок тем: сначала темы из опроса и нерешённые, затем — с ошибками, потом пройденные. После каждого пробного тура план обновляется автоматически. Хотите заниматься по-другому — откройте любую тему из меню.</div>';
    html += '</div>';
    return html;
  }
  function bindPlan() {
    var set = $('#planSet');
    if (set) set.addEventListener('click', function () {
      var d = ($('#planDeadline') || {}).value;
      if (!d) { toast('Выберите дату тура'); return; }
      prepPlan = prepPlan || {};
      prepPlan.deadline = d;
      planSave();
      viewEl.innerHTML = viewPlan(); bindPlan();
      toast('Срок тура задан');
    });
    var cl = $('#planClear');
    if (cl) cl.addEventListener('click', function () {
      prepPlan = null;
      lsSetJson(PLAN_KEY, null);
      mirrorData();
      viewEl.innerHTML = viewPlan(); bindPlan();
      toast('Срок тура сброшен');
    });
    var dl = $('#planDeadline');
    if (dl && prepPlan && prepPlan.deadline) {
      dl.value = prepPlan.deadline;
    }
  }

  /* ================ Модернизация 13: начальный опрос обучающегося ================ */
  var SURVEY_QUESTIONS = [
    {
      id: 'goal', q: 'Какая цель у тебя сейчас главная?', type: 'single',
      options: [
        { v: 'pass', label: 'Уверенно пройти теоретический тур', hint: 'Нужны все разделы: от производства до расчётов' },
        { v: 'solid', label: 'Подтянуть слабые темы', hint: 'Сфокусируемся на темах, где чаще всего теряются баллы' },
        { v: 'discover', label: 'Понять, как устроен тур', hint: 'Сначала разберёмся с форматом и типичными заданиями' }
      ]
    },
    {
      id: 'level', q: 'Как ты оцениваешь свой уровень подготовки?', type: 'single',
      options: [
        { v: 'beginner', label: 'Начинаю с нуля', hint: 'План начнём с основ и простых заданий' },
        { v: 'middle', label: 'Что-то знаю, но не уверен', hint: 'План будет основным темам уделять больше внимания' },
        { v: 'strong', label: 'Готовлюсь уверенно', hint: 'Больше практики и разбора ошибок' }
      ]
    },
    {
      id: 'time', q: 'Сколько времени можешь уделять подготовке в неделю?', type: 'single',
      options: [
        { v: 'little', label: 'До 2 часов', hint: '~3 коротких занятия по 30–40 минут' },
        { v: 'medium', label: '2–4 часа', hint: '2–3 занятия по часу' },
        { v: 'much', label: 'Больше 4 часов', hint: 'Плотный график: 3–5 занятий' }
      ]
    },
    {
      id: 'pace', q: 'Как тебе удобнее заниматься?', type: 'single',
      options: [
        { v: 'short', label: 'Короткими сессиями', hint: 'По 20–30 минут, каждый день или почти каждый' },
        { v: 'long', label: 'Длинными сессиями', hint: '1–2 часа, но реже' },
        { v: 'exam', label: 'В формате тура', hint: 'Регулярные зачёты на время, как на олимпиаде' }
      ]
    },
    {
      id: 'focus', q: 'Что сейчас даётся тяжелее всего?', type: 'multi', max: 3,
      options: [
        { v: 'theory', label: 'Теория и термины', hint: 'Определения, классификации, стандарты (ЕСКД, ГОСТ)' },
        { v: 'calc', label: 'Расчёты и формулы', hint: 'Электричество, энергия, экономика, расход материала' },
        { v: 'cases', label: 'Кейсы и проекты', hint: 'Этапы проекта, технологические карты, ситуации из производства' },
        { v: 'format', label: 'Формат заданий', hint: 'Соответствия, порядок, классификация, «выберите все верные»' },
        { v: 'speed', label: 'Скорость и тайминг', hint: 'Не успеваю за время тура' },
        { v: 'memory', label: 'Запоминание материала', hint: 'Много информации, трудно удержать в голове' }
      ]
    },
    {
      id: 'goalpoint', q: 'К какому этапу готовишься (или хочешь попробовать)?', type: 'single',
      options: [
        { v: 'school', label: 'Школьный этап', hint: 'Базовый уровень, формат заданий такой же' },
        { v: 'municipal', label: 'Муниципальный этап', hint: 'Теоретический тур с профильными разделами' },
        { v: 'regional', label: 'Региональный этап', hint: 'Сложные задания, расчёты и кейсы на время' }
      ]
    }
  ];

  /* Черты обучающегося — к каким группам тем добавить приоритет */
  var SURVEY_FOCUS_RULES = {
    theory: ['production', 'safety', 'drawing', 'eskd-threads'],
    calc: ['economics', 'electricity', 'energy', 'metal-work'],
    cases: ['project', 'production', 'design'],
    format: ['project', 'machines', 'textile'],
    speed: ['machines', 'circuits', 'wood-work'],
    memory: ['production', 'economics', 'safety']
  };

  function surveyFilled() { return !!(survey && survey.done); }

  function surveyGoalSpeed() {
    /* Вернуть «темп занятий» из ответов: минуты на занятие */
    var mins = 50;
    var t = survey && survey.answers && survey.answers.time;
    if (t === 'little') mins = 40;
    else if (t === 'medium') mins = 60;
    else if (t === 'much') mins = 75;
    var p = survey && survey.answers && survey.answers.pace;
    if (p === 'short') mins = 30;
    else if (p === 'long') mins = 90;
    return mins;
  }

  function surveyFocusModules() {
    /* Темы, которые стоит подтянуть: по «тяжелее всего» + уровень + цель */
    var focus = survey && survey.answers && survey.answers.focus;
    if (!focus || !focus.length) return [];
    var ids = [];
    focus.forEach(function (f) {
      (SURVEY_FOCUS_RULES[f] || []).forEach(function (id) {
        if (ids.indexOf(id) === -1) ids.push(id);
      });
    });
    /* сложная тема = сначала */
    var lvl = survey.answers.level;
    if (lvl === 'beginner') ids = ids.slice(0, 2);
    return ids;
  }

  function viewWelcome() {
    if (surveyFilled()) {
      return welcomeDoneHtml();
    }
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Начальный опрос</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Давайте познакомимся</div><h1>Начальный опрос</h1>' +
      '<p class="mod-sub">4 вопроса за минуту — и сайт соберёт персональный план: подходящий темп, темы для разбора и расписание занятий. Ответы можно изменить в любой момент.</p></div>' +
      '<span class="chip">~1 минута</span></header>';
    html += '<form class="panel" id="surveyForm"><div class="panel-body" style="display:flex;flex-direction:column;gap:20px">';
    SURVEY_QUESTIONS.forEach(function (q, i) {
      html += '<fieldset class="surv-q" data-qid="' + q.id + '">' +
        '<legend class="surv-q-title">' + (i + 1) + '. ' + q.q + '</legend>';
      if (q.type === 'multi') html += '<p class="surv-hint">Можно выбрать до ' + q.max + ' вариантов</p>';
      q.options.forEach(function (o) {
        html += '<label class="surv-opt"><input type="' + (q.type === 'multi' ? 'checkbox' : 'radio') + '" name="' + q.id + '" value="' + o.v + '" data-id="' + q.id + '">' +
          '<span class="surv-opt-in"><b>' + esc(o.label) + '</b><small>' + esc(o.hint) + '</small></span></label>';
      });
      html += '</fieldset>';
    });
    html += '<div class="surv-actions">' +
      '<button type="button" class="btn btn-ghost" id="survReset">Заполнить заново</button>' +
      '<button type="submit" class="btn btn-primary" id="survSubmit">Собрать мой план →</button>' +
      '</div>';
    html += '</div></form>';
    html += '<div class="footnote">План подготовки появится в разделе «План подготовки», а расписание — в разделе «Расписание». Напоминания о занятиях включаются там же.</div>';
    html += '</div>';
    return html;
  }

  function welcomeDoneHtml() {
    var a = survey && survey.answers ? survey.answers : {};
    var labels = {};
    SURVEY_QUESTIONS.forEach(function (q) {
      q.options.forEach(function (o) { labels[o.v] = o.label; });
    });
    var chips = '';
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (!v) return;
      var vals = Array.isArray(v) ? v : [v];
      vals.forEach(function (x) {
        if (labels[x]) chips += '<span class="chip">' + esc(labels[x]) + '</span>';
      });
    });
    var planUrl = '#/plan';
    return '<div class="wrap-wide">' +
      '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Начальный опрос</span></div>' +
      '<header class="admin-hero"><div><div class="kicker">Всё готово</div><h1>Опрос пройден</h1>' +
      '<p class="mod-sub">На основе ответов собран персональный план подготовки. Следующий шаг — выбрать дни и время занятий, чтобы сайт напоминал о них.</p></div>' +
      '<span class="chip chip-ok">план собран</span></header>' +
      '<div class="panel"><div class="panel-body">' +
      '<div class="surv-summary-title">Твой профиль занятий</div>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="surv-actions" style="margin-top:18px">' +
      '<button type="button" class="btn btn-primary" data-go="#/schedule">Выбрать дни и время →</button>' +
      '<button type="button" class="btn btn-outline" data-go="' + planUrl + '">Открыть план подготовки</button>' +
      '<button type="button" class="btn btn-ghost" id="survRedo">Пройти заново</button>' +
      '</div></div></div>' +
      '<div class="footnote">Ответы сохраняются в твоём профиле. План пересчитывается автоматически при каждом ответе.</div>' +
      '</div>';
  }

  function bindWelcome() {
    var redo = $('#survRedo');
    if (redo) redo.addEventListener('click', function () {
      survey = null;
      lsSetJson(SURVEY_KEY, null);
      mirrorData();
      viewEl.innerHTML = viewWelcome(); bindWelcome();
      toast('Опрос можно пройти заново');
    });
    var form = $('#surveyForm');
    if (!form) return;
    var reset = $('#survReset');
    if (reset) reset.addEventListener('click', function () {
      $$('.surv-q input', form).forEach(function (i) { i.checked = false; });
    });
    $$('.surv-q input', form).forEach(function (i) {
      i.addEventListener('change', function () {
        var fs = this.closest('.surv-q');
        if (!fs) return;
        var qid = fs.getAttribute('data-qid');
        var q = SURVEY_QUESTIONS.filter(function (x) { return x.id === qid; })[0];
        if (!q || q.type !== 'multi') return;
        var checked = $$('input:checked', fs);
        if (checked.length > q.max) { this.checked = false; toast('Можно выбрать до ' + q.max + ' вариантов'); }
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var answers = {};
      var missing = [];
      SURVEY_QUESTIONS.forEach(function (q) {
        var sel = $$('input[name="' + q.id + '"]:checked', form);
        if (q.type === 'multi') {
          answers[q.id] = sel.map(function (i) { return i.value; });
        } else {
          answers[q.id] = sel.length ? sel[0].value : null;
        }
        if (!answers[q.id] || (Array.isArray(answers[q.id]) && !answers[q.id].length)) missing.push(q.id);
      });
      if (missing.length) { toast('Ответьте на все вопросы'); return; }
      survey = { done: true, answers: answers, at: new Date().toISOString() };
      lsSetJson(SURVEY_KEY, survey);
      applySurveyToPlan();
      mirrorData();
      viewEl.innerHTML = welcomeDoneHtml();
      bindWelcome();
      toast('План собран! Выберите расписание →');
    });
  }

  /* Применить опрос к плану подготовки */
  function applySurveyToPlan() {
    prepPlan = prepPlan || {};
    var focusIds = surveyFocusModules();
    prepPlan.focus = focusIds;
    prepPlan.since = new Date().toISOString();
    prepPlan.sessionMins = surveyGoalSpeed();
    prepPlan.surveyAt = survey && survey.at ? survey.at : new Date().toISOString();
    /* срок: если не задан и выбрана цель — подсказка, сам срок не выдумываем */
    if (!prepPlan.deadline) {
      var gl = survey && survey.answers && survey.answers.goalpoint;
      if (gl === 'regional') {
        var d = new Date(); d.setMonth(d.getMonth() + 3);
        prepPlan.suggestedDeadline = d.toISOString().slice(0, 10);
      } else {
        delete prepPlan.suggestedDeadline;
      }
    }
    lsSetJson(PLAN_KEY, prepPlan);
  }

  function planFocusTags() {
    var ids = prepPlan && prepPlan.focus ? prepPlan.focus : [];
    return ids.map(function (id) {
      var m = MODULES.filter(function (x) { return x.id === id; })[0];
      return m ? '<button type="button" class="link-btn" data-go="#/m/' + m.id + '">' + esc(m.title) + '</button>' : '';
    }).filter(Boolean);
  }

  /* ================ Модернизация 13b: расписание занятий и напоминания ================ */
  var DAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  var DAYS_FULL_RU = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

  function scheduleDefault() {
    return { slots: [], remind: 20, on: true };
  }
  function scheduleSave() {
    lsSetJson(SCHEDULE_KEY, schedule);
    mirrorData();
    scheduleTick();
  }
  function scheduleSlotKey(s) { return s.day + ':' + s.from; }
  function scheduleSorted() {
    var s = schedule && schedule.slots ? schedule.slots.slice() : [];
    s.sort(function (a, b) {
      if (a.day !== b.day) return a.day - b.day;
      return a.from - b.from;
    });
    return s;
  }
  function scheduleWeekLabel() {
    var s = schedule && schedule.slots ? schedule.slots : [];
    if (!s.length) return 'занятий не задано';
    return s.length + ' ' + plural(s.length, ['занятие', 'занятия', 'занятий']) + ' в неделю';
  }
  /* Следующее занятие (Date) или null */
  function scheduleNext() {
    if (!schedule || !schedule.on || !schedule.slots || !schedule.slots.length) return null;
    var now = new Date();
    for (var i = 0; i < 8; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      schedule.slots.forEach(function (s) {
        var cand = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(s.from / 60), s.from % 60, 0, 0);
        if (cand.getDay() === ((s.day + 1) % 7) && cand > now) {
          if (!scheduleNext._best || cand < scheduleNext._best) scheduleNext._best = cand;
        }
      });
    }
    if (!scheduleNext._best) return null;
    var b = scheduleNext._best;
    scheduleNext._best = null;
    return b;
  }

  /* Текстовое описание слота: день недели + часы */
  function scheduleSlotLabel(s) {
    var h = Math.floor(s.from / 60), m = s.from % 60;
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    return DAYS_FULL_RU[s.day] + ' в ' + pad(h) + ':' + pad(m);
  }
  function scheduleMinsLabel(mins) {
    var h = Math.floor(mins / 60), m = mins % 60;
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    return pad(h) + ':' + pad(m);
  }

  /* Когда напомнить о ближайшем занятии (Date) — за remind минут до начала */
  function scheduleRemindAt() {
    var n = scheduleNext();
    if (!n || !schedule || !schedule.remind) return null;
    return new Date(n.getTime() - schedule.remind * 60000);
  }

  var _schedTimer = null;
  function scheduleTick() {
    clearTimeout(_schedTimer);
    var s = scheduleRemindAt();
    if (!s) return;
    var diff = s - new Date();
    if (diff <= 0) {
      /* время напоминания наступило — проверим, не напоминали ли уже */
      if (scheduleShouldNotify(s)) {
        scheduleNotify();
        scheduleMarkNotified(s);
      }
      /* следующий тик — через минуту, чтобы не спамить */
      _schedTimer = setTimeout(scheduleTick, 60000);
      return;
    }
    if (diff > 2147483647) { setTimeout(scheduleTick, 86400000); return; }
    _schedTimer = setTimeout(scheduleTick, Math.min(diff, 60000));
  }

  function scheduleMarkNotified(remindAt) {
    var rec = lsGetJson(REMINDED_KEY, []);
    if (!Array.isArray(rec)) rec = [];
    rec.push(remindAt.toISOString());
    if (rec.length > 60) rec = rec.slice(-60);
    lsSetJson(REMINDED_KEY, rec);
  }
  function scheduleWasNotified(remindAt) {
    var rec = lsGetJson(REMINDED_KEY, []);
    return Array.isArray(rec) && rec.indexOf(remindAt.toISOString()) !== -1;
  }
  function scheduleShouldNotify(remindAt) {
    if (!schedule || !schedule.on) return false;
    if (scheduleWasNotified(remindAt)) return false;
    if (scheduleRemindAt() && Math.abs(scheduleRemindAt().getTime() - remindAt.getTime()) > 90000) return false;
    return true;
  }

  function scheduleNotify() {
    var n = scheduleNext();
    if (!n) return;
    var slot = null;
    if (schedule) {
      schedule.slots.some(function (s) {
        var cand = new Date();
        for (var i = 0; i < 8; i++) {
          var d = new Date(cand.getFullYear(), cand.getMonth(), cand.getDate() + i);
          if (d.getDay() === ((s.day + 1) % 7)) {
            var hh = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(s.from / 60), s.from % 60, 0, 0);
            if (Math.abs(hh.getTime() - n.getTime()) < 60000) { slot = s; break; }
          }
        }
        return !!slot;
      });
    }
    var label = slot ? scheduleSlotLabel(slot) : 'ближайшее занятие';
    var head = '⏰ Занятие через ' + (schedule ? schedule.remind : 20) + ' мин';
    var body = label + '. Пора открыть тренажёр! ';
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        var ntf = new Notification(head, { body: body, tag: 'vsosh-trud-remind', icon: 'icon-192.png' });
        if (ntf.onclick) ntf.onclick = function () { try { window.focus(); navigateTo('#/trainer'); } catch (e) { /* ignore */ } };
      }
    } catch (e) { /* ignore */ }
    toast(head + ' — ' + label);
    if (document.hidden) { /* если вкладка открыта, но неактивна — заголовок */
      try { document.title = head; setTimeout(function () { document.title = 'Труд (технология) — теория и тренажёр для ВсОШ'; }, 4000); } catch (e) { /* ignore */ };
    }
  }

  function viewSchedule() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Расписание занятий</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">План — это привычка</div><h1>Расписание занятий</h1>' +
      '<p class="mod-sub">Выбери удобные дни и время — сайт напомнит о занятии за 20–10 минут до начала. Напоминания работают, пока сайт открыт во вкладке.</p></div>' +
      '<span class="chip" id="schedWeekLabel">' + scheduleWeekLabel() + '</span></header>';
    html += '<div class="panel"><div class="panel-body">';
    html += '<div class="sched-grid" id="dayGrid">';
    for (var d = 0; d < 7; d++) {
      html += '<div class="sched-day" data-day="' + d + '">' +
        '<div class="sched-day-name">' + DAYS_RU[d] + '</div>' +
        '<div class="sched-slots" data-day="' + d + '"></div>' +
        '<button type="button" class="btn btn-outline btn-sm sched-add" data-day="' + d + '">+ Время</button>' +
        '</div>';
    }
    html += '</div></div></div>';
    html += '<div class="panel"><div class="panel-body">' +
      '<label class="sched-remind-row">Напоминать за ' +
      '<select id="schedRemind">' +
      [10, 15, 20, 30, 45, 60].map(function (m) {
        return '<option value="' + m + '"' + (schedule && schedule.remind === m ? ' selected' : '') + '>' + m + ' мин</option>';
      }).join('') +
      '</select> до занятия</label>' +
      '<label class="sched-on-row"><input type="checkbox" id="schedOn"' + ((!schedule || schedule.on) ? ' checked' : '') + '> Включить напоминания</label>' +
      '<div class="surv-actions" style="margin-top:16px">' +
      '<button type="button" class="btn btn-primary" id="schedSave">Сохранить расписание</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:12px" id="schedNextHint"></p>' +
      '</div></div>';
    html += '<div class="footnote">Напоминания: системное уведомление (если разрешено в браузере) + сообщение на сайте. Чтобы уведомления работали, разреши их для этого сайта — кнопка ниже. Не пропускай занятия — каждый день приближает к туру.</div>';
    html += '<button type="button" class="btn btn-outline" id="schedPerm">Разрешить уведомления</button>';
    html += '</div>';
    return html;
  }

  function scheduleSlotsHtml(day) {
    var slots = schedule && schedule.slots ? schedule.slots.filter(function (s) { return s.day === day; }) : [];
    slots.sort(function (a, b) { return a.from - b.from; });
    var box = $('#dayGrid [data-day="' + day + '"] .sched-slots');
    if (!box) return;
    box.innerHTML = slots.map(function (s) {
      return '<div class="sched-slot" data-slot="' + scheduleSlotKey(s) + '">' +
        '<span class="sched-slot-time">' + scheduleMinsLabel(s.from) + '</span>' +
        '<button type="button" class="btn btn-ghost btn-sm sched-del" data-slot="' + scheduleSlotKey(s) + '" aria-label="Убрать">×</button>' +
        '</div>';
    }).join('') || '<span class="sched-empty">нет времени</span>';
  }

  function bindSchedule() {
    var remindSel = $('#schedRemind');
    if (remindSel) remindSel.value = (schedule && schedule.remind) || 20;
    /* добавить слот */
    $$('.sched-add').forEach(function (b) {
      b.addEventListener('click', function () {
        var day = Number(this.getAttribute('data-day'));
        var def = 16 * 60 + 0;
        /* предложим следующий свободный час после 16:00 */
        var used = {};
        (schedule && schedule.slots || []).forEach(function (s) { if (s.day === day) used[s.from] = 1; });
        var time = null;
        for (var h = 16; h < 22; h++) { if (!used[h * 60]) { time = h * 60; break; } }
        if (time === null) for (var hh = 8; hh < 16; hh++) { if (!used[hh * 60]) { time = hh * 60; break; } }
        if (time === null) time = def;
        schedule = schedule || scheduleDefault();
        schedule.slots = schedule.slots || [];
        schedule.slots.push({ day: day, from: time });
        scheduleSave();
        renderSchedulePage();
      });
    });
    /* удалить слот (делегирование на секцию) */
    var grid = $('#dayGrid');
    if (grid) grid.addEventListener('click', function (e) {
      var del = e.target.closest('.sched-del');
      if (!del) return;
      var key = del.getAttribute('data-slot');
      var parts = key.split(':');
      var day = Number(parts[0]), from = Number(parts[1]);
      if (!schedule || !schedule.slots) return;
      var idx = -1;
      schedule.slots.forEach(function (s, i) { if (s.day === day && s.from === from) idx = i; });
      if (idx === -1) return;
      schedule.slots.splice(idx, 1);
      scheduleSave();
      renderSchedulePage();
    });
    var perm = $('#schedPerm');
    if (perm) perm.addEventListener('click', function () {
      if (!('Notification' in window)) { toast('Этот браузер не поддерживает уведомления'); return; }
      if (Notification.permission === 'granted') { toast('Уведомления уже разрешены'); return; }
      Notification.requestPermission().then(function (p) {
        toast(p === 'granted' ? 'Уведомления включены: будем напоминать о занятиях' : 'Уведомления не включены — напомним сообщением на сайте');
      });
    });
    var onChk = $('#schedOn');
    if (onChk) onChk.checked = !schedule || schedule.on !== false;
    var save = $('#schedSave');
    if (save) save.addEventListener('click', function () {
      schedule = schedule || scheduleDefault();
      schedule.slots = schedule.slots || [];
      var r = ($('#schedRemind') || {}).value;
      schedule.remind = r ? Number(r) : 20;
      schedule.on = !!($('#schedOn') || {}).checked;
      scheduleSave();
      renderSchedulePage();
      toast('Расписание сохранено');
    });
    renderScheduleSlots();
  }

  function renderSchedulePage() {
    viewEl.innerHTML = viewSchedule();
    bindSchedule();
    scheduleTick();
  }
  function renderScheduleSlots() {
    for (var d = 0; d < 7; d++) scheduleSlotsHtml(d);
    var lab = $('#schedWeekLabel');
    if (lab) lab.textContent = scheduleWeekLabel();
    var hint = $('#schedNextHint');
    if (hint) {
      var n = scheduleNext();
      hint.textContent = n ? 'Ближайшее занятие: ' + scheduleSlotLabelPref(n) + ' · напомним за ' + ((schedule && schedule.remind) || 20) + ' мин' : (schedule && schedule.slots && schedule.slots.length ? 'Напоминания выключены' : 'Выберите день и время — здесь появится ближайшее занятие');
    }
  }
  /* Префикс дня для ближайшего занятия: «сегодня» / «завтра» / дата */
  function scheduleSlotLabelPref(d) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var diff = Math.round((day - today) / 86400000);
    var prefix = diff === 0 ? 'сегодня' : diff === 1 ? 'завтра' : DAYS_FULL_RU[d.getDay()];
    return prefix + ', ' + scheduleMinsLabel(d.getHours() * 60 + d.getMinutes());
  }

  /* Часы-индикатор ближайшего занятия в шапке */
  function scheduleHeaderTick() {
    var n = scheduleNext();
    var el = $('#schedHeader');
    if (!el) return;
    if (!n) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = '⏱ ' + scheduleSlotLabelPref(n);
  }

  /* ================ Модернизация 8: рейтинг ================ */
  function viewRating() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Рейтинг</span></div>';
    var mine = ratingSinceDate();
    html += '<header class="admin-hero"><div><div class="kicker">Соревнуйтесь с собой</div><h1>Рейтинг</h1>' +
      '<p class="mod-sub">Личный рейтинг: лучшая попытка за последние 30 дней и динамика. Соревнуйтесь с собой — так надёжнее, чем с другими.</p></div>' +
      '<span class="chip">за 30 дней: ' + mine.length + ' ' + plural(mine.length, ['попытка', 'попытки', 'попыток']) + '</span></header>';
    if (!trialHistory.length && !mistakeBank.length) {
      html += '<div class="panel"><div class="panel-body empty">Пока нет данных для рейтинга. Пройдите пробный тур — рейтинг появится здесь.' +
        '<button type="button" class="btn btn-primary" data-go="#/trainer" style="margin-left:10px">Пройти тур</button></div></div>';
    } else {
      var best = mine.reduce(function (a, b) { return (b.pct || 0) > (a.pct || 0) ? b : a; }, mine[0] || {});
      var streak = ratingStreak();
      html += '<div class="stats-grid">' +
        '<div class="stat-card"><b>' + (best.pct !== undefined ? best.pct + '%' : '—') + '</b><span>лучший за 30 дней</span></div>' +
        '<div class="stat-card"><b>' + (streak.days > 0 ? streak.days : '—') + '</b><span>дней подряд с практикой</span></div>' +
        '<div class="stat-card"><b>' + (mine.length ? Math.round(mine.reduce(function (s, a) { return s + (a.pct || 0); }, 0) / mine.length) + '%' : '—') + '</b><span>среднее за 30 дней</span></div>' +
        '<div class="stat-card"><b>' + mistakeBank.length + '</b><span>ошибок в банке</span></div>' +
        '</div>';
      html += '<div class="panel"><div class="panel-body"><div class="exam-fig" style="margin:6px 0 4px">' + journalChart(mine) + '</div>' +
        '<p class="hint" style="margin-top:6px">Точность по разделам за 30 дней: общие вопросы — ' + pct1(partAccuracy(mine).common) + ', специальные — ' + pct1(partAccuracy(mine).special) + '</p></div></div>';
    }
    html += '<div class="footnote">Рейтинг считается по вашим личным попыткам пробного тура. Топ-список участников не публикуется — здесь соревнование с самим собой, без стресса.</div>';
    html += '</div>';
    return html;
  }
  function ratingSinceDate() {
    var d = new Date();
    d.setDate(d.getDate() - 30);
    return trialHistory.filter(function (a) {
      try { return new Date(a.at) >= d; } catch (e) { return true; }
    });
  }
  function ratingStreak() {
    var days = {};
    trialHistory.forEach(function (a) {
      try {
        var dd = new Date(a.at);
        days[dd.getFullYear() + '-' + dd.getMonth() + '-' + dd.getDate()] = 1;
      } catch (e) { /* ignore */ }
    });
    var keys = Object.keys(days);
    if (!keys.length) return { days: 0 };
    var cur = new Date();
    var streak = 0;
    for (var i = 0; i < 400; i++) {
      var k = cur.getFullYear() + '-' + cur.getMonth() + '-' + cur.getDate();
      if (days[k]) { streak++; cur.setDate(cur.getDate() - 1); }
      else break;
    }
    return { days: streak };
  }
  function bindRating() {
    /* статичная страница — кнопки навигации уже привязаны через bindNav */
  }

  /* ================ Модернизация 10: реальные варианты регионального этапа ================ */
  /* Прямые ссылки на официальные материалы РЭ 2022–2026 (портал reg.olympmo.ru / Яндекс.Облако). */
  var RE_YEARS = [
    {
      year: '2025–2026',
      note: 'Официальные материалы регионального этапа 2025/26 — «Труд (технология)», профили «Технологии труда и технологии творчества» (ТТТТ) и «Культура дома, дизайн и технологии» (КДДТ).',
      src: 'https://reg.olympmo.ru/olymp-stage/tasks-vos-reg-2025#tabs-650',
      items: [
        { t: 'КДДТ — задания, 9 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4692_1770979320.pdf' },
        { t: 'КДДТ — задания, 10 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4693_1770979344.pdf' },
        { t: 'КДДТ — задания, 11 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4694_1770979374.pdf' },
        { t: 'ТТТТ — задания, 9 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4695_1770979411.pdf' },
        { t: 'ТТТТ — задания, 10 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4696_1770979429.pdf' },
        { t: 'ТТТТ — задания, 11 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4697_1770979453.pdf' },
        { t: 'КДДТ и ТТТТ — практический тур', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4699_1770991447.zip' },
        { t: 'ТТТТ — ответы, 9 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4686_1770978973.pdf' },
        { t: 'ТТТТ — ответы, 10 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4687_1770979024.pdf' },
        { t: 'ТТТТ — ответы, 11 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4688_1770979043.pdf' },
        { t: 'КДДТ — ответы, 9 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4689_1770979079.pdf' },
        { t: 'КДДТ — ответы, 10 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4690_1770979097.pdf' },
        { t: 'КДДТ — ответы, 11 класс', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/answer_4691_1770979121.pdf' },
        { t: 'КДДТ — критерии практического тура', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/criteria_4700_1770991498.zip' },
        { t: 'КДДТ — видеоразбор', u: 'https://my.mts-link.ru/j/81206491/13073733930/record-new/12318914493' }
      ]
    },
    {
      year: '2024–2025',
      note: 'Региональный этап 2024/25 — «Технология». Задания и ключи по направлениям: информационная безопасность, культура дома, робототехника, технологии.',
      src: 'https://reg.olympmo.ru/olymp-stage/tasks-vos-reg-2024#tabs-292',
      items: [
        { t: 'Задания — информационная безопасность (ИБ)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_292_1740839270.zip' },
        { t: 'Задания — культура дома (КД)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_292_1740839295.zip' },
        { t: 'Задания — робототехника (РТ)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_292_1740839315.zip' },
        { t: 'Задания — технологии (ТТТ)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_292_1740839366.zip' },
        { t: 'Ключи (все направления, zip)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/ans_292_1740834350.zip' }
      ]
    },
    {
      year: '2023–2024',
      note: 'Региональный этап 2023/24 — «Технология». Задания, критерии и видеоразбор КДДТ.',
      src: 'https://reg.olympmo.ru/olymp-stage/tasks-vos-reg-2023#tabs-206',
      items: [
        { t: 'Задания', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_206_1708523243.zip' },
        { t: 'Критерии', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/criteria_206_1708523271.zip' },
        { t: 'Видеоразбор (КДДТ)', u: 'https://olympmo.ru/razbor-reg-tech-kd.html' }
      ]
    },
    {
      year: '2022–2023',
      note: 'Региональный этап 2022/23 — «Технология» (в то время предмет назывался так). Материалы в архивах .rar по направлениям.',
      src: 'https://reg.olympmo.ru/olymp-stage/tasks-vos-reg-2022#tabs-99',
      items: [
        { t: 'Задания — информационная безопасность (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_99_1677594808.rar' },
        { t: 'Задания — КДДТ (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_99_1677594888.rar' },
        { t: 'Задания — робототехника (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_99_1677594913.rar' },
        { t: 'Задания — ТТТТ (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_99_1677594928.rar' },
        { t: 'Ответы — информационная безопасность (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/ans_99_1677595003.rar' },
        { t: 'Ответы — КДДТ (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/ans_99_1677595016.rar' },
        { t: 'Ответы — робототехника (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/ans_99_1677595032.rar' },
        { t: 'Ответы — ТТТТ (.rar)', u: 'https://reg.storage.yandexcloud.net/public/olymp_tasks/ans_99_1677595067.rar' }
      ]
    }
  ];

  function reYearBlock(y) {
    var files = y.items.map(function (it) {
      return '<div class="re2-file">' +
        '<a class="re2-link" href="' + it.u + '" target="_blank" rel="noopener">' +
        '<span class="re2-link-ic" aria-hidden="true">⬇</span>' +
        '<span class="re2-link-t">' + esc(it.t) + '</span>' +
        '</a></div>';
    }).join('');
    return '<div class="panel re-year">' +
      '<div class="panel-head re2-head"><div><h2>' + y.year + '</h2>' +
      '<p class="hint">' + esc(y.note) + '</p></div>' +
      '<a class="btn btn-outline btn-sm" href="' + y.src + '" target="_blank" rel="noopener">Страница этапа</a>' +
      '</div>' +
      '<div class="panel-body"><div class="re2-files">' + files + '</div></div>' +
      '</div>';
  }

  function viewRe() {
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Реальные варианты РЭ</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Официальные материалы</div><h1>Реальные варианты регионального этапа</h1>' +
      '<p class="mod-sub">Задания и ответы прошлых лет с портала организаторов. Теория и практика по профилям ТТТТ и КДДТ — то, что реально давали на региональном этапе.</p></div>' +
      '<span class="chip">' + RE_YEARS.length + ' сезона</span></header>';
    html += '<div class="re2-note panel"><div class="panel-body">' +
      '<b>Как заниматься.</b> Сначала теория и задания тренажёра, затем — реальный бланк прошлого года на время как пробный тур; проверьте себя по ответам. ' +
      'Ссылки ведут на официальные файлы (PDF/ZIP/RAR), скачивание начнётся при открытии.' +
      '</div></div>';
    /* B2: генератор вариантов РЭ — составной билет из выбранных тем */
    html += '<div class="panel"><div class="panel-head"><h2>Собрать тренировочный вариант</h2>' +
      '<span class="chip">' + allBankCount() + ' заданий в банке</span></div>' +
      '<div class="panel-body">' +
      '<div class="setup-grid">' +
      '<div class="field"><label for="reMode">Режим</label>' +
      '<select id="reMode"><option value="practice" selected>Тренировка — с проверкой сразу</option>' +
      '<option value="exam">Зачёт — с таймером 120 минут</option></select>' +
      '<div class="hint">В зачёте ответы проверяются в конце, как на олимпиаде.</div></div>' +
      '<div class="field"><label for="reCount">Сколько заданий</label>' +
      '<select id="reCount"><option value="10">10</option><option value="20" selected>20</option>' +
      '<option value="30">30</option><option value="40">40</option></select>' +
      '<div class="hint">Случайная выборка из отмеченных тем.</div></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Темы для варианта</label>' +
      '<div class="re-topic-grid">' + RE_TOPIC_OPTIONS() + '</div>' +
      '<div class="hint">Отметьте темы — займёт из каждой равномерно, остаток добирается случайно.</div></div>' +
      '</div>' +
      '<div class="task-actions"><button type="button" class="btn btn-primary" id="makeRe">Собрать вариант</button>' +
      '<span class="hint" id="rePoolInfo"></span></div>' +
      '</div></div>';
    html += RE_YEARS.map(reYearBlock).join('');
    html += '<div class="footnote">Материалы публикуются организаторами олимпиады на портале регионального этапа; ссылки на официальные файлы приведены без изменений.</div>';
    html += '</div>';
    return html;
  }

  /* B2: список тем-чекбоксов для генератора варианта */
  function RE_TOPIC_OPTIONS() {
    var tech = MODULES.filter(function (m) { return m.group !== 'home'; }).map(function (m) {
      return { id: m.id, label: moduleNumber(m) + ' ' + m.title };
    });
    return tech.map(function (m) {
      return '<label class="chkline"><input type="checkbox" value="' + m.id + '" checked>' +
        '<span>' + esc(m.label) + '</span></label>';
    }).join('');
  }

  function bindRe() {
    var make = $('#makeRe');
    if (!make) return;
    make.addEventListener('click', function () {
      make.disabled = true;
      setTimeout(function () { make.disabled = false; }, 800);
      startReVariant();
    });
  }

  function startReVariant() {
    if (limitsGate(startReVariant)) return;
    var mode = ($('#reMode') || {}).value || 'practice';
    var count = parseInt(($('#reCount') || {}).value, 10) || 20;
    var selected = $$('#reTopicGrid input:checked, .re-topic-grid input:checked').map(function (i) { return i.value; });
    if (!selected.length) { toast('Выберите хотя бы одну тему'); return; }
    var chosen = selTopicsToTasks(selected, count);
    if (!chosen.length) { toast('В выбранных темах нет заданий'); return; }
    var maxWeight = chosen.reduce(function (s, t) { return s + (t.weight !== undefined ? t.weight : 1); }, 0);
    navigateTo('#/trainer');
    exam = {
      mode: mode,
      items: chosen,
      answers: {},
      startedAt: Date.now(),
      limit: mode === 'exam' ? TRIAL_TIME : 0,
      maxWeight: maxWeight,
      scope: 're'
    };
    renderExam();
  }

  /* Равномерно распределить выборку по выбранным темам */
  function selTopicsToTasks(ids, n) {
    var perTopic = {};
    var all = [];
    ids.forEach(function (id) {
      var m = MODULES.filter(function (x) { return x.id === id; })[0];
      if (!m) return;
      var tasks = (m.tasks || []).filter(function (t) { return t && t.id && (t.options || t.ans !== undefined || t.type); });
      perTopic[id] = tasks;
      all = all.concat(tasks);
    });
    if (!all.length) return [];
    var perCap = Math.max(1, Math.floor(n / ids.length));
    var picked = [];
    ids.forEach(function (id) {
      picked = picked.concat(shuffle(perTopic[id]).slice(0, perCap));
    });
    // добираем случайно, пока не наберём n
    var rest = shuffle(all.filter(function (t) { return picked.indexOf(t) === -1; }));
    var i = 0;
    while (picked.length < n && i < rest.length) { picked.push(rest[i]); i++; }
    return shuffle(picked.slice(0, Math.min(n, all.length)));
  }

  /* ---------------- admin ---------------- */
  /* C1: дашборд активности — решённые задания по дням (последние 14 дней) */
  function activityChart(activity) {
    var out = [];
    for (var i = 13; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var key = actDayKey(d);
      var a = activity[key] || { right: 0, wrong: 0 };
      var total = a.right + a.wrong;
      out.push({ key: key, right: a.right || 0, wrong: a.wrong || 0, total: total, label: (d.getDate() < 10 ? '0' : '') + d.getDate() + '.' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1) });
    }
    var max = Math.max(1, out.reduce(function (s, o) { return Math.max(s, o.total); }, 0));
    return out.map(function (o) {
      var h = Math.round(o.total / max * 100);
      return '<div class="act-bar" title="' + o.label + ' · ' + o.total + ' ' + plural(o.total, ['задание', 'задания', 'заданий']) + '">' +
        '<div class="act-col">' +
        '<div class="act-right" style="height:' + Math.round(o.right / max * 100) + '%"></div>' +
        '<div class="act-wrong" style="height:' + Math.round(o.wrong / max * 100) + '%"></div>' +
        '</div><span class="act-label">' + o.label + '</span></div>';
    }).join('');
  }
  function activitySummary() {
    var days = Object.keys(activity).length;
    var right = 0, wrong = 0;
    Object.keys(activity).forEach(function (k) { right += activity[k].right || 0; wrong += activity[k].wrong || 0; });
    return { days: days, right: right, wrong: wrong, total: right + wrong };
  }
  function activityBlock() {
    var sum = activitySummary();
    return '<div class="admin-kpis">' +
      adminKpi(sum.total, 'заданий решено') +
      adminKpi(sum.right, 'из них верно') +
      adminKpi(sum.wrong, 'с ошибкой') +
      adminKpi(sum.days, 'дней с практикой') +
      '</div>' +
      '<div class="panel"><div class="panel-body">' +
      '<div class="sec-head"><div><div class="kicker">Активность</div><h2>Заданий решено за 14 дней</h2></div>' +
      '<p>Зелёные — верно, красные — с ошибкой</p></div>' +
      '<div class="act-chart">' + activityChart(activity) + '</div>' +
      '</div></div>';
  }

  function adminDate(ts) {
    try { return new Date(ts).toLocaleDateString('ru-RU'); }
    catch (e) { return ''; }
  }

  function adminKpi(value, label) {
    return '<div class="admin-kpi"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function adminGate() {
    if (!siteEnabled()) {
      /* старая локальная страница: свободный переключатель ролей доступен */
      return '<div class="wrap">' +
        '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Панель настройки</span></div>' +
        '<div class="panel admin-gate"><div class="panel-body">' +
        '<div class="kicker">Служебный раздел</div>' +
        '<h1>Панель настройки</h1>' +
        '<p>Сейчас включён режим ученика. Статистика, настройки функций, выгрузка и загрузка прогресса доступны в режиме администратора.</p>' +
        '<p class="hint">Это локальный переключатель, а не защита: файл сайта и данные лежат у пользователя в браузере.</p>' +
        '<div class="task-actions" style="margin-top:18px"><button type="button" class="btn btn-primary" data-role="admin">Включить режим администратора</button></div>' +
        '</div></div></div>';
    }
    /* сайт-режим: вход через сервер */
    return '<div class="wrap">' +
      '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Моя панель</span></div>' +
      '<div class="panel admin-gate"><div class="panel-body">' +
      '<div class="kicker">Служебный раздел</div>' +
      '<h1>Моя панель</h1>' +
      '<p>Войдите, чтобы открыть панель: обучающиеся получают свои настройки, администратор — косметические правки, владелец — всё.</p>' +
      '<div class="task-actions" style="margin-top:18px"><button type="button" class="btn btn-primary" id="openAuthBtn">Войти / зарегистрироваться</button></div>' +
      '</div></div></div>';
  }

  function settingsBlock() {
    var rows = [
      { key: 'achievements', title: 'Достижения', desc: 'Блок наград на главной и уведомления о новых достижениях' },
      { key: 'zones', title: 'Зоны Sonic', desc: 'Выбор тем по зонам Sonic 1, 2, 3 & Knuckles, CD и Mania' },
      { key: 'seasons', title: 'Сезонные темы', desc: 'Блок сезона и эксклюзивная тема текущего времени года' },
      { key: 'holidays', title: 'Праздничное оформление', desc: 'Баннер и акценты к крупным праздникам России по календарю' },
      { key: 'snow', title: 'Снегопад', desc: 'Снежный слой поверх любой темы; включается кнопкой в меню' },
      { key: 'ringSound', title: 'Звук кольца', desc: 'Короткий «звон» кольца Соника при верном ответе' }
    ];
    return '<div class="sec-head"><div><div class="kicker">Функции</div><h2>Что показывать на сайте</h2></div>' +
      '<p>Отключённые функции скрываются у ученика</p></div>' +
      '<div class="panel"><div class="panel-body settings-list">' +
      rows.map(function (r) {
        return '<label class="setting">' +
          '<input type="checkbox" data-setting="' + r.key + '"' + (settings[r.key] ? ' checked' : '') + '>' +
          '<span class="setting-ui" aria-hidden="true"><span class="setting-knob"></span></span>' +
          '<span class="setting-text"><b>' + r.title + '</b><span>' + r.desc + '</span></span>' +
          '</label>';
      }).join('') +
      '</div></div>' + limitsBlockSettings();
  }

  /* C3: настройки лимитов занятий */
  function limitsBlockSettings() {
    return '<div class="sec-head" style="margin-top:24px"><div><div class="kicker">Самоконтроль</div><h2>Лимит занятий</h2></div>' +
      '<p>Дневной лимит времени и напоминание о перерыве</p></div>' +
      '<div class="panel"><div class="panel-body">' +
      '<label class="setting">' +
      '<input type="checkbox" id="limitOn"' + (limits.on ? ' checked' : '') + '>' +
      '<span class="setting-ui" aria-hidden="true"><span class="setting-knob"></span></span>' +
      '<span class="setting-text"><b>Включить лимит</b><span>После исчерпания лимита тренажёр приостановится</span></span>' +
      '</label>' +
      '<label class="settings-select"><span>Дневной лимит</span>' +
      '<select id="limitDaily" class="zone-select">' +
      [30, 45, 60, 90, 120].map(function (m) {
        return '<option value="' + m + '"' + (limits.dailyMin === m ? ' selected' : '') + '>' + m + ' минут</option>';
      }).join('') +
      '</select></label>' +
      '<label class="settings-select"><span>Перерыв каждые</span>' +
      '<select id="limitEvery" class="zone-select">' +
      [30, 45, 60, 90].map(function (m) {
        return '<option value="' + m + '"' + (limits.breakEveryMin === m ? ' selected' : '') + '>' + m + ' минут</option>';
      }).join('') +
      '</select></label>' +
      '<label class="settings-select"><span>Длина перерыва</span>' +
      '<select id="limitBreak" class="zone-select">' +
      [5, 10, 15, 20].map(function (m) {
        return '<option value="' + m + '"' + (limits.breakMin === m ? ' selected' : '') + '>' + m + ' минут</option>';
      }).join('') +
      '</select></label>' +
      '<p class="hint admin-hint">Лимит считается по времени текущей сессии с прошлого перерыва. При исчерпании дневного лимита тренажёр попросит вернуться завтра; по таймеру перерыва — сделать паузу.</p>' +
      '</div></div>';
  }
  function bindLimitsPanel() {
    var on = $('#limitOn');
    if (on) on.addEventListener('change', function () {
      limits.on = on.checked;
      saveLimits();
      if (limits.on) limitsStartSession();
      toast(limits.on ? 'Лимит занятий включён' : 'Лимит занятий выключен');
    });
    var daily = $('#limitDaily');
    if (daily) daily.addEventListener('change', function () { limits.dailyMin = Number(daily.value) || 60; saveLimits(); });
    var every = $('#limitEvery');
    if (every) every.addEventListener('change', function () { limits.breakEveryMin = Number(every.value) || 45; saveLimits(); });
    var brk = $('#limitBreak');
    if (brk) brk.addEventListener('change', function () { limits.breakMin = Number(brk.value) || 10; saveLimits(); });
  }

  function holidayBlock() {
    if (!settings.holidays) return '';
    return '<div class="sec-head"><div><div class="kicker">Праздники</div><h2>Праздничное оформление</h2></div>' +
      '<p>По календарю или вручную для просмотра</p></div>' +
      '<div class="panel"><div class="panel-body">' +
      '<label class="settings-select"><span>Режим</span>' +
      '<select id="holidayMode" class="zone-select">' +
      '<option value="auto"' + (holidayMode === 'auto' ? ' selected' : '') + '>По календарю</option>' +
      HOLIDAYS.map(function (h) {
        return '<option value="' + h.id + '"' + (holidayMode === h.id ? ' selected' : '') + '>' + h.title + '</option>';
      }).join('') +
      '</select></label>' +
      '<label class="settings-select"><span>Тема праздника</span>' +
      '<select id="holidayTheme" class="zone-select">' +
      '<option value="auto"' + (holidayThemeMode === 'auto' ? ' selected' : '') + '>Автоматически по празднику</option>' +
      '<option value="off"' + (holidayThemeMode === 'off' ? ' selected' : '') + '>Не менять тему</option>' +
      HOLIDAYS.map(function (h) {
        return '<option value="' + h.id + '"' + (holidayThemeMode === h.id ? ' selected' : '') + '>' + h.title + '</option>';
      }).join('') +
      '</select></label>' +
      '<p class="hint admin-hint">По календарю оформление появляется за 10–14 дней до праздника и держится до его конца. ' +
      'Выбор праздника включает оформление сразу — удобно проверить, как он выглядит. ' +
      '«Тема праздника» меняет оформление сайта на тематическую тему (например, Неон к Новому году).</p>' +
      '</div></div>';
  }

  function viewAdmin() {
    if (!siteEnabled() && role !== 'admin') return adminGate();
    var scoped = scopedModules();
    var s = globalStats();
    var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    var wrong = 0;
    scoped.forEach(function (m) { wrong += moduleResult(m).wrong; });
    var got = ACHIEVEMENTS.filter(function (a) { return !!achievements[a.id]; }).length;
    var isTech = profile === 'tech';
    var profileName = isTech ? 'ТТТТ' : 'КДДТ';
    var roleChip = siteEnabled()
      ? (SESSION ? roleLabel(SESSION.role) : 'гость')
      : 'режим администратора';

    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Моя панель</span></div>';
    html += '<header class="admin-hero"><div>' +
      '<div class="kicker">Настройки</div>' +
      '<h1>Моя панель</h1>' +
      '<p class="mod-sub">Профиль ' + profileName + ' · ' + scoped.length + ' ' +
      plural(scoped.length, ['тема', 'темы', 'тем']) + ' · ' + s.total + ' ' +
      plural(s.total, ['задание', 'задания', 'заданий']) + ' · пройдено ' + pct + '%</p>' +
      '</div><span class="chip chip-ok">' + roleChip + '</span></header>';

    html += settingsBlock();
    html += holidayBlock();

    html += '<div class="admin-kpis">' +
      adminKpi(s.total, 'заданий в профиле') +
      adminKpi(s.done, 'верно решено') +
      adminKpi(wrong, 'с ошибками') +
      adminKpi(settings.achievements ? got + ' / ' + ACHIEVEMENTS.length : '—', 'достижений') +
      '</div>';

    /* C1: дашборд активности по дням */
    html += activityBlock();

    html += '<div class="sec-head"><div><div class="kicker">Срез</div><h2>Прогресс по темам</h2></div>' +
      '<p>Общая часть и профиль ' + profileName + '</p></div>';
    html += '<div class="panel"><div class="panel-body admin-rows">';
    scoped.forEach(function (m) {
      var r = moduleResult(m);
      var p = r.total ? Math.round(r.right / r.total * 100) : 0;
      html += '<div class="arow">' +
        '<button type="button" class="arow-name" data-go="#/m/' + m.id + '">' + moduleNumber(m) + ' · ' + m.title + '</button>' +
        '<span class="arow-bar"><span style="width:' + p + '%"></span></span>' +
        '<span class="arow-num">' + r.right + ' / ' + r.total + '</span>' +
        '<span class="arow-err">' + (r.wrong ? 'ошибок: ' + r.wrong : '') + '</span>' +
        '</div>';
    });
    html += '</div></div>';

    if (settings.achievements) {
      html += '<div class="sec-head"><div><div class="kicker">Награды</div><h2>Достижения</h2></div>' +
        '<p>Получено ' + got + ' из ' + ACHIEVEMENTS.length + '</p></div>';
      html += '<div class="panel"><div class="panel-body admin-rows">';
      ACHIEVEMENTS.forEach(function (a) {
        var on = !!achievements[a.id];
        var when = on ? adminDate(achievements[a.id]) : '';
        html += '<div class="arow arow-ach' + (on ? ' is-on' : '') + '">' +
          '<span class="ach-mini" aria-hidden="true">' + a.mark + '</span>' +
          '<span class="arow-name" style="cursor:default">' + a.title + '</span>' +
          '<span class="arow-num">' + (on ? 'получено' + (when ? ' · ' + when : '') : 'не получено') + '</span>' +
          '</div>';
      });
      html += '</div></div>';
    }

    html += '<div class="sec-head"><div><div class="kicker">Данные</div><h2>Прогресс и перенос</h2></div><p>JSON, только этот браузер</p></div>';
    html += '<div class="panel"><div class="panel-body">' +
      '<div class="admin-actions">' +
      '<button type="button" class="btn btn-primary" id="adminExport">Скачать прогресс</button>' +
      '<button type="button" class="btn btn-outline" id="adminReport">Отчёт для родителя</button>' +
      '<button type="button" class="btn btn-outline" id="adminImportBtn">Загрузить из файла</button>' +
      '<input type="file" id="adminImport" accept=".json,application/json" hidden>' +
      (localBackupAvailable()
        ? '<button type="button" class="btn btn-outline" id="adminBackupRestore">Восстановить из копии</button>'
        : '') +
      '<button type="button" class="btn btn-danger" id="adminReset">Сбросить всё</button>' +
      '</div>' +
      '<p class="hint admin-hint">Выгрузка содержит отметки по заданиям, достижения и выбранный профиль. ' +
      'Копия в браузере создаётся автоматически раз в сутки и восстанавливается, если прогресс пропал. ' +
      'При загрузке принимаются только известные сайту задания, а достижения пересчитываются, если их нет в файле.</p>' +
      '</div></div>';

    html += '<div class="footnote">' + (siteEnabled()
      ? 'Панель личная: прогресс, настройки и достижения сохраняются на сервере под вашей учётной записью и видны владельцу сайта.'
      : 'Панель настройки локальная: она не защищает данные паролем и не синхронизирует их между устройствами.') + '</div>';
    html += '</div>';
    return html;
  }

  function exportProgress() {
    var d = new Date();
    var name = 'vsosh-trud-progress-' + d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json';
    var payload = {
      app: 'vsosh-trud',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: profile,
      progress: store.data,
      achievements: achievements,
      settings: settings,
      holidayMode: holidayMode,
      holidayThemeMode: holidayThemeMode
    };
    try {
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Файл с прогрессом сохранён');
    } catch (e) {
      toast('Не удалось сохранить файл');
    }
  }

  /* C2: отчёт для родителя/педагога — читаемый HTML с темами, точностью и ошибками, на печать/PDF */
  function reportHtml() {
    var scoped = scopedModules();
    var s = globalStats();
    var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    var sum = activitySummary();
    var now = new Date().toLocaleString('ru-RU');
    var profileName = profile === 'tech' ? 'ТТТТ' : 'КДДТ';
    var rows = scoped.map(function (m) {
      var r = moduleResult(m);
      var p = r.total ? Math.round(r.right / r.total * 100) : 0;
      return '<tr><td>' + esc(m.title) + '</td><td>' + r.right + ' / ' + r.total + '</td>' +
        '<td>' + p + '%</td><td>' + (r.wrong ? r.wrong : 0) + '</td></tr>';
    }).join('');
    var mistakes = mistakeBank.slice(0, 20).map(function (m) {
      var t = findTask(m.id);
      return '<li>' + (t ? esc(t.q.replace(/<[^>]+>/g, ' ')) : esc(m.id)) + '</li>';
    }).join('');
    var attempts = trialHistory.slice(0, 10).map(function (a) {
      return '<li>' + fmtWhen(a.at) + ' — ' + fmtScore(a.got) + ' из ' + fmtScore(a.total) + ' баллов (' + (a.pct || 0) + '%) · ' + esc(a.scopeLabel || '') + '</li>';
    }).join('');
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Отчёт о подготовке</title>' +
      '<style>body{font-family:Segoe UI,Arial,sans-serif;color:#111;margin:28px;line-height:1.5} ' +
      'h1{font-size:22px;margin:0 0 4px} h2{font-size:17px;margin:20px 0 8px;border-bottom:2px solid #2563eb;padding-bottom:4px} ' +
      'table{border-collapse:collapse;width:100%;font-size:13px} th,td{border:1px solid #d1d5db;padding:6px 9px;text-align:left} ' +
      'th{background:#f1f5f9} .kpis{display:flex;gap:18px;flex-wrap:wrap;margin:14px 0} .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 14px} ' +
      '.kpi b{font-size:20px;display:block} ul{margin:4px 0;padding-left:20px} @media print{body{margin:16px}} </style></head><body>' +
      '<h1>Отчёт о подготовке к ВсОШ по труду (технологии)</h1>' +
      '<div style="color:#475569;font-size:13px">Профиль: ' + profileName + ' · Сформирован: ' + now + '</div>' +
      '<div class="kpis"><div class="kpi"><b>' + pct + '%</b>решено профиля</div>' +
      '<div class="kpi"><b>' + s.done + '/' + s.total + '</b>верно из</div>' +
      '<div class="kpi"><b>' + sum.total + '</b>заданий за всё время</div>' +
      '<div class="kpi"><b>' + sum.days + '</b>дней с практикой</div>' +
      '<div class="kpi"><b>' + mistakeBank.length + '</b>ошибок в банке</div></div>' +
      '<h2>Прогресс по темам</h2>' +
      '<table><thead><tr><th>Тема</th><th>Верно / Всего</th><th>Точность</th><th>Ошибок</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (attempts ? '<h2>Последние попытки пробного тура</h2><ul>' + attempts + '</ul>' : '') +
      (mistakes ? '<h2>Недавние ошибки (до 20)</h2><ul>' + mistakes + '</ul>' : '') +
      '<p style="color:#64748b;font-size:11px;margin-top:24px">Отчёт сформирован тренажёром MultiTool «Труд (технология)» на основе локального прогресса.</p>' +
      '</body></html>';
  }
  function exportReport() {
    var name = 'vsosh-trud-report-' + new Date().getFullYear() + '-' +
      String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(new Date().getDate()).padStart(2, '0') + '.html';
    try {
      var blob = new Blob([reportHtml()], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Отчёт для родителя сохранён (HTML)');
    } catch (e) { toast('Не удалось сохранить отчёт'); }
  }

  function importProgress(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('Файл слишком большой'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result || '')); }
      catch (e) { toast('Это не JSON-файл с прогрессом'); return; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { toast('В файле нет прогресса'); return; }
      var data = (parsed.progress && typeof parsed.progress === 'object' && !Array.isArray(parsed.progress))
        ? parsed.progress : parsed;
      var ids = {};
      MODULES.forEach(function (m) { (m.tasks || []).forEach(function (t) { ids[t.id] = 1; }); });
      var clean = {}, n = 0;
      Object.keys(data).forEach(function (k) {
        if (!ids[k]) return;
        if (data[k] !== 'right' && data[k] !== 'wrong') return;
        clean[k] = data[k];
        n++;
      });
      if (!n) { toast('В файле нет подходящих отметок'); return; }

      store.data = clean;
      store.save();

      achievements = {};
      var src = (parsed.achievements && typeof parsed.achievements === 'object') ? parsed.achievements : null;
      if (src) {
        ACHIEVEMENTS.forEach(function (a) {
          if (src[a.id]) achievements[a.id] = Number(src[a.id]) || Date.now();
        });
      }
      checkAchievements(true);
      saveAchievements();

        if (parsed.profile === 'tech' || parsed.profile === 'home') {
          profile = parsed.profile;
          saveProfile();
        }

        var srcSettings = parsed.settings;
        if (srcSettings && typeof srcSettings === 'object') {
          Object.keys(SETTING_DEFAULTS).forEach(function (k) {
            if (typeof srcSettings[k] === 'boolean') settings[k] = srcSettings[k];
          });
          saveSettings();
          normalizeThemeBySettings();
          applyTheme();
        }

        if (parsed.holidayMode === 'auto' || holidayById(parsed.holidayMode)) {
          holidayMode = parsed.holidayMode;
          saveHolidayMode();
        }
        if (parsed.holidayThemeMode === 'off' || holidayById(parsed.holidayThemeMode)) {
          holidayThemeMode = parsed.holidayThemeMode;
          saveHolidayMode();
        }
        paintHoliday();
        paintSnow();
        renderSidebar();
      paintProgress();
      render();
      var got = ACHIEVEMENTS.filter(function (a) { return !!achievements[a.id]; }).length;
      toast('Импортировано: ' + n + ' ' + plural(n, ['отметка', 'отметки', 'отметок']) +
        (got ? ', наград: ' + got : ''));
    };
    reader.onerror = function () { toast('Не удалось прочитать файл'); };
    reader.readAsText(file);
  }

  function bindAdmin() {
    var exp = $('#adminExport');
    if (exp) exp.addEventListener('click', exportProgress);
    var rep = $('#adminReport');
    if (rep) rep.addEventListener('click', exportReport);
    bindLimitsPanel();
    var impBtn = $('#adminImportBtn'), imp = $('#adminImport');
    if (impBtn && imp) impBtn.addEventListener('click', function () { imp.click(); });
    if (imp) imp.addEventListener('change', function () {
      importProgress(imp.files && imp.files[0]);
      imp.value = '';
    });
    var rest = $('#adminBackupRestore');
    if (rest) rest.addEventListener('click', function () {
      if (restoreLocalBackup()) { location.reload(); }
    });
    var reset = $('#adminReset');
    if (reset) {
      var armed = false, armTimer = null;
      var disarm = function () {
        armed = false;
        reset.textContent = 'Сбросить всё';
        reset.classList.remove('btn-danger');
      };
      reset.addEventListener('click', function () {
        if (!armed) {
          armed = true;
          reset.textContent = 'Точно сбросить?';
          reset.classList.add('btn-danger');
          armTimer = setTimeout(disarm, 4000);
          return;
        }
        clearTimeout(armTimer);
        store.reset();
        resetAchievements();
        paintProgress();
        renderSidebar();
        render();
        toast('Прогресс и достижения сброшены');
      });
    }
  }

  /* ---------------- routing ---------------- */
  var viewEl, routeState = { type: 'home' };

  function currentRoute() { return routeState; }

  function parseHash(raw) {
    var src = raw === undefined ? (location.hash || '#/') : raw;
    var h = String(src).replace(/^#/, '');
    if (h === '/' || h === '') return { type: 'home' };
    if (h.indexOf('/m/') === 0) return { type: 'module', id: h.slice(3) };
    if (h === '/trainer') return { type: 'trainer' };
    if (h === '/cheatsheet') return { type: 'cheatsheet' };
    if (h === '/admin') return { type: 'admin' };
    if (h === '/panel') return { type: 'panel' };
    if (h === '/owner') return { type: 'owner' };
    if (h === '/mod') return { type: 'mod' };
    if (h === '/journal') return { type: 'journal' };
    if (h === '/mistakes') return { type: 'mistakes' };
    if (h === '/ticket') return { type: 'ticket' };
    if (h === '/plan') return { type: 'plan' };
    if (h === '/welcome') return { type: 'welcome' };
    if (h === '/schedule') return { type: 'schedule' };
    if (h === '/bank') return { type: 'bank' };
    if (h === '/rating') return { type: 'rating' };
    if (h === '/re') return { type: 're' };
    return { type: 'home' };
  }

  function navigateTo(target) {
    var proto = '';
    try { proto = location.protocol; } catch (e) { proto = ''; }
    if (proto === 'http:' || proto === 'https:' || proto === 'file:') {
      try {
        if (location.hash !== target) history.pushState(null, '', target);
      } catch (err) {
        try { location.hash = target; } catch (e2) { /* sandboxed preview */ }
      }
    }
    closeMenu();
    renderRoute(parseHash(target));
  }

  function render() {
    renderRoute(parseHash());
  }

  function renderRoute(r) {
    routeState = r;
    clearInterval(timerId);
    exam = null;
    if (r.type === 'home') viewEl.innerHTML = viewHome();
    else if (r.type === 'module') viewEl.innerHTML = viewModule(r.id);
    else if (r.type === 'trainer') viewEl.innerHTML = viewTrainer();
    else if (r.type === 'cheatsheet') viewEl.innerHTML = viewCheatsheet();
    else if (r.type === 'admin') viewEl.innerHTML = viewAdmin();
    else if (r.type === 'panel') viewEl.innerHTML = viewPanel();
    else if (r.type === 'owner') viewEl.innerHTML = viewOwnerPanel();
    else if (r.type === 'mod') viewEl.innerHTML = viewMod();
    else if (r.type === 'journal') viewEl.innerHTML = viewJournal();
    else if (r.type === 'mistakes') viewEl.innerHTML = viewMistakes();
    else if (r.type === 'ticket') viewEl.innerHTML = viewTicket();
    else if (r.type === 'plan') viewEl.innerHTML = viewPlan();
    else if (r.type === 'welcome') viewEl.innerHTML = viewWelcome();
    else if (r.type === 'schedule') viewEl.innerHTML = viewSchedule();
    else if (r.type === 'bank') viewEl.innerHTML = viewBank();
    else if (r.type === 'rating') viewEl.innerHTML = viewRating();
    else if (r.type === 're') { viewEl.innerHTML = viewRe(); bindRe(); }

    bindNav(viewEl);
    setupCheckpointReveal();
    markSidebar(r);
    closeMenu();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }

    if (r.type === 'trainer') {
      var startBtn = $('#startTrainer');
      if (startBtn) startBtn.addEventListener('click', startTrainer);
      /* Модернизация 5: показать/скрыть выбор числа заданий при переключении варианта */
      var scopeSel = $('#trScope');
      if (scopeSel) {
        var syncTicketField = function () {
          var f = $('#ticketNumField');
          if (f) f.hidden = scopeSel.value !== 'ticket';
        };
        syncTicketField();
        scopeSel.addEventListener('change', syncTicketField);
        var modeSel = $('#trMode');
        if (modeSel) {
          var syncTicketMode = function () {
            if (scopeSel.value === 'ticket' && modeSel.value === 'exam') modeSel.value = 'practice';
          };
          syncTicketMode();
          modeSel.addEventListener('change', syncTicketMode);
        }
      }
    }
    if (r.type === 'admin') bindAdmin();
    if (r.type === 'panel') bindPanel();
    if (r.type === 'owner') bindOwnerPanel();
    if (r.type === 'mod') bindMod();
    if (r.type === 'mistakes') bindMistakes();
    if (r.type === 'journal') bindJournal();
    if (r.type === 'ticket') bindTicket();
    if (r.type === 'rating') bindRating();
    if (r.type === 'bank') bindBank();
    if (r.type === 'plan') bindPlan();
    if (r.type === 'welcome') bindWelcome();
    if (r.type === 'schedule') bindSchedule();
    if (r.type === 'cheatsheet') {
      var p = $('#printBtn');
      if (p) p.addEventListener('click', function () {
        try { window.print(); } catch (e) { toast('Печать недоступна в этом окне'); }
      });
      var rp = $('#resetProgress');
      if (rp) {
        var armed = false, armTimer = null;
        var disarm = function () {
          armed = false;
          rp.textContent = 'Сбросить прогресс';
          rp.classList.remove('btn-danger');
        };
        rp.addEventListener('click', function () {
          if (!armed) {
            armed = true;
            rp.textContent = 'Точно сбросить?';
            rp.classList.add('btn-danger');
            armTimer = setTimeout(disarm, 4000);
            return;
          }
          clearTimeout(armTimer);
          store.reset();
          resetAchievements();
          paintProgress();
          renderSidebar();
          markSidebar(currentRoute());
          toast('Прогресс сброшен');
          disarm();
        });
      }
    }
  }

  /* ---------------- global events ---------------- */
  function closeMenu() {
    var sb = $('#sidebar'), sc = $('#scrim'), btn = $('#menuBtn');
    if (sb) sb.classList.remove('open');
    if (sc) sc.hidden = true;
    if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Открыть меню тем'); }
    document.body.classList.remove('menu-open');
  }

  function bindEvents() {
    viewEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (btn) {
        var act = btn.getAttribute('data-act');
        if (act === 'go-next' || act === 'go-first' || act === 'go-wrong' || act === 'go-task') {
          handleCheckpointAction(btn, act);
          return;
        }
        var card = btn.closest('.task');
        // творческое задание (в пробном туре) — самооценка по чек-боксам
        var crd = btn.closest('.exam-creative');
        if (!card && crd && act === 'check') { checkCreativeSelf(crd); return; }
        if (!card && crd && act === 'reset') { resetCreativeSelf(crd); return; }
        if (!card) return;
        var task = findTask(card.dataset.task);
        if (!task) return;
        if (act === 'check') evaluate(task, card);
        if (act === 'reset') resetTask(task, card);
        return;
      }

      var chip = e.target.closest('.pchip');
      if (chip) {
        var holder = chip.closest('[data-order], [data-classify]');
        if (holder) { handleChip(chip, holder); return; }
      }

      var oi = e.target.closest('.order-item');
      if (oi) {
        var ord = oi.closest('[data-order]');
        var ordCard = ord ? ord.closest('.task') : null;
        if (ordCard && ordCard.classList.contains('locked')) return;
        if (ord && ord.__seq) {
          var pos = Number(oi.dataset.pos);
          ord.__seq.splice(pos, 1);
          var t = findTask(ord.dataset.order);
          if (t) paintOrder(t, ord);
        }
        return;
      }

      if (e.target.closest('#finishExam') || e.target.closest('#finishExam2')) { finishExam(false); return; }
      if (e.target.closest('#againTrainer')) {
        $('#trainerBox').innerHTML = trainerSetup();
        bindNav($('#trainerBox'));
        $('#startTrainer').addEventListener('click', startTrainer);
        return;
      }
    });

    viewEl.addEventListener('change', function (e) {
      if (e.target.matches('select') && !e.target.closest('.task.locked')) {
        // no-op: значение читается при проверке
      }
    });

    document.addEventListener('change', function (e) {
      var inp = e.target.closest ? e.target.closest('[data-setting]') : null;
      if (!inp) return;
      var key = inp.getAttribute('data-setting');
      if (!Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, key)) return;
      settings[key] = !!inp.checked;
      saveSettings();
      normalizeThemeBySettings();
      applyTheme();
      if (settings.achievements) checkAchievements(true);
      renderSidebar();
      paintHoliday();
      paintSnow();
      render();
      toast(settings[key] ? 'Функция включена' : 'Функция отключена');
    });

    document.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('#holidayMode') : null;
      if (!sel) return;
      var v = sel.value;
      if (v !== 'auto' && !holidayById(v)) return;
      holidayMode = v;
      saveHolidayMode();
      paintHoliday();
      toast(v === 'auto' ? 'Праздничное оформление: по календарю' : 'Праздничное оформление: ' + holidayById(v).title);
    });

    document.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('#zoneTheme') : null;
      if (!sel) return;
      var id = sel.value;
      if (!id || !themeExists(id) || id === theme) return;
      theme = id;
      saveTheme();
      applyTheme();
      renderSidebar();
      toast('Тема: ' + themeLabel());
    });

    document.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('#extraTheme') : null;
      if (!sel) return;
      var id = sel.value;
      if (!id || !themeExists(id) || id === theme) return;
      theme = id;
      saveTheme();
      applyTheme();
      renderSidebar();
      toast('Тема: ' + themeLabel());
    });

    document.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('#holidayTheme') : null;
      if (!sel) return;
      var v = sel.value;
      if (v !== 'auto' && v !== 'off' && !holidayById(v)) return;
      holidayThemeMode = v;
      saveHolidayMode();
      paintHoliday();
      toast(holidayThemeMode === 'auto'
        ? 'Тема праздника: автоматически по календарю'
        : (holidayThemeMode === 'off'
          ? 'Тема праздника отключена'
          : 'Тема праздника: ' + holidayById(holidayThemeMode).title));
    });

    viewEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.matches('.num-row input')) {
        var card = e.target.closest('.task');
        if (card) {
          var t = findTask(card.dataset.task);
          if (t && !card.classList.contains('locked')) evaluate(t, card);
        }
      }
    });

    document.addEventListener('click', function (e) {
      var go = e.target.closest('[data-go]');
      if (go) {
        e.preventDefault();
        navigateTo(go.getAttribute('data-go'));
        return;
      }
      var navLink = e.target.closest('a[href^="#/"]');
      if (navLink && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === undefined || e.button === 0)) {
        e.preventDefault();
        navigateTo(navLink.getAttribute('href'));
        return;
      }
      if (e.target.closest('#holidayClose')) {
        var activeH = activeHoliday(new Date());
        if (activeH && holidayMode === 'auto') {
          dismissHoliday(activeH, new Date());
          paintHoliday();
          toast('Праздничное оформление скрыто');
        }
        return;
      }
      var snowBtn = e.target.closest('[data-snow-toggle]');
      if (snowBtn) {
        if (!settings.snow) return;
        snowOn = !snowOn;
        saveSnow();
        paintSnow();
        snowBtn.classList.toggle('is-on', snowOn);
        snowBtn.setAttribute('aria-pressed', String(snowOn));
        var snowState = snowBtn.querySelector('.snow-state');
        if (snowState) snowState.textContent = snowOn ? 'вкл' : 'выкл';
        toast(snowOn ? 'Снегопад включён' : 'Снегопад выключен');
        return;
      }
      var timeBtn = e.target.closest('[data-cd-time-choice]');
      if (timeBtn) {
        var period = timeBtn.getAttribute('data-cd-time-choice');
        if (!themeIsCd() || !CD_TIME_LABEL[period] || period === cdTime) return;
        cdTime = period;
        saveCdTime();
        applyTheme();
        renderSidebar();
        toast('Sonic CD · ' + CD_TIME_LABEL[period]);
        return;
      }
      var seasonBtn = e.target.closest('[data-season-choice]');
      if (seasonBtn) {
        if (seasonBtn.disabled) return;
        var sid = seasonBtn.getAttribute('data-season-choice');
        var st = THEMES.filter(function (x) { return x.id === sid; })[0];
        if (st && st.season === currentSeason() && sid !== theme) {
          theme = sid;
          saveTheme();
          applyTheme();
          renderSidebar();
          toast('Тема: ' + themeLabel());
        }
        return;
      }
      var tb = e.target.closest('[data-theme-choice]');
      if (tb) {
        var tid = tb.getAttribute('data-theme-choice');
        if (themeExists(tid) && tid !== theme) {
          theme = tid;
          saveTheme();
          applyTheme();
          renderSidebar();
          toast('Тема: ' + themeLabel());
        }
        return;
      }
      var rb = e.target.closest('[data-role="user"],[data-role="admin"]');
      if (rb) {
        if (siteEnabled()) { toast('Роль задаётся при входе на сайт'); return; }
        var want = rb.getAttribute('data-role');
        if ((want === 'admin' || want === 'user') && want !== role) {
          role = want;
          saveRole();
          renderSidebar();
          if (role === 'user' && currentRoute().type === 'admin') navigateTo('#/');
          else if (currentRoute().type === 'admin') render();
          else markSidebar(currentRoute());
          toast(role === 'admin' ? 'Режим администратора включён' : 'Режим ученика включён');
        }
        return;
      }
      var pb = e.target.closest('[data-profile]');
      if (pb) {
        var p = pb.getAttribute('data-profile');
        if ((p === 'tech' || p === 'home') && p !== profile) {
          profile = p;
          saveProfile();
          checkAchievements(true);
          var r = currentRoute();
          if (r.type === 'module') {
            var cur = MODULES.filter(function (x) { return x.id === r.id; })[0];
            if (cur && cur.group !== 'core' && cur.group !== profile) location.hash = '#/';
          }
          renderSidebar();
          paintProgress();
          render();
        }
        return;
      }
      if (e.target.closest('#menuBtn')) {
        var sb = $('#sidebar'), sc = $('#scrim'), btn = $('#menuBtn');
        var open = !sb.classList.contains('open');
        sb.classList.toggle('open', open);
        sc.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        btn.setAttribute('aria-label', open ? 'Закрыть меню тем' : 'Открыть меню тем');
        document.body.classList.toggle('menu-open', open);
      }
      if (e.target.id === 'scrim') closeMenu();
      var link = e.target.closest('a[href^="#/"]');
      if (link) closeMenu();
    });

    window.addEventListener('hashchange', render);
    window.addEventListener('popstate', render);
  }

  function handleChip(chip, holder) {
    var card = holder.closest('.task');
    if (card && card.classList.contains('locked')) return;
    if (holder.hasAttribute('data-order')) {
      var t = findTask(holder.dataset.order);
      if (!t) return;
      holder.__seq = holder.__seq || [];
      holder.__seq.push(Number(chip.dataset.i));
      paintOrder(t, holder);
      return;
    }
    if (holder.hasAttribute('data-classify')) {
      if (chip.closest('.bin-items')) {
        var bin = chip.closest('.bin');
        var idx = Number(bin.dataset.bin);
        holder.__assign = holder.__assign || {};
        Object.keys(holder.__assign).forEach(function (k) {
          if (holder.__assign[k] === idx && chip.dataset.i === k) delete holder.__assign[k];
        });
        holder.__picked = null;
        $$('.pchip.picked', holder).forEach(function (c) { c.classList.remove('picked'); });
        var tt = findTask(holder.dataset.classify);
        if (tt) paintClassify(tt, holder);
        return;
      }
      if (chip.classList.contains('picked')) {
        chip.classList.remove('picked');
        holder.__picked = null;
        return;
      }
      $$('.pchip.picked', holder).forEach(function (c) { c.classList.remove('picked'); });
      chip.classList.add('picked');
      holder.__picked = Number(chip.dataset.i);
      return;
    }
  }

  // делегирование клика по корзине
  document.addEventListener('click', function (e) {
    var bin = e.target.closest('.bin');
    if (!bin) return;
    var holder = bin.closest('[data-classify]');
    if (!holder) return;
    var card = holder.closest('.task');
    if (card && card.classList.contains('locked')) return;
    if (holder.__picked === null || holder.__picked === undefined) return;
    holder.__assign = holder.__assign || {};
    holder.__assign[holder.__picked] = Number(bin.dataset.bin);
    holder.__picked = null;
    var t = findTask(holder.dataset.classify);
    if (t) paintClassify(t, holder);
  });

  function findTask(id) {
    for (var i = 0; i < MODULES.length; i++) {
      var list = MODULES[i].tasks || [];
      for (var j = 0; j < list.length; j++) if (list[j].id === id) return list[j];
    }
    if (typeof TRIAL_POOL !== 'undefined') {
      for (var k = 0; k < TRIAL_POOL.length; k++) if (TRIAL_POOL[k].id === id) return TRIAL_POOL[k];
    }
    return null;
  }

  /* ---------------- site session: auth modal, panel, owner panel ---------------- */

  function initSiteSession() {
    if (!siteEnabled()) return;
    loadMine();
    api('GET', '/session', null, function (err, status, data) {
      if (!err && status === 200 && data && data.user) {
        writeSession({ id: data.user.id, name: data.user.name, role: data.user.role, token: SESSION ? SESSION.token : null });
        renderSidebar();
        markSidebar(currentRoute());
        toast('Вы вошли как ' + data.user.name);
        fetchMine();
      } else {
        writeSession(null);
        renderSidebar();
        showAuthModal();
      }
    });
  }

  function setPwdField(visible) {
    var f = $('#authPasswordField');
    if (f) f.hidden = !visible;
    var pwd = $('#authPassword');
    if (pwd) pwd.hidden = !visible;
  }

  function showAuthModal() {
    var m = $('#authModal');
    if (!m) return;
    m.hidden = false;
    var name = $('#authName'), pwd = $('#authPassword'), hint = $('#authPwdHint'), err = $('#authError');
    if (name) name.focus();
    setPwdField(false);
    if (hint) hint.hidden = true;
    if (err) err.hidden = true;
    var ownerBtn = $('#authOwnerRole');
    if (ownerBtn) {
      if (!OWNER_DEVICE) {
        ownerBtn.classList.add('is-off');
        ownerBtn.setAttribute('aria-pressed', 'false');
        ownerBtn.querySelector('span').textContent = 'доступно только с устройства владельца';
      }
    }
  }

  function closeAuthModal() {
    var m = $('#authModal');
    if (m) m.hidden = true;
  }

  function authEnter() {
    var name = ($('#authName') || {}).value || '';
    name = name.trim();
    if (!name) { authError('Введите имя'); return; }
    var roleBtn = $('.auth-role.is-on');
    var want = roleBtn ? roleBtn.getAttribute('data-auth-role') : 'student';
    var pwd = ($('#authPassword') || {}).value || '';
    if (want === 'owner' && !OWNER_DEVICE) { authError('Вход владельца возможен только с устройства владельца'); return; }
    if (want === 'admin' && !pwd) { authError('Администратор входит по паролю'); return; }
    var body = { name: name, role: want };
    if (want === 'admin' || want === 'owner') body.password = pwd;
    var btn = $('#authEnter');
    if (btn) { btn.disabled = true; btn.textContent = 'Вход…'; }
    api('POST', '/login', body, function (err, status, data) {
      if (btn) { btn.disabled = false; btn.textContent = 'Войти'; }
      if (err) { authError('Сервер недоступен. Запустите сайт через сервер.'); return; }
      if (status === 401) { authError('Неверный пароль администратора'); return; }
      if (status === 403) { authError((data && data.error) || 'Доступ запрещён'); return; }
      if (status === 404) { authError((data && data.error) || 'Такой пользователь не найден'); return; }
      if (status !== 200 && status !== 201) { authError((data && data.error) || 'Не удалось войти'); return; }
      writeSession({ id: data.user.id, name: data.user.name, role: data.user.role, token: data.token });
      closeAuthModal();
      renderSidebar();
      syncToServer();
      fetchMine();
      render();
      toast('Добро пожаловать, ' + data.user.name + '!');
    });
  }

  function authAsGuest() {
    writeSession(null);
    closeAuthModal();
    renderSidebar();
    toast('Вы вошли как гость: прогресс не сохраняется');
  }

  function authError(msg) {
    var el = $('#authError');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  function bindAuthUi() {
    var m = $('#authModal');
    if (!m) return;
    $$('.auth-role', m).forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.auth-role', m).forEach(function (x) { x.classList.remove('is-on'); x.setAttribute('aria-pressed', 'false'); });
        this.classList.add('is-on');
        this.setAttribute('aria-pressed', 'true');
        var w = this.getAttribute('data-auth-role');
        var pwd = $('#authPassword'), hint = $('#authPwdHint');
        if (w === 'admin') {
          setPwdField(true);
          if (hint) { hint.textContent = 'Введите пароль администратора'; hint.hidden = false; }
        } else if (w === 'owner') {
          setPwdField(true);
          if (hint) { hint.textContent = 'Введите пароль владельца (только с этого устройства)'; hint.hidden = false; }
        } else {
          setPwdField(false);
          if (hint) hint.hidden = true;
        }
      });
    });
    var enter = $('#authEnter');
    if (enter) enter.addEventListener('click', authEnter);
    var guest = $('#authGuest');
    if (guest) guest.addEventListener('click', authAsGuest);
    var pwd = $('#authPassword');
    if (pwd) pwd.addEventListener('keydown', function (e) { if (e.key === 'Enter') authEnter(); });
    var name = $('#authName');
    if (name) name.addEventListener('keydown', function (e) { if (e.key === 'Enter') authEnter(); });
  }

  function viewPanel() {
    if (!siteEnabled()) return viewAdmin();
    if (!SESSION) return adminGate();
    var html = '<div class="wrap-wide">';
    html += '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Моя панель</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Аккаунт</div><h1>Моя панель</h1>' +
      '<p class="mod-sub">' + esc(SESSION.name) + ' · ' + roleLabel(SESSION.role) + '</p></div>' +
      '<span class="chip chip-ok">' + roleLabel(SESSION.role) + '</span></header>';

    if (SESSION.role === 'owner' && ownerTaskCountOn) {
      var own = globalStats();
      var ownPct = own.total ? Math.round(own.done / own.total * 100) : 0;
      html += '<div class="panel" id="ownerTaskChipPanel"><div class="panel-body owner-task-summary">' +
        '<div class="sec-head"><div><div class="kicker">Выданный вам счётчик</div><h2>Пройденных заданий</h2></div></div>' +
        '<div class="admin-kpis">' +
        adminKpi(own.done + ' / ' + own.total, 'заданий пройдено') +
        adminKpi(ownPct + '%', 'выполнено профиля') +
        '</div>' +
        '<p class="hint">Счётчик показывает задания тренажёра (без пробного тура). ' +
        'Выдача и скрытие — во вкладке «Выдать себе» в панели владельца. ' +
        'Если счётчик пропал, включите его заново там же.</p>' +
        '</div></div>';
    }

    html += '<div class="panel"><div class="panel-body">';
    if (SESSION.role === 'admin' || SESSION.role === 'owner') {
      html += '<div class="sec-head"><div><div class="kicker">Управление сайтом</div><h2>Активные разделы</h2></div>' +
        '<p>' + (SESSION.role === 'owner' ? 'Полный доступ' : 'Косметические правки и запросы') + '</p></div>';
      html += '<div class="admin-actions">' +
        '<button type="button" class="btn btn-primary" data-go="#/admin">Личные настройки и прогресс</button>';
      if (SESSION.role === 'admin' || SESSION.role === 'owner') {
        html += '<button type="button" class="btn btn-primary" data-go="#/mod">Запросы владельцу</button>';
      }
      html += '</div>';
    } else {
      html += '<div class="sec-head"><div><div class="kicker">Аккаунт</div><h2>Ваши действия</h2></div>' +
        '<p>Прогресс сохраняется автоматически. Можно предложить улучшение владельцу.</p></div>';
      html += '<div class="admin-actions">' +
        '<button type="button" class="btn btn-primary" data-go="#/admin">Личные настройки и прогресс</button>' +
        '<button type="button" class="btn btn-primary" data-go="#/mod">Предложить улучшение</button>' +
        '</div>';
    }
    html += '</div></div>';

    html += '<div class="panel"><div class="panel-body">' +
      '<div class="sec-head"><div><div class="kicker">Сессия</div><h2>Выйти</h2></div><p>Завершить сессию на этом устройстве</p></div>' +
      '<button type="button" class="btn btn-danger" id="logoutBtn">Выйти</button>' +
      '</div></div>';
    html += '</div>';
    return html;
  }

  function bindPanel() {
    var lb = $('#logoutBtn');
    if (lb) lb.addEventListener('click', function () {
      api('POST', '/logout', null, function () {
        writeSession(null);
        renderSidebar();
        navigateTo('#/');
        showAuthModal();
      });
    });
    var open = $('#openAuthBtn');
    if (open) open.addEventListener('click', showAuthModal);
  }

  /* ---------------- owner panel ---------------- */
  function viewOwnerPanel() {
    if (!siteEnabled() || !SESSION || SESSION.role !== 'owner') {
      return '<div class="wrap"><div class="panel admin-gate"><div class="panel-body">' +
        '<div class="kicker">Доступ ограничен</div><h1>Панель владельца</h1>' +
        '<p>Панель владельца доступна только владельцу с его устройства.</p>' +
        (SESSION ? '' : '<div class="task-actions" style="margin-top:18px"><button type="button" class="btn btn-primary" id="openAuthBtn">Войти</button></div>') +
        '</div></div></div>';
    }
    return '<div class="wrap-wide" id="ownerPanelRoot"><div class="empty">Загрузка…</div></div>';
  }

  function ownerUsersRows(users) {
    return users.map(function (u) {
      var isSelf = SESSION && u.id === SESSION.id;
      var upd = u.lastActivityAt || u.createdAt || '';
      var when = upd ? new Date(upd).toLocaleString('ru-RU') : '—';
      return '<div class="arow">' +
        '<span class="arow-name" style="cursor:default">' + esc(u.name) + (isSelf ? ' <b>(вы)</b>' : '') + '</span>' +
        '<span class="arow-num">' + roleLabel(u.role) + '</span>' +
        '<span class="arow-num">' + when + '</span>' +
        (u.blocked ? '<span class="chip chip-warn">заблокирован</span>' : '') +
        '<span class="arow-err">' +
        '<button type="button" class="btn btn-sm btn-outline" data-own-act="view" data-uid="' + u.id + '">Данные</button> ' +
        (u.role !== 'owner'
          ? '<button type="button" class="btn btn-sm btn-outline" data-own-act="' + (u.blocked ? 'unblock' : 'block') + '" data-uid="' + u.id + '">' + (u.blocked ? 'Разблокировать' : 'Заблокировать') + '</button> ' +
          '<button type="button" class="btn btn-sm btn-outline" data-own-act="' + (u.role === 'admin' ? 'unadmin' : 'admin') + '" data-uid="' + u.id + '">' + (u.role === 'admin' ? 'Снять админа' : 'Дать админа') + '</button>'
          : '') +
        '</span></div>';
    }).join('');
  }

  /* ---------- панель владельца: «Выдать себе» количество пройденных заданий ---------- */
  function ownerTaskToggleRow(u) {
    var isSelf = SESSION && u.id === SESSION.id;
    var on = !!u.active;
    var state = on
      ? 'счётчик выдан · виден в «Моей панели» ' + esc(u.name)
      : 'счётчик скрыт';
    var fail = '<span class="arow-err own-task-fail" style="display:none">ошибка — попробуйте ещё раз</span>';
    return '<div class="arow" data-own-task-row="' + esc(u.id) + '">' +
      '<span class="arow-name" style="cursor:default">' + esc(u.name) + (isSelf ? ' <b>(вы)</b>' : '') + '</span>' +
      '<span class="arow-num">' + roleLabel(u.role) + '</span>' +
      '<span class="arow-num own-task-state">' + state + '</span>' +
      '<span class="arow-err">' +
      '<label class="own-task-toggle' + (on ? ' is-on' : '') + '">' +
      '<input type="checkbox" data-own-task-toggle="' + esc(u.id) + '"' + (on ? ' checked' : '') + '>' +
      '<span class="setting-ui" aria-hidden="true"><span class="setting-knob"></span></span>' +
      '<span class="own-task-label">' + (on ? 'Выдано' : 'Выдать себе') + '</span>' +
      '</label>' + fail +
      '</span></div>';
  }

  function bindOwnerTaskClicks(root) {
    if (!root) return;
    $$('[data-own-task-toggle]', root).forEach(function (cb) {
      cb.addEventListener('change', function () {
        var uid = cb.getAttribute('data-own-task-toggle');
        var row = cb.closest('[data-own-task-row]');
        var label = row ? row.querySelector('.own-task-label') : null;
        var state = row ? row.querySelector('.own-task-state') : null;
        var fail = row ? row.querySelector('.own-task-fail') : null;
        var nameEl = row ? row.querySelector('.arow-name') : null;
        var userName = nameEl ? nameEl.textContent.replace(/\s*\(вы\)\s*$/, '').trim() : 'пользователь';
        cb.disabled = true;
        api('PUT', '/owner/export/tasks', { userId: uid, active: cb.checked }, function (err, status) {
          cb.disabled = false;
          if (err || status !== 200) {
            if (fail) fail.style.display = '';
            cb.checked = !cb.checked;
            return;
          }
          if (uid === (SESSION && SESSION.id)) {
            ownerTaskCountOn = cb.checked;
            saveOwnerTaskCount();
          }
          if (label) label.textContent = cb.checked ? 'Выдано' : 'Выдать себе';
          if (state) state.textContent = cb.checked
            ? 'счётчик выдан · виден в «Моей панели» ' + userName
            : 'счётчик скрыт';
          var t = cb.closest('.own-task-toggle');
          if (t) t.classList.toggle('is-on', cb.checked);
          toast(cb.checked ? 'Счётчик пройденных заданий выдан' : 'Счётчик скрыт');
          if (uid === (SESSION && SESSION.id)) loadOwnerTaskBlocks(root, null);
        });
      });
    });
  }

  function ownerTaskTotals(rows) {
    var total = 0, right = 0, wrong = 0, answered = 0;
    rows.forEach(function (r) {
      total += r.right + r.wrong;
      right += r.right;
      wrong += r.wrong;
      if (r.answered) answered++;
    });
    return { total: total, right: right, wrong: wrong, answered: answered, users: rows.length };
  }

  function ownerTaskStatsRow(u) {
    var isSelf = SESSION && u.id === SESSION.id;
    var right = Number(u.right) || 0, wrong = Number(u.wrong) || 0;
    var done = right + wrong;
    return '<div class="arow">' +
      '<span class="arow-name" style="cursor:default">' + esc(u.name) + (isSelf ? ' <b>(вы)</b>' : '') + '</span>' +
      '<span class="arow-bar"><span style="width:' + (done ? Math.round(right / done * 100) : 0) + '%"></span></span>' +
      '<span class="arow-num">' + done + '</span>' +
      '<span class="arow-num">' + right + ' верно</span>' +
      '<span class="arow-err">' + (wrong ? 'ошибок: ' + wrong : 'без ошибок') + '</span>' +
      '</div>';
  }

  /* Перерисовать обе части блока «Выдать себе»: переключатели и таблицу статистики.
     Параметр keepFetched — строки уже получены (после сворачивания/переключения),
     чтобы не дёргать сервер лишний раз. */
  function loadOwnerTaskBlocks(root, keepFetched) {
    if (!root) return;
    var box = $('#ownerTaskBox'), stats = $('#ownerTaskStats');
    if (!box && !stats) return;
    function render(rows, active) {
      if (box) {
        box.innerHTML = rows.map(function (u) {
          return ownerTaskToggleRow(Object.assign({}, u));
        }).join('');
      }
      if (stats) {
        var t = ownerTaskTotals(rows);
        var html = '<div class="admin-kpis" style="margin-bottom:14px">' +
          adminKpi(t.total, 'отметок на сайте') +
          adminKpi(t.right, 'решено верно') +
          adminKpi(t.wrong, 'с ошибками') +
          adminKpi(active ? 'вкл' : 'выкл', 'счётчик себе') +
          '</div>';
        html += '<div class="panel"><div class="panel-body admin-rows">' +
          rows.map(ownerTaskStatsRow).join('') +
          '</div></div>';
        stats.innerHTML = html;
      }
      bindOwnerTaskClicks(root);
    }
    if (keepFetched && keepFetched._rows) { render(keepFetched._rows, keepFetched._active); return; }
    api('GET', '/owner/export/tasks', null, function (err, status, data) {
      if (err || status !== 200 || !data) {
        var msg = '<p class="hint">Не удалось загрузить статистику.</p>';
        if (box) box.innerHTML = msg;
        if (stats) stats.innerHTML = msg;
        return;
      }
      var rows = (data.rows || []).map(function (u) {
        return { id: u.id, userId: u.id, name: u.name, role: u.role, right: u.right, wrong: u.wrong, answered: u.answered, active: u.active };
      });
      keepFetched = keepFetched || {};
      keepFetched._rows = rows;
      keepFetched._active = !!data.ownerActive;
      render(rows, keepFetched._active);
    });
  }

  function ownerRequestsRows(reqs) {
    if (!reqs.length) return '<p class="hint">Запросов пока нет.</p>';
    return reqs.map(function (r) {
      var when = new Date(r.createdAt).toLocaleString('ru-RU');
      var typeLabel = (r.type === 'idea' ? 'улучшение' : r.type === 'bug' ? 'ошибка' : r.type === 'request' ? 'запрос' : 'другое');
      return '<div class="own-req">' +
        '<div class="own-req-top">' +
        '<span class="arow-name" style="cursor:default">' + esc(r.userName || '?') + ' · ' + when + '</span>' +
        '<span class="chip chip-warn">' + esc(typeLabel) + '</span>' +
        '</div>' +
        '<div class="own-req-text">' + esc(r.text) + '</div>' +
        (r.ownerReply
          ? '<div class="own-req-reply">→ ' + esc(r.ownerReply) + '</div>'
          : '<div class="own-reply-form"><input type="text" class="own-reply-input" data-reqid="' + r.id + '" placeholder="Ответ владельца…" maxlength="2000">' +
          '<button type="button" class="btn btn-sm btn-primary" data-own-req="answer" data-reqid="' + r.id + '">Отправить</button></div>') +
        '</div>';
    }).join('');
  }

  function bindOwnerPanel() {
    var root = $('#ownerPanelRoot');
    if (!root) return;
    api('GET', '/owner/users', null, function (err, status, data) {
      if (err || status !== 200) {
        root.innerHTML = '<div class="panel admin-gate"><div class="panel-body"><h1>Ошибка доступа</h1><p>Панель владельца доступна только с устройства владельца.</p></div></div>';
        return;
      }
      var users = (data && data.users) || [];
      var html = '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Панель владельца</span></div>';
      html += '<header class="admin-hero"><div><div class="kicker">Владелец</div><h1>Панель владельца</h1>' +
        '<p class="mod-sub">' + users.length + ' ' + plural(users.length, ['пользователь', 'пользователя', 'пользователей']) + ' зарегистрировано</p></div>' +
        '<span class="chip chip-ok">владелец</span></header>';
      html += '<div class="sec-head"><div><div class="kicker">Журнал</div><h2>Кто заходил на сайт</h2></div>' +
        '<p>Имена, роли и последняя активность</p></div>';
      html += '<div class="panel"><div class="panel-body admin-rows">' + ownerUsersRows(users) + '</div></div>';
      html += '<div class="sec-head"><div><div class="kicker">Запросы</div><h2>Запросы владельцу</h2></div>' +
        '<p>Предложения улучшений от администраторов и обучающихся</p></div>';
      html += '<div class="panel"><div class="panel-body admin-rows own-reqs" id="ownerReqsBox">' + ownerRequestsRows([]) + '</div></div>';
      html += '<div class="sec-head" id="ownerTaskHead"><div><div class="kicker">Выдача себе</div><h2>Количество пройденных заданий</h2></div>' +
        '<p>Включите счётчик — он появится в вашей личной панели под сведениями профиля</p></div>';
      html += '<div class="panel" id="ownerTaskPanel"><div class="panel-body admin-rows" id="ownerTaskBox"><p class="hint">Загрузка…</p></div></div>';
      html += '<div id="ownerTaskStats"><p class="hint">Загрузка статистики…</p></div>';
      html += '<div class="sec-head" id="ownerBackupHead"><div><div class="kicker">Резервная копия</div><h2>Бэкап данных</h2></div>' +
        '<p>Снимок users.json на этом компьютере; хранится до 30 копий</p></div>';
      html += '<div class="panel" id="ownerBackupPanel"><div class="panel-body admin-rows" id="ownerBackupBox"><p class="hint">Загрузка…</p></div></div>';
      root.innerHTML = html;
      bindOwnerClicks(root);
      loadOwnerRequests(root);
      loadOwnerTaskBlocks(root);
      loadOwnerBackup(root);
    });
  }

  function loadOwnerRequests(root) {
    api('GET', '/owner/requests', null, function (err, status, data) {
      var box = $('#ownerReqsBox');
      if (!box) return;
      var reqs = (status === 200 && data && data.requests) ? data.requests : [];
      box.innerHTML = ownerRequestsRows(reqs);
      bindOwnerClicks(root);
    });
  }

  /* ---------- Резервное копирование: панель владельца ---------- */
  var BACKUP_KEEP = 30;
  function loadOwnerBackup(root) {
    var box = $('#ownerBackupBox');
    if (!box) return;
    api('GET', '/owner/backup', null, function (err, status, data) {
      if (err || status !== 200) {
        box.innerHTML = '<p class="hint">Не удалось получить список резервных копий.</p>';
        if (root) bindOwnerBackup(root, box);
        return;
      }
      box.innerHTML = ownerBackupList((data && data.backups) || []);
      if (root) bindOwnerBackup(root, box);
    });
  }

  function ownerBackupList(backups) {
    var rows = backups.map(function (b) {
      var when = b.mtime ? new Date(b.mtime).toLocaleString('ru-RU') : '';
      var size = b.size ? (b.size / 1024).toFixed(1) + ' КБ' : '—';
      return '<div class="arow">' +
        '<span class="arow-name" style="cursor:default">' + esc(b.file) + '</span>' +
        '<span class="arow-num">' + when + '</span>' +
        '<span class="arow-num">' + size + '</span>' +
        '</div>';
    }).join('');
    return '<div class="admin-actions" style="margin-bottom:10px">' +
      '<button type="button" class="btn btn-primary" id="ownerBackupNow">Сделать копию сейчас</button>' +
      '<span class="hint" style="align-self:center">Автоматически — раз в сутки, хранится ' + BACKUP_KEEP + ' копий</span></div>' +
      (backups.length ? '<div class="admin-rows">' + rows + '</div>' : '<p class="hint">Резервных копий пока нет.</p>');
  }

  function bindOwnerBackup(root, box) {
    var btn = $('#ownerBackupNow');
    if (!btn) return;
    btn.addEventListener('click', function () {
      btn.disabled = true;
      btn.textContent = 'Создаю…';
      api('POST', '/owner/backup/now', null, function (err, status) {
        btn.disabled = false;
        btn.textContent = 'Сделать копию сейчас';
        if (err || status !== 200) { toast('Не удалось создать резервную копию'); return; }
        toast('Резервная копия создана');
        loadOwnerBackup(root);
      });
    });
  }

  function bindOwnerClicks(root) {
    if (!root) return;
    $$('[data-own-act]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = this.getAttribute('data-own-act');
        var uid = this.getAttribute('data-uid');
        if (act === 'view') {
          api('GET', '/owner/users/data/' + uid, null, function (err, status, data) {
            var u = (status === 200 && data && data.user) ? data.user : null;
            if (!u) { toast('Не удалось загрузить данные'); return; }
            showUserDataModal(u);
          });
        } else if (act === 'block' || act === 'unblock' || act === 'admin' || act === 'unadmin') {
          var payload = {};
          if (act === 'block') payload = { blocked: true };
          if (act === 'unblock') payload = { blocked: false };
          if (act === 'admin') payload = { role: 'admin' };
          if (act === 'unadmin') payload = { role: 'student' };
          api('PUT', '/owner/users/' + uid, payload, function (err, status) {
            if (err || status !== 200) { toast('Не удалось изменить'); return; }
            toast('Готово');
            bindOwnerPanel();
          });
        }
      });
    });
    $$('[data-own-req]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var reqid = this.getAttribute('data-reqid');
        var input = root.querySelector('.own-reply-input[data-reqid="' + reqid + '"]');
        var text = (input ? input.value : '').trim();
        if (!text) { toast('Введите текст ответа'); return; }
        api('PUT', '/owner/requests/' + reqid, { ownerReply: text, status: 'done' }, function (err, status) {
          if (err || status !== 200) { toast('Не удалось отправить ответ'); return; }
          toast('Ответ отправлен');
          loadOwnerRequests(document.getElementById('ownerPanelRoot'));
        });
      });
    });
  }

  function showUserDataModal(u) {
    var body = '<div class="wrap" id="userDataModalRoot"><div class="panel admin-gate"><div class="panel-body">' +
      '<div class="kicker">Ученик</div><h1>' + esc(u.name) + '</h1>' +
      '<p class="mod-sub">' + roleLabel(u.role) + (u.blocked ? ' · заблокирован' : '') + '</p>' +
      '<p><b>Создан:</b> ' + (u.createdAt ? new Date(u.createdAt).toLocaleString('ru-RU') : '—') + '</p>' +
      '<p><b>Активен:</b> ' + (u.lastActivityAt ? new Date(u.lastActivityAt).toLocaleString('ru-RU') : '—') + '</p>' +
      (u.settings && typeof u.settings === 'object' && Object.keys(u.settings).length
        ? '<h3>Настройки</h3><pre>' + esc(JSON.stringify(u.settings, null, 2)) + '</pre>' : '') +
      (u.progress && Object.keys(u.progress).length
        ? '<h3>Прогресс</h3><p>Отметок: ' + Object.keys(u.progress).length + '</p>' +
          '<details><summary>Показать отметки</summary><pre>' + esc(JSON.stringify(u.progress, null, 2)) + '</pre></details>'
        : '<p class="hint">Прогресса пока нет</p>') +
      (u.achievements && Object.keys(u.achievements).length
        ? '<h3>Достижения</h3><p>' + Object.keys(u.achievements).length + ' шт.</p>' : '') +
      '<div class="task-actions" style="margin-top:18px"><button type="button" class="btn btn-primary" id="closeUserModal">Закрыть</button></div>' +
      '</div></div></div>';
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:999;display:flex;align-items:center;justify-content:center;padding:16px';
    overlay.innerHTML = body;
    document.body.appendChild(overlay);
    var close = overlay.querySelector('#closeUserModal');
    if (close) close.addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
  }

  /* ---------------- requests to owner ---------------- */
  function viewMod() {
    if (!siteEnabled() || !SESSION) return adminGate();
    return '<div class="wrap-wide" id="modRoot"><div class="empty">Загрузка…</div></div>';
  }

  function bindMod() {
    var root = $('#modRoot');
    if (!root) return;
    var html = '<div class="crumbs"><button type="button" class="link-btn" data-go="#/">Главная</button><span>/</span><span>Запросы владельцу</span></div>';
    html += '<header class="admin-hero"><div><div class="kicker">Предложения</div><h1>Запросы владельцу</h1>' +
      '<p class="mod-sub">Предложите улучшение сайта — владелец увидит его в своей панели</p></div></header>';
    html += '<div class="panel"><div class="panel-body">' +
      '<label class="settings-select"><span>Ваш запрос</span>' +
      '<textarea id="modText" rows="4" placeholder="Например: добавить тему про 3D-печать, исправить опечатку в разделе…"></textarea></label>' +
      '<div class="task-actions" style="margin-top:12px"><button type="button" class="btn btn-primary" id="modSend">Отправить владельцу</button></div>' +
      '</div></div>';
    html += '<div class="sec-head"><div><div class="kicker">История</div><h2>Мои запросы</h2></div><p>Ответы владельца появляются здесь</p></div>';
    html += '<div class="panel"><div class="panel-body admin-rows" id="modList"><p class="hint">Загрузка…</p></div></div>';
    root.innerHTML = html;

    var send = $('#modSend');
    if (send) send.addEventListener('click', function () {
      var btn = this;
      var text = (($('#modText') || {}).value || '').trim();
      if (!text) { toast('Введите текст запроса'); return; }
      btn.disabled = true;
      api('POST', '/requests', { text: text, type: 'idea' }, function (err, status) {
        btn.disabled = false;
        if (err || status !== 201 && status !== 200) { toast('Не удалось отправить'); return; }
        toast('Запрос отправлен владельцу');
        $('#modText').value = '';
        loadMyRequests();
      });
    });
    loadMyRequests();
  }

  function loadMyRequests() {
    var box = $('#modList');
    if (!box) return;
    api('GET', '/requests', null, function (err, status, data) {
      if (err || status !== 200) { box.innerHTML = '<p class="hint">Не удалось загрузить.</p>'; return; }
      var reqs = (data && data.requests) || [];
      if (!reqs.length) { box.innerHTML = '<p class="hint">Запросов пока нет.</p>'; return; }
      box.innerHTML = reqs.map(function (r) {
        var when = new Date(r.createdAt).toLocaleString('ru-RU');
        return '<div class="arow">' +
          '<span class="arow-name" style="cursor:default">' + when + '</span>' +
          '<span class="arow-err">' + esc(r.text) + '</span>' +
          (r.ownerReply
            ? '<span class="arow-num">Ответ: ' + esc(r.ownerReply) + '</span>'
            : '<span class="chip chip-warn">ожидает ответа</span>') +
          '</div>';
      }).join('');
    });
  }

  /* ---------------- boot ---------------- */
  function bindNav(root) {
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll('[data-go]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.__navBound) continue;
      el.__navBound = true;
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var target = this.getAttribute('data-go');
        if (target) navigateTo(target);
      });
      if (el.tagName !== 'BUTTON' && el.tagName !== 'A') {
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            this.click();
          }
        });
      }
    }
  }

  function showFatal(err) {
    try {
      if (!viewEl) viewEl = document.getElementById('view');
      if (!viewEl) return;
      viewEl.innerHTML = '<div class="wrap"><div class="empty"><b>Не удалось открыть раздел.</b><br>' +
        (err && err.message ? String(err.message) : 'Неизвестная ошибка') + '</div></div>';
    } catch (e) { /* ignore */ }
  }

  function boot() {
    viewEl = $('#view');
    try {
      var staticTitle = document.getElementById('staticTitle');
      if (staticTitle && staticTitle.parentNode) staticTitle.parentNode.removeChild(staticTitle);
      store.load();
      loadAchievements();
      loadProfile();
      loadRole();
      loadTheme();
      loadCdTime();
      loadSettings();
      loadHolidayMode();
      loadSnow();
      loadOwnerTaskCount();
      loadLimits();
      limitsStartSession();
      runLocalBackupTick();
      normalizeThemeBySettings();
      applyTheme();
      renderSidebar();
      paintProgress();
      checkAchievements(true);
      paintHoliday();
      paintSnow();
      bindEvents();
      bindNav(document);
      bindAuthUi();
      scheduleTick();
      setInterval(scheduleHeaderTick, 30000);
      setInterval(limitsCommit, 60000);
      scheduleHeaderTick();
      window.addEventListener('error', function (ev) {
        if (viewEl && viewEl.innerHTML.trim() === '') showFatal(ev.error || ev);
      });
      /* Модернизация 3: защита от случайного ухода из зачёта */
      window.addEventListener('beforeunload', function (e) {
        if (exam && exam.mode === 'exam' && routeState.type === 'trainer') {
          e.preventDefault();
          e.returnValue = ''; // стандартное диалоговое окно браузера
        }
      });
      window.addEventListener('popstate', function () {
        clearInterval(timerId);
      });
      if (!location.hash) {
        try { location.hash = '#/'; } catch (e) { /* sandboxed preview */ }
      }
      initSiteSession();
      render();
    } catch (err) {
      showFatal(err);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
