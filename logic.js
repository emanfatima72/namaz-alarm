/* logic.js — Honesty points, levels and streak math.
 * Pure helpers (no DOM/storage), unit-testable in Node.
 */
(function (global) {
  'use strict';

  var POINTS_NORMAL = 10; // completed in normal mode
  var POINTS_ANGRY = 20;  // completed after the angry re-ring

  function pointsForMode(angry) {
    return angry ? POINTS_ANGRY : POINTS_NORMAL;
  }

  // Levels: every 100 points is a level, with simple names
  var LEVELS = [
    { min: 0, name: 'Level 1 — Shuruaat' },
    { min: 100, name: 'Level 2 — Pabandi ki taraf' },
    { min: 250, name: 'Level 3 — Namaz ka paband' },
    { min: 500, name: 'Level 4 — Momin' },
    { min: 1000, name: 'Level 5 — Allah ka pasandeeda banda' }
  ];

  function levelForPoints(total) {
    var current = LEVELS[0];
    for (var i = 0; i < LEVELS.length; i++) {
      if (total >= LEVELS[i].min) current = LEVELS[i];
    }
    return current.name;
  }

  // Streak: consecutive days (ending today or yesterday) with >= 1 completion.
  // dateStrings: array of 'YYYY-MM-DD' (local) completion days, may repeat.
  function computeStreak(dateStrings, todayStr) {
    var days = {};
    dateStrings.forEach(function (d) { days[d] = true; });
    function prevDay(s) {
      var p = s.split('-');
      var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      dt.setDate(dt.getDate() - 1);
      var m = String(dt.getMonth() + 1).padStart(2, '0');
      var d = String(dt.getDate()).padStart(2, '0');
      return dt.getFullYear() + '-' + m + '-' + d;
    }
    var cursor = todayStr;
    if (!days[cursor]) cursor = prevDay(cursor); // streak can end yesterday and still count
    var streak = 0;
    while (days[cursor]) {
      streak += 1;
      cursor = prevDay(cursor);
    }
    return streak;
  }

  var MOTIVATION = [
    'MashAllah! Aap ne apne nafs ko hara diya — yahi asal jeet hai.',
    'Allah aap ki namaz qabool farmaye. Aaj ka din barkat wala ho!',
    'SubhanAllah! Jo Fajr mein uth jaye, us ke liye farishte dua karte hain.',
    'Bohat khoob! Har namaz aap ko Jannah ke qareeb le jati hai.',
    'Alhamdulillah! Aap ki imandari hi aap ki sab se bari taqat hai.',
    'Namaz momin ki miraj hai — aap ne aaj phir woh manzil pa li.',
    'Keep it up! Allah unhein pasand karta hai jo pabandi karte hain.'
  ];

  function motivationForIndex(i) {
    return MOTIVATION[Math.abs(i) % MOTIVATION.length];
  }

  /* ================= Period Mode (pure date/window logic) =================
   * period = { enabled: bool, start: 'YYYY-MM-DD', durationDays: number }
   * Active window: [start, start + durationDays - 1], both days included,
   * and ONLY while the toggle is ON.
   */
  function toStr(d) {
    if (typeof d === 'string') return d;
    var dt = (d instanceof Date) ? d : new Date(d);
    var m = String(dt.getMonth() + 1).padStart(2, '0');
    var day = String(dt.getDate()).padStart(2, '0');
    return dt.getFullYear() + '-' + m + '-' + day;
  }
  function parseStr(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function addDaysStr(s, n) {
    var dt = parseStr(s);
    dt.setDate(dt.getDate() + n);
    return toStr(dt);
  }
  function validPeriod(period) {
    return !!(period && period.start && !isNaN(parseStr(period.start).getTime()));
  }
  function periodDuration(period) {
    var n = Math.round(Number(period && period.durationDays));
    if (!isFinite(n) || n < 1) n = 1;
    return n;
  }
  // Last active day ('YYYY-MM-DD') or null when no valid period is set.
  function periodEndStr(period) {
    if (!validPeriod(period)) return null;
    return addDaysStr(period.start, periodDuration(period) - 1);
  }
  function isPeriodActive(period, date) {
    if (!period || !period.enabled) return false;
    if (!validPeriod(period)) return false;
    var s = toStr(date);
    return s >= period.start && s <= periodEndStr(period);
  }
  // Days left INCLUDING the given day; 0 when not active on that day.
  function periodDaysRemaining(period, date) {
    if (!isPeriodActive(period, date)) return 0;
    var s = toStr(date);
    var diffMs = parseStr(periodEndStr(period)).getTime() - parseStr(s).getTime();
    return Math.round(diffMs / 86400000) + 1;
  }
  function periodStatus(period, date) {
    var s = toStr(date);
    var end = periodEndStr(period);
    var active = isPeriodActive(period, date);
    return {
      active: active,
      expired: !!(period && period.enabled && end && s > end),
      endStr: end,
      daysRemaining: active ? periodDaysRemaining(period, date) : 0
    };
  }
  // The scheduler's one decision: 'zikr' (no alarm) or 'ring' (normal alarm).
  function alarmDecision(period, date) {
    return isPeriodActive(period, date) ? 'zikr' : 'ring';
  }

  var ZIKR = [
    'SubhanAllah — 100 martaba',
    'Astaghfirullah — 100 martaba',
    'Durood Sharif parhein',
    'La ilaha illallah — kasrat se parhein',
    'SubhanAllahi wa bihamdihi — 100 martaba',
    'Ayat-ul-Kursi parhein ya sunein',
    "Allahumma inni as'aluka 'ilman nafi'an, wa rizqan tayyiban, wa 'amalan mutaqabbalan",
    'Alhamdulillah — 100 martaba',
    'La hawla wa la quwwata illa billah'
  ];
  function zikrForIndex(i) {
    return ZIKR[Math.abs(i) % ZIKR.length];
  }

  var PERIOD_TIPS = [
    'Apne jism ko garam rakhein — mozay pehnein, thandi hawa se bachein.',
    'Garam mashroobat lein — garam chai, soup, ya haldi wala doodh.',
    'Cramps ke liye garam pani ki bottle (hot water bottle) ya heating pad pait par rakhein.',
    'Iron wali ghiza khayein — khajoor, palak, gosht, channay — taake khoon ki kami na ho.',
    'Aaram karein, aur halki walk ya stretching bhi faida deti hai.',
    'Garam pani se ghusl/nehaana sukoon deta hai.',
    'Thandi cheezein aur bhari wazan uthane se parhez karein.',
    'Garam pani peeti rahein — pani ki kami na hone dein.'
  ];
  function tipForIndex(i) {
    return PERIOD_TIPS[Math.abs(i) % PERIOD_TIPS.length];
  }

  var api = {
    POINTS_NORMAL: POINTS_NORMAL,
    POINTS_ANGRY: POINTS_ANGRY,
    pointsForMode: pointsForMode,
    levelForPoints: levelForPoints,
    computeStreak: computeStreak,
    MOTIVATION: MOTIVATION,
    motivationForIndex: motivationForIndex,
    periodEndStr: periodEndStr,
    isPeriodActive: isPeriodActive,
    periodDaysRemaining: periodDaysRemaining,
    periodStatus: periodStatus,
    alarmDecision: alarmDecision,
    ZIKR: ZIKR,
    zikrForIndex: zikrForIndex,
    PERIOD_TIPS: PERIOD_TIPS,
    tipForIndex: tipForIndex
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.NamazLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
