/* ============================================================
   Векторные рисунки (SVG) для заданий пробного тура.
   Чертёжные схемы нарисованы по образцу заданий РЭ ВсОШ
   по труду (технологии): чертежи деталей, схемы соединений,
   графики зависимостей, эскизы изделий.
   Используются как t.figure в заданиях TRIAL_POOL.
   ============================================================ */
window.TRIAL_FIGURES = {

  /* ---- Соединение половины вида и половины разреза (задание 18, 11 кл.) ---- */
  viewSection: function () {
    // Четыре варианта: А (правильно), Б, В, Г — как на реальной олимпиаде
    function one(label, cx) {
      var s = '';
      // контур: половина вида (слева) + половина разреза (справа)
      s += '<g transform="translate(' + cx + ',10)">';
      s += '<text x="0" y="-4" text-anchor="middle" font-size="13" font-weight="700" fill="#334155">' + label + '</text>';
      // вал (тело вращения): центральная линия
      s += '<line x1="0" y1="6" x2="80" y2="6" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="6 4"/>';
      // контур детали — сплошная толстая основная линия
      s += '<path d="M4 6 V 26 H 8 V 10 H 72 V 26 H 76 V 6 Z" fill="none" stroke="#1e293b" stroke-width="2"/>';
      // граница между видом и разрезом
      s += '<line x1="40" y1="6" x2="40" y2="26" stroke="#1e293b" stroke-width="1.4" stroke-dasharray="10 3"/>';
      // штриховка на половине разреза (справа)
      s += '<path d="M44 6 H72 M44 10 H72 M44 14 H72 M44 18 H72 M44 22 H72 M44 26 H72" stroke="#64748b" stroke-width="0.7"/>';
      s += '</g>';
      return s;
    }
    return '<svg viewBox="0 0 360 52" width="100%" role="img" aria-label="Варианты соединения вида и разреза">' +
      one('А', 4) + one('Б', 96) + one('В', 188) + one('Г', 280) +
      '</svg>';
  },

  /* ---- Спираль Архимеда (задание 4, 10 кл.): выбрать правильный чертёж ---- */
  archimedes: function () {
    function spiral(cx) {
      var p = '';
      var r = 0, da = 0.35;
      for (var a = 0; a <= Math.PI * 4.2; a += da) {
        r = 3 + a * 2.1 / Math.PI;
        var x = cx + r * Math.cos(a), y = 30 + r * Math.sin(a) * 0.55;
        p += (a === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
      }
      return p;
    }
    // а — спираль Архимеда; б — окружности; в — эвольвента
    var s = '<svg viewBox="0 0 340 70" width="100%" role="img" aria-label="Чертежи: спираль Архимеда, окружности, эвольвента">';
    s += '<g><text x="30" y="10" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">а</text>';
    s += '<path d="' + spiral(30) + '" fill="none" stroke="#0f766e" stroke-width="1.8"/></g>';
    s += '<g><text x="140" y="10" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">б</text>';
    for (var k = 0; k < 6; k++) s += '<circle cx="140" cy="30" r="' + (3 + k * 4.2) + '" fill="none" stroke="#64748b" stroke-width="1.2"/>';
    s += '</g>';
    s += '<g><text x="256" y="10" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">в</text>';
    s += '<path d="M256 8 m0 22 a18 18 0 1 1 -10 -15.5" fill="none" stroke="#b45309" stroke-width="1.8"/></g>';
    s += '</svg>';
    return s;
  },

  /* ---- Движение шара по осям (задание 4, 11 кл.) ---- */
  ballAxes: function () {
    function draw(label, cx, dx, dy, dashAxes) {
      var s = '<g transform="translate(' + cx + ',4)">';
      s += '<text x="0" y="-2" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">' + label + '</text>';
      // оси
      s += '<line x1="-8" y1="24" x2="76" y2="24" stroke="#94a3b8" stroke-width="1"/><text x="80" y="27" font-size="10" fill="#64748b">x</text>';
      s += '<line x1="2" y1="32" x2="2" y2="-6" stroke="#94a3b8" stroke-width="1"/><text x="5" y="-8" font-size="10" fill="#64748b">y</text>';
      // стартовая позиция (пунктир)
      s += '<circle cx="8" cy="24" r="4.5" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3 2"/>';
      // перемещение
      s += '<line x1="8" y1="24" x2="' + (8 + dx) + '" y2="' + (24 + dy) + '" stroke="#0f766e" stroke-width="1.6" stroke-dasharray="4 3"/>';
      s += '<circle cx="' + (8 + dx) + '" cy="' + (24 + dy) + '" r="4.5" fill="#0f766e"/>';
      s += '</g>';
      return s;
    }
    return '<svg viewBox="0 0 320 42" width="100%" role="img" aria-label="Движение шара относительно осей x и y">' +
      draw('а', 4, 44, 0) + draw('б', 112, 0, -26) + draw('в', 220, 30, -16) +
      '</svg>';
  },

  /* ---- Условные обозначения элементов электрической цепи ---- */
  schemeElems: function () {
    var s = '<svg viewBox="0 0 420 46" width="100%" role="img" aria-label="Условные обозначения элементов электрических схем">';
    var items = [
      { label: '1', type: 'res' }, { label: '2', type: 'cap' }, { label: '3', type: 'coil' },
      { label: '4', type: 'diode' }, { label: '5', type: 'bat' }, { label: '6', type: 'lamp' }
    ];
    items.forEach(function (it, k) {
      var x = 8 + k * 70;
      s += '<g transform="translate(' + x + ',4)">';
      s += '<text x="30" y="32" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">' + it.label + '</text>';
      if (it.type === 'res') {
        s += '<line x1="0" y1="12" x2="12" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<rect x="12" y="6" width="36" height="12" fill="none" stroke="#1e293b" stroke-width="1.5"/>' +
          '<line x1="48" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      } else if (it.type === 'cap') {
        s += '<line x1="0" y1="12" x2="22" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M22 6 V 18 M30 6 V 18" stroke="#1e293b" stroke-width="2"/>' +
          '<line x1="30" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      } else if (it.type === 'coil') {
        s += '<line x1="0" y1="12" x2="12" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M12 12 q6 -7 12 0 q6 7 12 0 q6 -7 12 0" fill="none" stroke="#1e293b" stroke-width="1.5"/>' +
          '<line x1="48" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      } else if (it.type === 'diode') {
        s += '<line x1="0" y1="12" x2="18" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M18 4 L18 20 L40 12 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M40 4 V 20" stroke="#1e293b" stroke-width="2"/>' +
          '<line x1="40" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      } else if (it.type === 'bat') {
        s += '<line x1="0" y1="12" x2="17" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M17 6.5 V 17.5 M25 3.5 V 20.5" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>' +
          '<line x1="25" y1="12" x2="36" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M36 8.5 V 15.5 M44 5.5 V 18.5" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>' +
          '<line x1="44" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      } else if (it.type === 'lamp') {
        s += '<line x1="0" y1="12" x2="16" y2="12" stroke="#1e293b" stroke-width="1.5"/>' +
          '<circle cx="30" cy="12" r="12" fill="#fef9c3" stroke="#1e293b" stroke-width="1.5"/>' +
          '<path d="M30 4 v16 M24 12 h12" stroke="#1e293b" stroke-width="1"/>' +
          '<line x1="44" y1="12" x2="60" y2="12" stroke="#1e293b" stroke-width="1.5"/>';
      }
      s += '</g>';
    });
    s += '</svg>';
    return s;
  },

  /* ---- Схема ремённой передачи ---- */
  beltDrive: function () {
    var s = '<svg viewBox="0 0 240 120" width="100%" role="img" aria-label="Схема ремённой передачи">';
    s += '<g>'; // ведущий шкив (слева, больше)
    s += '<circle cx="60" cy="60" r="38" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>';
    s += '<circle cx="60" cy="60" r="10" fill="none" stroke="#94a3b8" stroke-width="1.6"/>';
    s += '<circle cx="60" cy="60" r="3" fill="#1e293b"/>';
    s += '<text x="60" y="100" text-anchor="middle" font-size="11" fill="#334155">ведущий шкив</text>';
    s += '<text x="60" y="113" text-anchor="middle" font-size="10" fill="#64748b">d\u2081 = 120 мм</text>';
    s += '</g>';
    s += '<g>'; // ведомый шкив (справа, меньше)
    s += '<circle cx="186" cy="60" r="24" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>';
    s += '<circle cx="186" cy="60" r="7" fill="none" stroke="#94a3b8" stroke-width="1.4"/>';
    s += '<circle cx="186" cy="60" r="2.5" fill="#1e293b"/>';
    s += '<text x="186" y="100" text-anchor="middle" font-size="11" fill="#334155">ведомый шкив</text>';
    s += '<text x="186" y="113" text-anchor="middle" font-size="10" fill="#64748b">d\u2082 = 40 мм</text>';
    s += '</g>';
    // ремень
    s += '<path d="M60 22 L172 40" stroke="#b45309" stroke-width="4" stroke-linecap="round" fill="none"/>' +
      '<path d="M60 98 L172 80" stroke="#b45309" stroke-width="4" stroke-linecap="round" fill="none"/>';
    s += '<text x="118" y="26" font-size="11" fill="#b45309">ремень</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Чертеж плоской детали с размерами (для творческого/общего задания) ---- */
  flatDetail: function () {
    var s = '<svg viewBox="0 0 300 180" width="100%" role="img" aria-label="Чертёж плоской детали с размерами">';
    // линии
    s += '<g stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="8 5">';
    s += '<line x1="30" y1="30" x2="270" y2="30"/><line x1="30" y1="150" x2="270" y2="150"/>';
    s += '<line x1="40" y1="20" x2="40" y2="160"/><line x1="260" y1="20" x2="260" y2="160"/>';
    s += '</g>';
    // контур детали (П-скоба)
    s += '<path d="M50 30 H130 a14 14 0 0 1 14 14 V 60 h12 a14 14 0 0 1 14 14 V 116 h10 a20 20 0 0 0 20 20 H50 Z" fill="#f1f5f9" stroke="#1e293b" stroke-width="2"/>';
    s += '</svg>';
    return s;
  },

  /* ---- График: кривая Лаффера ? лучше график зависимости скорости от времени (физика) ---- */
  speedTime: function () {
    // Масштаб: 1 с = 14 px (ось t от 30 до 240), 1 м/с = 6 px (ось v: 0 у y=140, 10 у y=80)
    var s = '<svg viewBox="0 0 260 170" width="100%" role="img" aria-label="График зависимости скорости от времени">';
    s += '<line x1="30" y1="140" x2="240" y2="140" stroke="#1e293b" stroke-width="1.6"/>'; // ось t
    s += '<line x1="30" y1="140" x2="30" y2="16" stroke="#1e293b" stroke-width="1.6"/>'; // ось v
    // деления и подписи по оси v: 0, 5, 10, 15, 20 м/с
    var ticks = [[0, 140], [5, 110], [10, 80], [15, 50], [20, 20]];
    for (var k = 0; k < ticks.length; k++) {
      s += '<line x1="26" y1="' + ticks[k][1] + '" x2="34" y2="' + ticks[k][1] + '" stroke="#94a3b8" stroke-width="1"/>';
      s += '<text x="12" y="' + (ticks[k][1] + 4) + '" font-size="10" fill="#64748b">' + ticks[k][0] + '</text>';
    }
    // деления и подписи по оси t: 0, 5, 10, 15 с
    var tx = [30, 100, 170, 240];
    for (var j = 0; j < tx.length; j++) {
      s += '<line x1="' + tx[j] + '" y1="136" x2="' + tx[j] + '" y2="144" stroke="#94a3b8" stroke-width="1"/>';
      s += '<text x="' + (tx[j] - 4) + '" y="156" font-size="10" fill="#64748b">' + (j * 5) + '</text>';
    }
    s += '<text x="238" y="166" font-size="12" fill="#334155">t, с</text>';
    s += '<text x="8" y="14" font-size="12" fill="#334155">v, м/с</text>';
    // график: 0–5 с разгон 0→10 м/с, 5–15 с равномерно 10 м/с
    s += '<path d="M30 140 L100 80 L240 80" fill="none" stroke="#0f766e" stroke-width="2.4"/>';
    s += '<circle cx="30" cy="140" r="3.5" fill="#0f766e"/><circle cx="100" cy="80" r="3.5" fill="#0f766e"/>' +
      '<circle cx="240" cy="80" r="3.5" fill="#0f766e"/>';
    // штриховка площади под графиком (путь за 15 с)
    s += '<path d="M30 140 L100 80 L240 80 L240 140 Z" fill="#0f766e" opacity="0.12" stroke="none"/>';
    s += '<text x="112" y="92" font-size="11" fill="#0f766e">равномерное движение</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Эскиз изделия: этажерка / подставка (качественный вид) ---- */
  shelf: function () {
    var s = '<svg viewBox="0 0 220 200" width="100%" role="img" aria-label="Эскиз этажерки с полками">';
    // задняя стенка (светлая)
    s += '<rect x="60" y="18" width="100" height="160" fill="#e8eef7" stroke="none"/>';
    // боковые стойки
    s += '<rect x="52" y="12" width="14" height="170" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.4"/>' +
      '<rect x="154" y="12" width="14" height="170" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.4"/>';
    // полки
    for (var y = 30; y <= 160; y += 32) {
      s += '<rect x="50" y="' + y + '" width="120" height="9" rx="2" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1"/>';
    }
    // книги
    s += '<rect x="66" y="42" width="18" height="22" rx="1.5" fill="#e11d48"/>' +
      '<rect x="86" y="40" width="14" height="24" rx="1.5" fill="#2563eb"/>' +
      '<rect x="102" y="42" width="16" height="22" rx="1.5" fill="#0f766e"/>';
    s += '<rect x="70" y="74" width="16" height="22" rx="1.5" fill="#7c3aed"/>' +
      '<rect x="88" y="76" width="12" height="20" rx="1.5" fill="#c2410c"/>';
    s += '<text x="110" y="192" text-anchor="middle" font-size="11" fill="#334155">Этажерка · 200×300×1600</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Кулачковая передача / зубчатая пара ---- */
  gears: function () {
    function gear(cx, cy, r, teeth, fill, stroke) {
      var step = 2 * Math.PI / teeth, out = '';
      for (var i = 0; i < teeth; i++) {
        var a1 = i * step, a2 = a1 + step * 0.32, a3 = a1 + step * 0.5;
        out += 'M' + (cx + r * Math.cos(a1)).toFixed(1) + ' ' + (cy + r * Math.sin(a1)).toFixed(1) +
          ' L' + (cx + (r + 4) * Math.cos(a2)).toFixed(1) + ' ' + (cy + (r + 4) * Math.sin(a2)).toFixed(1) +
          ' L' + (cx + r * Math.cos(a3)).toFixed(1) + ' ' + (cy + r * Math.sin(a3)).toFixed(1) + ' ';
      }
      return '<path d="' + out + 'Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.55) + '" fill="#fff" stroke="' + stroke + '" stroke-width="1.2"/>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="3.5" fill="' + stroke + '"/>';
    }
    var s = '<svg viewBox="0 0 280 135" width="100%" role="img" aria-label="Зубчатая передача">';
    s += gear(75, 62, 34, 14, '#eef2ff', '#334155');
    s += gear(205, 62, 24, 10, '#e0f2fe', '#334155');
    s += '<text x="75" y="126" text-anchor="middle" font-size="11" fill="#334155">ведущее колесо, z\u2081 = 28</text>';
    s += '<text x="205" y="126" text-anchor="middle" font-size="11" fill="#334155">ведомое, z\u2082 = 14</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Схема электрической цепи с резистором (для расчёта) ---- */
  circuitOhm: function () {
    var s = '<svg viewBox="0 0 260 130" width="100%" role="img" aria-label="Схема электрической цепи с резистором">';
    s += '<path d="M20 65 H52 M70 65 H92 M70 65 V 20 H222 V 110 H70 V 65" fill="none" stroke="#1e293b" stroke-width="2"/>';
    // источник
    s += '<rect x="138" y="46" width="26" height="38" fill="#fef9c3" stroke="#1e293b" stroke-width="1.6"/>' +
      '<text x="151" y="72" text-anchor="middle" font-size="12" fill="#334155">E</text>';
    // резистор
    s += '<rect x="88" y="57" width="40" height="16" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>' +
      '<text x="108" y="48" text-anchor="middle" font-size="11" fill="#0f766e">R = 6 Ом</text>';
    // амперметр
    s += '<circle cx="34" cy="65" r="12" fill="#fff" stroke="#1e293b" stroke-width="1.4"/>' +
      '<text x="34" y="69" text-anchor="middle" font-size="10" fill="#334155">A</text>' +
      '<text x="34" y="92" text-anchor="middle" font-size="10" fill="#334155">I = 2 А</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Чертёж настольной кормушки (фасад и разрез) с размерами ---- */
  feederDraft: function () {
    var s = '<svg viewBox="0 0 520 240" width="100%" role="img" aria-label="Чертёж настольной кормушки: фасад и разрез с размерами">';
    s += '<g stroke="#1e293b" stroke-width="1.8" fill="none">';
    // ---- Фасад (слева) ----
    // основание-поддон
    s += '<rect x="30" y="150" width="150" height="12" fill="#e8dcc8"/>';
    // боковые стенки (клеть)
    s += '<path d="M40 150 L40 60 L80 60 L80 150" fill="#f5efe2"/>';
    s += '<path d="M130 150 L130 60 L170 60 L170 150" fill="#f5efe2"/>';
    // крыша (щипцовая)
    s += '<path d="M28 60 L105 24 L182 60 Z" fill="#d8c9a8" stroke-linejoin="round"/>';
    // жёрдочки
    s += '<line x1="40" y1="135" x2="170" y2="135" stroke="#a16207" stroke-width="2.6"/>';
    // вход (арка)
    s += '<path d="M74 150 V96 A20 20 0 0 1 116 96 V150" fill="#fff" stroke-dasharray="5 3"/>';
    // размеры фасада
    s += '<line x1="30" y1="218" x2="180" y2="218" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="30" y1="212" x2="30" y2="224" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="180" y1="212" x2="180" y2="224" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="105" y="234" text-anchor="middle" font-size="12" fill="#0f766e">150</text>';
    s += '<line x1="196" y1="60" x2="196" y2="150" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="190" y1="60" x2="202" y2="60" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="190" y1="150" x2="202" y2="150" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="206" y="110" font-size="12" fill="#0f766e" transform="rotate(90 206 110)">90</text>';
    s += '<text x="105" y="34" text-anchor="middle" font-size="12" fill="#334155">Фасад</text>';
    // ---- Разрез (справа) ----
    var ox = 300;
    // земля/основание
    s += '<rect x="' + ox + '" y="150" width="130" height="12" fill="#e8dcc8"/>';
    // крыша в разрезе
    s += '<path d="M' + (ox + 8) + ' 60 L' + (ox + 52) + ' 24 L' + (ox + 96) + ' 60 Z" fill="#d8c9a8"/>';
    // корпус (сечение)
    s += '<rect x="' + (ox + 20) + '" y="60" width="64" height="90" fill="#fbf7ec"/>';
    // полка-лаз
    s += '<line x1="' + (ox + 20) + '" y1="96" x2="' + (ox + 84) + '" y2="96" stroke="#a16207" stroke-width="2"/>';
    s += '<text x="' + (ox + 40) + '" y="72" text-anchor="middle" font-size="10" fill="#334155">корм</text>';
    // размеры разреза
    s += '<line x1="' + (ox + 20) + '" y1="36" x2="' + (ox + 84) + '" y2="36" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="' + (ox + 20) + '" y1="30" x2="' + (ox + 20) + '" y2="42" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="' + (ox + 84) + '" y1="30" x2="' + (ox + 84) + '" y2="42" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="' + (ox + 52) + '" y="28" text-anchor="middle" font-size="11" fill="#0f766e">100</text>';
    s += '<line x1="' + (ox + 106) + '" y1="60" x2="' + (ox + 106) + '" y2="150" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="' + (ox + 100) + '" y1="60" x2="' + (ox + 112) + '" y2="60" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<line x1="' + (ox + 100) + '" y1="150" x2="' + (ox + 112) + '" y2="150" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="' + (ox + 116) + '" y="110" font-size="12" fill="#0f766e" transform="rotate(90 ' + (ox + 116) + ' 110)">90</text>';
    s += '<text x="' + (ox + 65) + '" y="34" text-anchor="middle" font-size="12" fill="#334155">Разрез А-А</text>';
    s += '</g>';
    s += '</svg>';
    return s;
  },

  /* ---- Эскиз развивающей пирамиды с размерами ---- */
  pyramidToy: function () {
    var s = '<svg viewBox="0 0 240 240" width="100%" role="img" aria-label="Эскиз развивающей пирамиды-каталки">';
    // ось-стержень
    s += '<line x1="120" y1="34" x2="120" y2="186" stroke="#334155" stroke-width="3"/>';
    // кольца: 5 штук разных размеров и цветов
    var rings = [[60, 54, '#f59e0b'], [48, 78, '#38bdf8'], [36, 102, '#f97316'], [26, 126, '#34d399'], [18, 150, '#a78bfa']];
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i];
      var w = r[0] * 2 + 8;
      var x = 120 - w / 2;
      var y = r[1];
      var h = 20;
      s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="' + r[2] + '" stroke="#1e293b" stroke-width="1.2"/>';
      s += '<ellipse cx="120" cy="' + (y - 3) + '" rx="' + (w / 2) + '" ry="5" fill="#fff" opacity="0.35"/>';
    }
    // основание-каталка
    s += '<rect x="78" y="180" width="84" height="14" rx="3" fill="#d8c9a8" stroke="#1e293b" stroke-width="1.4"/>';
    // колёса
    s += '<circle cx="92" cy="206" r="11" fill="#334155"/><circle cx="92" cy="206" r="4" fill="#e2e8f0"/>';
    s += '<circle cx="148" cy="206" r="11" fill="#334155"/><circle cx="148" cy="206" r="4" fill="#e2e8f0"/>';
    // навершие-шарик
    s += '<circle cx="120" cy="25" r="9" fill="#fbbf24" stroke="#1e293b" stroke-width="1.2"/>';
    // размеры
    s += '<line x1="78" y1="228" x2="162" y2="228" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="120" y="214" text-anchor="middle" font-size="11" fill="#0f766e">Ø 84</text>';
    s += '<line x1="176" y1="34" x2="176" y2="186" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="190" y="115" font-size="11" fill="#0f766e" transform="rotate(90 190 115)">h = 152</text>';
    s += '<text x="120" y="20" text-anchor="middle" font-size="11" fill="#334155">Фиксатор</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Чертёж садового стола (столешница + ножки, вид спереди) ---- */
  tableDraft: function () {
    var s = '<svg viewBox="0 0 420 240" width="100%" role="img" aria-label="Чертёж садового стола с размерами">';
    // столешница
    s += '<rect x="60" y="46" width="300" height="18" rx="2" fill="#e3d5ba" stroke="#1e293b" stroke-width="1.8"/>';
    // доски столешницы (шпунт)
    s += '<line x1="160" y1="46" x2="160" y2="64" stroke="#b7a47f" stroke-width="1"/>';
    s += '<line x1="260" y1="46" x2="260" y2="64" stroke="#b7a47f" stroke-width="1"/>';
    // царги
    s += '<rect x="70" y="78" width="280" height="10" fill="#cdbb96" stroke="#1e293b" stroke-width="1.4"/>';
    // ножки (с подкосом)
    s += '<path d="M78 88 L66 210 H94 Z" fill="#d8c9a8" stroke="#1e293b" stroke-width="1.4"/>';
    s += '<path d="M342 88 L354 210 H326 Z" fill="#d8c9a8" stroke="#1e293b" stroke-width="1.4"/>';
    // подкосы
    s += '<line x1="80" y1="150" x2="210" y2="96" stroke="#a16207" stroke-width="2"/>';
    s += '<line x1="340" y1="150" x2="250" y2="96" stroke="#a16207" stroke-width="2"/>';
    // полка
    s += '<rect x="96" y="150" width="228" height="8" fill="#cdbb96" stroke="#1e293b" stroke-width="1.2"/>';
    // размеры
    s += '<line x1="60" y1="228" x2="360" y2="228" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="210" y="238" text-anchor="middle" font-size="12" fill="#0f766e">1200</text>';
    s += '<line x1="376" y1="46" x2="376" y2="210" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="392" y="132" font-size="12" fill="#0f766e" transform="rotate(90 392 132)">750</text>';
    s += '<text x="210" y="30" text-anchor="middle" font-size="12" fill="#334155">Вид спереди (пропорции условны)</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Чертёж колотушки (корпус + ручка) с размерами ---- */
  clapperDraft: function () {
    var s = '<svg viewBox="0 0 340 220" width="100%" role="img" aria-label="Чертёж колотушки из дерева с размерами">';
    // корпус (шайба-диск, вид сбоку слева)
    s += '<ellipse cx="70" cy="120" rx="58" ry="62" fill="#e3d5ba" stroke="#1e293b" stroke-width="1.8"/>';
    // текстура древесины
    s += '<ellipse cx="70" cy="120" rx="38" ry="42" fill="none" stroke="#b7a47f" stroke-width="1"/>';
    s += '<ellipse cx="70" cy="120" rx="18" ry="22" fill="none" stroke="#b7a47f" stroke-width="1"/>';
    // ось
    s += '<circle cx="70" cy="120" r="5" fill="#334155"/>';
    // ручка
    s += '<rect x="105" y="86" width="180" height="24" rx="6" fill="#d8c9a8" stroke="#1e293b" stroke-width="1.6"/>';
    // утолщение ручки у корпуса
    s += '<rect x="105" y="82" width="26" height="32" rx="4" fill="#c9b890" stroke="#1e293b" stroke-width="1.6"/>';
    // размеры
    s += '<line x1="150" y1="78" x2="150" y2="96" stroke="#0f766e" stroke-width="1"/>';
    s += '<text x="150" y="70" text-anchor="middle" font-size="11" fill="#0f766e">Ø 26</text>';
    s += '<line x1="105" y1="196" x2="285" y2="196" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="195" y="210" text-anchor="middle" font-size="12" fill="#0f766e">300</text>';
    s += '<line x1="300" y1="86" x2="300" y2="150" stroke="#0f766e" stroke-width="1"/>';
    s += '<text x="310" y="122" font-size="11" fill="#0f766e" transform="rotate(90 310 122)">Ø 120</text>';
    s += '<text x="195" y="40" text-anchor="middle" font-size="12" fill="#334155">Колотушка (сбоку)</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Эскиз мольберта для выставки ---- */
  easelDraft: function () {
    var s = '<svg viewBox="0 0 240 260" width="100%" role="img" aria-label="Эскиз мольберта-треноги для выставки">';
    // задняя опора
    s += '<line x1="120" y1="52" x2="180" y2="232" stroke="#8b6f47" stroke-width="7" stroke-linecap="round"/>';
    // передние ножки
    s += '<line x1="120" y1="52" x2="66" y2="232" stroke="#a98d5e" stroke-width="7" stroke-linecap="round"/>';
    s += '<line x1="120" y1="52" x2="196" y2="232" stroke="#a98d5e" stroke-width="7" stroke-linecap="round"/>';
    // полка для картины
    s += '<rect x="80" y="96" width="80" height="12" rx="2" fill="#c9b890" stroke="#1e293b" stroke-width="1.4"/>';
    // рисунок-картина на мольберте
    s += '<rect x="92" y="40" width="56" height="54" fill="#fef3c7" stroke="#1e293b" stroke-width="1.4"/>';
    s += '<circle cx="116" cy="64" r="9" fill="#f97316" opacity="0.8"/>';
    s += '<path d="M96 88 L112 72 L124 84 L136 70 L146 88" fill="none" stroke="#0f766e" stroke-width="2"/>';
    // прижим
    s += '<rect x="92" y="36" width="56" height="5" fill="#8b6f47"/>';
    // размеры
    s += '<line x1="24" y1="52" x2="24" y2="232" stroke="#0f766e" stroke-width="1.2"/>';
    s += '<text x="16" y="146" font-size="11" fill="#0f766e" transform="rotate(-90 16 146)">h = 180</text>';
    s += '<text x="106" y="120" text-anchor="middle" font-size="11" fill="#334155">полка</text>';
    s += '<text x="120" y="252" text-anchor="middle" font-size="11" fill="#334155">Тренога</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Кейс: схема робота-манипулятора (для кейс-задания) ---- */
  robotArm: function () {
    var s = '<svg viewBox="0 0 300 180" width="100%" role="img" aria-label="Схема робота-манипулятора с зонами захвата">';
    // основание
    s += '<rect x="60" y="140" width="70" height="18" rx="3" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.6"/>';
    // колонна
    s += '<rect x="86" y="90" width="18" height="52" fill="#94a3b8" stroke="#1e293b" stroke-width="1.4"/>';
    // плечо
    s += '<line x1="95" y1="92" x2="170" y2="58" stroke="#334155" stroke-width="8" stroke-linecap="round"/>';
    // предплечье
    s += '<line x1="170" y1="58" x2="232" y2="92" stroke="#475569" stroke-width="7" stroke-linecap="round"/>';
    // шарниры
    s += '<circle cx="95" cy="92" r="6" fill="#f59e0b" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<circle cx="170" cy="58" r="6" fill="#f59e0b" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<circle cx="232" cy="92" r="6" fill="#f59e0b" stroke="#1e293b" stroke-width="1.2"/>';
    // схват
    s += '<path d="M232 86 L252 78 L252 94 L232 100 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2"/>';
    // груз
    s += '<rect x="250" y="80" width="26" height="20" rx="2" fill="#fda4af" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<text x="263" y="94" text-anchor="middle" font-size="10" fill="#334155">Г</text>';
    // зоны / траектория
    s += '<path d="M170 58 Q 218 20 252 40" fill="none" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="5 4" marker-end="url(#armArrow)"/>';
    s += '<defs><marker id="armArrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">' +
      '<path d="M0 0 L7 4 L0 8 Z" fill="#0f766e"/></marker></defs>';
    s += '<text x="208" y="38" text-anchor="middle" font-size="10" fill="#0f766e">зона подачи</text>';
    s += '<text x="96" y="78" text-anchor="middle" font-size="10" fill="#334155">шарнир 1</text>';
    s += '<text x="170" y="44" text-anchor="middle" font-size="10" fill="#334155">шарнир 2</text>';
    s += '<text x="66" y="152" font-size="10" fill="#334155">основание</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Механические передачи (как в задании 10 РЭ-2024): 4 схемы ---- */
  mechDrive: function () {
    function beltDrive(cx) {
      var s = '<g transform="translate(' + cx + ',0)">';
      s += '<circle cx="34" cy="46" r="16" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.8"/>';
      s += '<circle cx="34" cy="46" r="5" fill="none" stroke="#94a3b8" stroke-width="1.2"/>';
      s += '<circle cx="88" cy="46" r="10" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.8"/>';
      s += '<circle cx="88" cy="46" r="3.5" fill="none" stroke="#94a3b8" stroke-width="1"/>';
      s += '<path d="M34 30 L88 37 M34 62 L88 55" stroke="#b45309" stroke-width="3.4" stroke-linecap="round"/>';
      s += '<text x="61" y="46" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">1</text>';
      s += '</g>';
      return s;
    }
    function chainDrive(cx) {
      var s = '<g transform="translate(' + cx + ',0)">';
      s += '<circle cx="34" cy="46" r="16" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.8"/>';
      s += '<circle cx="34" cy="46" r="5" fill="none" stroke="#94a3b8" stroke-width="1.2"/>';
      s += '<circle cx="88" cy="46" r="10" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.8"/>';
      s += '<circle cx="88" cy="46" r="3.5" fill="none" stroke="#94a3b8" stroke-width="1"/>';
      s += '<path d="M34 30 L88 37 M34 62 L88 55" stroke="#334155" stroke-width="3" stroke-dasharray="6 3" stroke-linecap="round"/>';
      s += '<text x="61" y="46" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">2</text>';
      s += '</g>';
      return s;
    }
    function gearDrive(cx) {
      function gear(x, y, r, teeth, f) {
        var step = 2 * Math.PI / teeth, p = '';
        for (var i = 0; i < teeth; i++) {
          var a1 = i * step, a2 = a1 + step * 0.3, a3 = a1 + step * 0.5;
          p += 'M' + (x + r * Math.cos(a1)).toFixed(1) + ' ' + (y + r * Math.sin(a1)).toFixed(1) +
            ' L' + (x + (r + 3) * Math.cos(a2)).toFixed(1) + ' ' + (y + (r + 3) * Math.sin(a2)).toFixed(1) +
            ' L' + (x + r * Math.cos(a3)).toFixed(1) + ' ' + (y + r * Math.sin(a3)).toFixed(1) + ' ';
        }
        return '<path d="' + p + 'Z" fill="' + f + '" stroke="#1e293b" stroke-width="1.4"/>' +
          '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.45) + '" fill="#fff" stroke="#1e293b" stroke-width="1"/>';
      }
      var s = '<g transform="translate(' + cx + ',0)">';
      s += gear(44, 46, 17, 12, '#eef2ff');
      s += gear(78, 46, 11, 8, '#e0f2fe');
      s += '<text x="61" y="46" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">3</text>';
      s += '</g>';
      return s;
    }
    function screwDrive(cx) {
      var s = '<g transform="translate(' + cx + ',0)">';
      s += '<rect x="18" y="30" width="60" height="10" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>';
      s += '<path d="M18 40 L78 52 L78 62 L18 50 Z" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.5"/>';
      s += '<path d="M18 32 v18 M28 36 v18 M38 40 v18 M48 44 v18 M58 48 v18 M68 52 v18" stroke="#94a3b8" stroke-width="0.9"/>';
      s += '<text x="48" y="46" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">4</text>';
      s += '</g>';
      return s;
    }
    return '<svg viewBox="0 0 470 74" width="100%" role="img" aria-label="Механические передачи: схемы 1-4">' +
      beltDrive(6) + chainDrive(130) + gearDrive(240) + screwDrive(352) +
      '</svg>';
  },

  /* ---- Типы беспилотных авиационных систем (задание 17, РЭ-2024 9 кл.) ---- */
  uavTypes: function () {
    function draw(label, cx, cy, kind) {
      var s = '<g transform="translate(' + cx + ',' + cy + ')">';
      s += '<text x="0" y="52" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">' + label + '</text>';
      if (kind === 'plane') {
        s += '<path d="M-20 -2 Q0 -10 20 -2 L14 2 L8 -1 L0 4 L-8 -1 L-14 2 Z" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.4"/>';
        s += '<path d="M-8 -1 L-20 -8 L-14 -2 M8 -1 L20 -8 L14 -2 M0 4 L0 12" stroke="#1e293b" stroke-width="1.4" fill="none"/>';
      } else if (kind === 'multi') {
        s += '<line x1="0" y1="-18" x2="0" y2="10" stroke="#1e293b" stroke-width="2"/>';
        for (var k = 0; k < 4; k++) {
          var a = k * Math.PI / 2 + Math.PI / 4;
          var x1 = 16 * Math.cos(a), y1 = -16 * Math.sin(a);
          var x2 = 26 * Math.cos(a), y2 = -26 * Math.sin(a);
          s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#1e293b" stroke-width="2.2"/>';
          s += '<circle cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="4.5" fill="#86efac" stroke="#1e293b" stroke-width="1.2"/>';
        }
        s += '<ellipse cx="0" cy="-2" rx="9" ry="13" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.2"/>';
      } else if (kind === 'balloon') {
        s += '<ellipse cx="0" cy="-10" rx="20" ry="26" fill="#fef3c7" stroke="#1e293b" stroke-width="1.4"/>';
        s += '<path d="M0 16 L-7 30 M0 16 L7 30 M-7 30 h14" stroke="#1e293b" stroke-width="1.3" fill="none"/>';
      } else if (kind === 'heli') {
        s += '<line x1="-22" y1="-14" x2="22" y2="-14" stroke="#1e293b" stroke-width="2.6"/>';
        s += '<line x1="0" y1="-14" x2="0" y2="18" stroke="#1e293b" stroke-width="1.8"/>';
        s += '<ellipse cx="0" cy="10" rx="7" ry="12" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.3"/>';
        s += '<rect x="-3" y="22" width="6" height="11" fill="#94a3b8" stroke="#1e293b" stroke-width="1"/>';
        s += '<path d="M-10 26 L10 26 M-8 30 L8 30" stroke="#1e293b" stroke-width="1" fill="none"/>';
      } else if (kind === 'tilt') {
        s += '<path d="M-20 -2 Q0 -10 20 -2 L14 2 L8 -1 L0 4 L-8 -1 L-14 2 Z" fill="#e0f2fe" stroke="#1e293b" stroke-width="1.4"/>';
        s += '<line x1="0" y1="4" x2="0" y2="12" stroke="#1e293b" stroke-width="1.4"/>';
        s += '<circle cx="-20" cy="-2" r="3.5" fill="#86efac" stroke="#1e293b" stroke-width="1"/>';
        s += '<circle cx="20" cy="-2" r="3.5" fill="#86efac" stroke="#1e293b" stroke-width="1"/>';
        s += '<path d="M0 12 L-6 18 M0 12 L6 18" stroke="#1e293b" stroke-width="1.3"/>';
      }
      s += '</g>';
      return s;
    }
    return '<svg viewBox="0 0 560 66" width="100%" role="img" aria-label="Типы беспилотных авиационных систем">' +
      draw('а', 56, 8, 'balloon') +
      draw('б', 168, 8, 'plane') +
      draw('в', 282, 10, 'multi') +
      draw('г', 396, 8, 'heli') +
      draw('д', 508, 8, 'tilt') +
      '</svg>';
  },

  /* ---- CNC-лазер: движение по окружности (задание 22, РЭ-2025 11 кл.) ---- */
  cncCircle: function () {
    var s = '<svg viewBox="0 0 280 210" width="100%" role="img" aria-label="Координатная плоскость XY: движение лазерной головки по окружности">';
    // оси
    s += '<line x1="60" y1="150" x2="245" y2="150" stroke="#94a3b8" stroke-width="1.2"/><text x="248" y="154" font-size="11" fill="#64748b">X</text>';
    s += '<line x1="140" y1="190" x2="140" y2="16" stroke="#94a3b8" stroke-width="1.2"/><text x="144" y="18" font-size="11" fill="#64748b">Y</text>';
    s += '<text x="142" y="186" font-size="10" fill="#64748b">0</text>';
    // сетка 5 ед = 40 px
    for (var gx = 60; gx <= 240; gx += 40) s += '<line x1="' + gx + '" y1="18" x2="' + gx + '" y2="186" stroke="#e2e8f0" stroke-width="0.7"/>';
    for (var gy = 130; gy >= 20; gy -= 40) s += '<line x1="64" y1="' + gy + '" x2="240" y2="' + gy + '" stroke="#e2e8f0" stroke-width="0.7"/>';
    // окружность: радиус 5 ед = 40 px, центр (5;5) -> (180;110)
    s += '<circle cx="180" cy="110" r="40" fill="none" stroke="#0f766e" stroke-width="2" stroke-dasharray="7 4"/>';
    // старт (5;0) -> (140;150)
    s += '<circle cx="140" cy="150" r="4.5" fill="#e11d48"/><text x="106" y="170" font-size="10" fill="#e11d48">старт (5;0)</text>';
    // центр (5;5) и точки на окружности
    s += '<circle cx="180" cy="110" r="3" fill="#334155"/><text x="186" y="102" font-size="10" fill="#334155">центр (5;5)</text>';
    s += '<circle cx="220" cy="110" r="4" fill="#0f766e"/><text x="222" y="102" font-size="10" fill="#0f766e">(10;5)</text>';
    s += '<circle cx="180" cy="70" r="4" fill="#0f766e"/><text x="186" y="62" font-size="10" fill="#0f766e">(5;10)</text>';
    s += '<circle cx="140" cy="110" r="3" fill="#94a3b8"/><text x="118" y="110" font-size="10" fill="#64748b">(0;5)</text>';
    // стрелка направления
    s += '<path d="M220 108 A 40 40 0 0 1 218 98" fill="none" stroke="#0f766e" stroke-width="1.8" marker-end="url(#cncArr)"/>';
    s += '<defs><marker id="cncArr" markerWidth="8" markerHeight="8" refX="5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="#0f766e"/></marker></defs>';
    s += '<text x="140" y="206" text-anchor="middle" font-size="11" fill="#334155">Движение лазера по окружности</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Схема умного уличного освещения (задание 23, РЭ-2025 11 кл.) ---- */
  smartLight: function () {
    var s = '<svg viewBox="0 0 320 176" width="100%" role="img" aria-label="Схема умного уличного освещения: фоторезистор, УЗ-датчик, контроллер, прожектор">';
    // фоторезистор
    s += '<g transform="translate(26,38)">';
    s += '<rect x="0" y="0" width="58" height="36" rx="6" fill="#eef2ff" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<text x="29" y="17" text-anchor="middle" font-size="10" fill="#334155">фоторезистор</text>';
    s += '<text x="29" y="30" text-anchor="middle" font-size="9" fill="#64748b">освещённость</text>';
    s += '</g>';
    // ультразвуковой датчик
    s += '<g transform="translate(236,38)">';
    s += '<rect x="0" y="0" width="58" height="36" rx="6" fill="#eef2ff" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<circle cx="14" cy="15" r="6" fill="#1e293b"/><circle cx="44" cy="15" r="6" fill="#1e293b"/>';
    s += '<text x="29" y="31" text-anchor="middle" font-size="9" fill="#334155">УЗ-датчик</text>';
    s += '<text x="29" y="8" text-anchor="middle" font-size="9" fill="#64748b">движение</text>';
    s += '</g>';
    // контроллер
    s += '<g transform="translate(120,30)">';
    s += '<rect x="0" y="0" width="60" height="52" rx="8" fill="#fef3c7" stroke="#1e293b" stroke-width="1.6"/>';
    s += '<text x="30" y="20" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">контроллер</text>';
    s += '<text x="30" y="34" text-anchor="middle" font-size="9" fill="#64748b">Arduino</text>';
    s += '<rect x="10" y="40" width="40" height="8" rx="3" fill="#86efac" stroke="#1e293b" stroke-width="1"/>';
    s += '<text x="30" y="47" text-anchor="middle" font-size="8" fill="#334155">реле</text>';
    s += '</g>';
    // прожектор
    s += '<g transform="translate(148,114)">';
    s += '<path d="M0 0 L38 0 L34 14 L4 14 Z" fill="#fbbf24" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<path d="M38 7 h20" stroke="#94a3b8" stroke-width="7"/>';
    s += '<text x="19" y="32" text-anchor="middle" font-size="10" fill="#334155">прожектор</text>';
    s += '<text x="19" y="45" text-anchor="middle" font-size="9" fill="#64748b">80 Вт · 220 В</text>';
    s += '</g>';
    // линии связи
    s += '<path d="M84 56 L118 52" stroke="#334155" stroke-width="1.6"/><text x="92" y="48" font-size="9" fill="#64748b">сигнал</text>';
    s += '<path d="M236 52 L182 48" stroke="#334155" stroke-width="1.6"/>';
    s += '<path d="M150 82 L162 110" stroke="#e11d48" stroke-width="1.8"/>';
    s += '<text x="140" y="100" font-size="9" fill="#e11d48">управление</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Крепёжные элементы (задание 25, РЭ-2025 11 кл.): шайба, шплинт, винт, шуруп ---- */
  fasteners: function () {
    function draw(label, cx, idx) {
      var s = '<g transform="translate(' + cx + ',8)">';
      s += '<text x="50" y="86" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">' + label + '</text>';
      if (idx === 0) { // пружинная шайба (разрез)
        s += '<path d="M20 40 L80 40 L74 32 L26 32 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>';
        s += '<path d="M26 32 L32 24 L68 24 L74 32" fill="none" stroke="#1e293b" stroke-width="1.4"/>';
        s += '<line x1="50" y1="18" x2="50" y2="40" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="5 4"/>';
      } else if (idx === 1) { // разводной шплинт
        s += '<line x1="50" y1="14" x2="50" y2="44" stroke="#1e293b" stroke-width="2.4"/>';
        s += '<circle cx="50" cy="14" r="5.5" fill="none" stroke="#1e293b" stroke-width="2"/>';
        s += '<path d="M50 44 Q34 56 38 66 M50 44 Q66 56 62 66" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>';
      } else if (idx === 2) { // винт
        s += '<rect x="30" y="10" width="40" height="9" rx="2.5" fill="#94a3b8" stroke="#1e293b" stroke-width="1.5"/>';
        s += '<path d="M34 19 v17 M42 19 v17 M50 19 v17 M58 19 v17 M66 19 v17" stroke="#1e293b" stroke-width="1.3"/>';
        s += '<path d="M30 36 L70 36 L70 46 L30 46 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.3"/>';
      } else { // шуруп
        s += '<rect x="30" y="10" width="40" height="9" rx="2.5" fill="#94a3b8" stroke="#1e293b" stroke-width="1.5"/>';
        s += '<path d="M30 19 L70 26 M30 26 L70 33 M30 33 L70 40 M30 40 L70 47 M30 47 L70 54" stroke="#1e293b" stroke-width="1.5"/>';
        s += '<path d="M50 54 L44 62 L56 62 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2"/>';
      }
      s += '</g>';
      return s;
    }
    return '<svg viewBox="0 0 430 96" width="100%" role="img" aria-label="Крепёжные элементы: пружинная шайба, разводной шплинт, винт, шуруп">' +
      draw('1', 5, 0) + draw('2', 115, 1) + draw('3', 225, 2) + draw('4', 335, 3) +
      '</svg>';
  },

  /* ---- Фреза червячная (задание 12, РЭ-2024 9 кл.) ---- */
  wormCutter: function () {
    var s = '<svg viewBox="0 0 360 110" width="100%" role="img" aria-label="Червячная фреза по ГОСТ 9324-80">';
    s += '<rect x="40" y="34" width="240" height="30" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.8"/>';
    for (var k = 0; k < 18; k++) {
      var x = 44 + k * 13;
      s += '<path d="M' + x + ' 34 L' + (x + 6) + ' 64 M' + (x + 6) + ' 34 L' + (x + 12) + ' 64" stroke="#475569" stroke-width="1.5"/>';
    }
    s += '<line x1="20" y1="49" x2="330" y2="49" stroke="#1e293b" stroke-width="2"/>';
    s += '<rect x="20" y="44" width="12" height="10" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<rect x="288" y="44" width="12" height="10" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<path d="M300 34 L330 22 M300 64 L330 76" stroke="#1e293b" stroke-width="2"/>';
    s += '<rect x="328" y="20" width="22" height="58" fill="#94a3b8" stroke="#1e293b" stroke-width="1.6"/>';
    s += '<text x="160" y="90" text-anchor="middle" font-size="11" fill="#334155">Инструмент для нарезания зубчатых колёс</text>';
    s += '</svg>';
    return s;
  },

  /* ---- Игрушка на планках «Гуси» (РЭ-2024, 9 кл., творческое) ---- */
  geeseToy: function () {
    var s = '<svg viewBox="0 0 360 190" width="100%" role="img" aria-label="Игрушка на планках «Гуси»: вариант образца изделия">';
    s += '<rect x="70" y="140" width="220" height="12" rx="3" fill="#cdbb96" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<rect x="100" y="96" width="160" height="10" rx="3" fill="#d8c9a8" stroke="#1e293b" stroke-width="1.4"/>';
    s += '<line x1="130" y1="96" x2="124" y2="72" stroke="#8b6f47" stroke-width="4" stroke-linecap="round"/>';
    s += '<line x1="230" y1="96" x2="236" y2="72" stroke="#8b6f47" stroke-width="4" stroke-linecap="round"/>';
    // гусёнок 1
    s += '<g transform="translate(102,44)">';
    s += '<path d="M6 20 Q0 6 10 2 Q24 -2 28 10 Q30 14 26 20 Z" fill="#f3f4f6" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<path d="M26 10 L36 8 L30 14 Z" fill="#fbbf24" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<circle cx="13" cy="7" r="1.6" fill="#1e293b"/>';
    s += '<path d="M22 20 L26 28 L19 28 Z" fill="#f3f4f6" stroke="#1e293b" stroke-width="1.1"/>';
    s += '</g>';
    // гусёнок 2 (клюв в другую сторону)
    s += '<g transform="scale(-1,1) translate(-258,44)">';
    s += '<path d="M6 20 Q0 6 10 2 Q24 -2 28 10 Q30 14 26 20 Z" fill="#f3f4f6" stroke="#1e293b" stroke-width="1.5"/>';
    s += '<path d="M26 10 L36 8 L30 14 Z" fill="#fbbf24" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<circle cx="13" cy="7" r="1.6" fill="#1e293b"/>';
    s += '<path d="M22 20 L26 28 L19 28 Z" fill="#f3f4f6" stroke="#1e293b" stroke-width="1.1"/>';
    s += '</g>';
    // кормушка
    s += '<rect x="158" y="126" width="44" height="8" rx="2" fill="#a16207" stroke="#1e293b" stroke-width="1.2"/>';
    s += '<text x="180" y="120" text-anchor="middle" font-size="10" fill="#334155">кормушка</text>';
    s += '<text x="180" y="62" text-anchor="middle" font-size="10" fill="#334155">фигурки гусей</text>';
    s += '<text x="180" y="176" text-anchor="middle" font-size="11" fill="#334155">Игрушка на планках «Гуси» · фанера S3, рейки 10×20</text>';
    s += '</svg>';
    return s;
  }
};