/* app.js — Namaz Alarm PWA. Fully offline: no network calls anywhere in this file.
 * State machine:
 *   ringing(normal) --JayeNamaz photo verified--> completed (points)
 *   ringing(normal) --wazu swipe--> re-ring in exactly 3 minutes in ANGRY mode
 *   ringing(angry)  --JayeNamaz photo verified--> completed (more points)  [only exit]
 */
'use strict';

/* ================= Defaults ================= */
var PRAYERS = [
  { name: 'Fajr', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v8"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/><path d="M2 22h20"/><path d="M4.93 10.93l1.41 1.41"/><path d="M19.07 10.93l-1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/></svg>', def: '05:30' },
  { name: 'Dhuhr', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>', def: '12:15' },
  { name: 'Asr', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 22H7a5 5 0 1 1 4.9-6h1.1a5 5 0 0 1 0 10Z" transform="translate(0,-3) scale(0.95)"/><path d="M15 3v2"/><path d="M19 5l1.5-1.5" opacity="0"/></svg>', def: '15:30' },
  { name: 'Maghrib', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 10V2"/><path d="m8 6 4 4 4-4"/><path d="M16 18a4 4 0 0 0-8 0"/><path d="M2 22h20"/><path d="M4.93 10.93l1.41 1.41"/><path d="M19.07 10.93l-1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/></svg>', def: '17:10' },
  { name: 'Isha', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>', def: '18:45' }
];
var TAHAAJUD_DEF_TIME = '03:30';
var WAZU_RERING_MS = 3 * 60 * 1000; // exactly 3 minutes

/* ================= Storage ================= */
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full etc. */ }
}

function defaultSettings() {
  var times = {}, enabled = {};
  PRAYERS.forEach(function (p) { times[p.name] = p.def; enabled[p.name] = true; });
  return { times: times, enabled: enabled, tahajjud: { enabled: false, time: TAHAAJUD_DEF_TIME } };
}
var settings = Object.assign(defaultSettings(), loadJSON('na_settings', {}));
settings.times = Object.assign(defaultSettings().times, settings.times || {});
settings.enabled = Object.assign(defaultSettings().enabled, settings.enabled || {});
settings.tahajjud = Object.assign({ enabled: false, time: TAHAAJUD_DEF_TIME }, settings.tahajjud || {});

var completions = loadJSON('na_completions', []); // {prayer, ts, points, angry, photo}
var reference = loadJSON('na_reference', null);   // {photo, descriptor:{hist, stats}} or null
var rungLog = loadJSON('na_runglog', {});         // {"YYYY-MM-DD|Fajr": true}
var angryDue = loadJSON('na_angrydue', null);     // {prayer, dueTs} or null

/* Period Mode — persisted under its own clear key, plus a small history */
function defaultPeriod() { return { enabled: false, start: todayStr(), durationDays: 7, recordedEnd: null }; }
var period = Object.assign(defaultPeriod(), loadJSON('na_period', {}));
if (!period.start) period.start = todayStr();
var periodHistory = loadJSON('na_period_history', []); // {start, durationDays, endedOn}
var zikrLog = loadJSON('na_zikrlog', {});              // {"YYYY-MM-DD|Fajr": true}
function persistPeriod() { saveJSON('na_period', period); }

function persistSettings() { saveJSON('na_settings', settings); }

/* ================= Helpers ================= */
function $(id) { return document.getElementById(id); }
function todayStr(d) {
  d = d || new Date();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}
function hhmm(d) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function totalPoints() {
  return completions.reduce(function (s, c) { return s + (c.points || 0); }, 0);
}
function allPrayerEntries() {
  var list = PRAYERS.map(function (p) {
    return { name: p.name, icon: p.icon, time: settings.times[p.name], enabled: settings.enabled[p.name] };
  });
  list.push({ name: 'Tahajjud', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>', time: settings.tahajjud.time, enabled: settings.tahajjud.enabled });
  return list;
}

/* ================= Rendering ================= */
function renderHeader() {
  var pts = totalPoints();
  $('pointsTotal').textContent = pts;
  $('levelName').textContent = window.NamazLogic.levelForPoints(pts);
  var days = completions.map(function (c) { return todayStr(new Date(c.ts)); });
  $('streakCount').textContent = window.NamazLogic.computeStreak(days, todayStr());
}

function renderHome() {
  var list = $('prayerList');
  list.innerHTML = '';
  allPrayerEntries().forEach(function (p) {
    var card = document.createElement('div');
    card.className = 'prayer-card';
    card.innerHTML =
      '<span class="prayer-emoji">' + p.icon + '</span>' +
      '<span class="prayer-title">' + p.name + (p.name === 'Tahajjud' ? ' <span class="muted small">(optional)</span>' : '') + '</span>' +
      '<span class="prayer-time-display">' + p.time + '</span>' +
      '<label class="switch"><input type="checkbox" ' + (p.enabled ? 'checked' : '') + ' data-toggle="' + p.name + '"><span class="slider"></span></label>';
    list.appendChild(card);
  });
  list.querySelectorAll('[data-toggle]').forEach(function (el) {
    el.addEventListener('change', function () {
      var name = el.getAttribute('data-toggle');
      if (name === 'Tahajjud') settings.tahajjud.enabled = el.checked;
      else settings.enabled[name] = el.checked;
      persistSettings();
      renderHome(); renderNext();
      var tgl = $('tahajjudToggle'); if (tgl) tgl.checked = settings.tahajjud.enabled;
    });
  });
  renderNext();
}

function renderNext() {
  var now = new Date();
  var entries = allPrayerEntries().filter(function (p) { return p.enabled; });
  var upcoming = null;
  entries.forEach(function (p) {
    var parts = p.time.split(':');
    var t = new Date(now); t.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    if (t > now && (!upcoming || t < upcoming.when)) upcoming = { name: p.name, time: p.time, when: t };
  });
  if (!upcoming && entries.length) {
    var first = entries.slice().sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0];
    upcoming = { name: first.name, time: first.time, when: null };
  }
  $('nextPrayer').textContent = upcoming ? upcoming.name : 'Koi alarm ON nahi';
  $('nextTime').textContent = upcoming ? (upcoming.time + (upcoming.when ? '' : ' (kal)')) : 'Settings se koi namaz ON karein';
}

function renderSettings() {
  var list = $('settingsList');
  list.innerHTML = '';
  PRAYERS.forEach(function (p) {
    var card = document.createElement('div');
    card.className = 'setting-card';
    card.innerHTML =
      '<div class="setting-row"><span class="prayer-emoji">' + p.icon + '</span>' +
      '<span class="prayer-title">' + p.name + '</span>' +
      '<input type="time" value="' + settings.times[p.name] + '" data-time="' + p.name + '"></div>' +
      '<div class="muted small">Default (Lahore, sardiyan): ' + p.def + '</div>';
    list.appendChild(card);
  });
  list.querySelectorAll('[data-time]').forEach(function (el) {
    el.addEventListener('change', function () {
      if (el.value) {
        settings.times[el.getAttribute('data-time')] = el.value;
        persistSettings(); renderHome();
      }
    });
  });
  $('tahajjudToggle').checked = settings.tahajjud.enabled;
  $('tahajjudTime').value = settings.tahajjud.time;
  renderReference();
}

function renderReference() {
  if (reference && reference.photo) {
    $('referenceImg').src = reference.photo;
    $('referenceImg').hidden = false;
    $('referenceEmpty').hidden = true;
  } else {
    $('referenceImg').hidden = true;
    $('referenceEmpty').hidden = false;
  }
}

function renderHistory() {
  var list = $('historyList');
  list.innerHTML = '';
  var pts = totalPoints();
  var days = completions.map(function (c) { return todayStr(new Date(c.ts)); });
  var streak = window.NamazLogic.computeStreak(days, todayStr());
  $('pointsSummary').innerHTML =
    '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor" stroke="none"/></svg> Kul honesty points: <b>' + pts + '</b><br>' +
    '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg> ' + window.NamazLogic.levelForPoints(pts) + '<br>' +
    '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg> Streak: <b>' + streak + '</b> din (lagatar din jin mein kam az kam aik namaz complete hui)';
  $('historyEmpty').style.display = completions.length ? 'none' : 'block';
  completions.slice().reverse().forEach(function (c) {
    var d = new Date(c.ts);
    var card = document.createElement('div');
    card.className = 'history-card';
    card.innerHTML =
      (c.photo ? '<img src="' + c.photo + '" alt="JayeNamaz photo">' : '') +
      '<div class="history-meta"><b>' + c.prayer + '</b>' +
      (c.angry ? '<span class="angry-chip">Angry mode ke baad</span>' : '') +
      '<br>' + d.toLocaleDateString() + ' · ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) +
      '<br><span class="history-points">+' + c.points + ' honesty points</span></div>';
    list.appendChild(card);
  });
}

function renderAll() { renderHeader(); renderHome(); renderSettings(); renderHistory(); renderPeriod(); }

/* ================= Tabs ================= */
document.querySelectorAll('.tab').forEach(function (tab) {
  tab.addEventListener('click', function () {
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    tab.classList.add('active');
    $('view-' + tab.getAttribute('data-view')).classList.add('active');
  });
});

/* ================= Alarm engine ================= */
var ringState = null; // {prayer, angry}
var audio = new Audio();
audio.loop = true;

function playRingtone(angry) {
  audio.src = angry ? 'audio/kafir_kafir.mp3' : 'audio/islamic_alarm.mp3';
  audio.loop = true;
  var pr = audio.play();
  if (pr && pr.catch) pr.catch(function () { /* browser may need a prior tap; screen still shows */ });
}
function stopRingtone() { audio.pause(); audio.currentTime = 0; }

function startRinging(prayer, angry) {
  if (ringState) return;
  ringState = { prayer: prayer, angry: !!angry };
  $('ringingName').textContent = prayer;
  $('ringingClock').textContent = hhmm(new Date());
  $('ringingLabel').textContent = angry ? 'Wazu ka waqt khatam — ab Namaz parho!' : 'Namaz ka waqt ho gaya';
  $('ringingMsg').textContent = angry
    ? 'Alarm sirf JayeNamaz ki photo se band hoga.'
    : 'Uth jayein! ' + prayer + ' ki namaz ka waqt hai — namaz neend se behtar hai.';
  $('ringing').classList.toggle('angry', !!angry);
  $('normalControls').hidden = !!angry;
  $('angryControls').hidden = !angry;
  $('ringError').hidden = true;
  $('ringing').hidden = false;
  playRingtone(!!angry);
  // Best-effort notification (does not replace the in-app alarm)
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(prayer + ' ka waqt ho gaya!', { body: 'Namaz Alarm baj raha hai.' }); } catch (e) {}
  }
  // While ringing, the back button must not dismiss the alarm:
  try { history.pushState({ ringing: true }, ''); } catch (e) {}
}
window.addEventListener('popstate', function () {
  if (ringState) { try { history.pushState({ ringing: true }, ''); } catch (e) {} }
});

function stopRinging() {
  stopRingtone();
  ringState = null;
  $('ringing').hidden = true;
  $('ringing').classList.remove('angry');
}

/* ================= Period Mode ================= */
function expirePeriodIfEnded() {
  var st = window.NamazLogic.periodStatus(period, todayStr());
  if (st.expired) {
    if (period.recordedEnd !== st.endStr) {
      periodHistory.push({ start: period.start, durationDays: period.durationDays, endedOn: st.endStr });
      saveJSON('na_period_history', periodHistory);
      period.recordedEnd = st.endStr;
    }
    period.enabled = false; // auto-expire: normal alarms resume on their own
    persistPeriod();
    renderPeriod();
  }
  return st;
}

function renderPeriodBanner() {
  var st = window.NamazLogic.periodStatus(period, todayStr());
  var banner = $('periodBanner');
  if (st.active) {
    banner.textContent = 'Period Mode ON — alarms band hain, zikr reminders aayenge · ' +
      st.daysRemaining + ' din baqi (khatam: ' + st.endStr + ')';
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
  $('periodDot').hidden = !st.active;
}

function showZikrReminder(prayer) {
  // Rotate the zikr and tip by day-of-year + prayer, so har waqt naya zikr/tip aye.
  var now = new Date();
  var dayStart = new Date(now.getFullYear(), 0, 0);
  var dayOfYear = Math.floor((now - dayStart) / 86400000);
  var names = allPrayerEntries().map(function (p) { return p.name; });
  var idx = dayOfYear * 7 + Math.max(0, names.indexOf(prayer));
  var zikr = window.NamazLogic.zikrForIndex(idx);
  var tip = window.NamazLogic.tipForIndex(idx);
  $('zikrTitle').textContent = 'Zikr Reminder — ' + prayer + ' ka waqt';
  $('zikrText').textContent = zikr;
  $('zikrTip').textContent = 'Tip: ' + tip;
  $('zikrCard').hidden = false;
  // Best-effort phone notification (app khuli ho to card hi asal reminder hai)
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('Zikr Reminder — ' + prayer, { body: zikr + '\nTip: ' + tip, icon: 'icons/icon-192.png' }); } catch (e) {}
  }
}
$('zikrDismissBtn').addEventListener('click', function () { $('zikrCard').hidden = true; });

function renderPeriod() {
  $('periodToggle').checked = !!period.enabled;
  $('periodStart').value = period.start || todayStr();
  $('periodDuration').value = period.durationDays || 7;
  var st = window.NamazLogic.periodStatus(period, todayStr());
  var el = $('periodStatus');
  if (st.active) {
    el.textContent = 'Period Mode ON hai — alarms band hain, har namaz ke waqt zikr reminder aayega. ' +
      st.daysRemaining + ' din baqi (khatam: ' + st.endStr + ').';
  } else if (period.enabled && st.endStr && todayStr() < period.start) {
    el.textContent = 'Period Mode ON hai, lekin shuru ki tareekh (' + period.start + ') abhi aayi nahi — tab tak alarms aam tareeqay se bajenge.';
  } else if (period.enabled && st.expired) {
    el.textContent = 'Period khatam ho gaya hai — alarms wapas ON hain.';
  } else {
    el.textContent = 'Period Mode OFF hai — alarms aam tareeqay se bajte hain.';
  }
  var last = periodHistory[periodHistory.length - 1];
  $('periodLast').textContent = last
    ? 'Aakhri period: ' + last.start + ' se, ' + last.durationDays + ' din (' + last.endedOn + ' ko khatam).'
    : '';
  renderPeriodBanner();
}

$('periodBtn').addEventListener('click', function () {
  document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
  $('view-period').classList.add('active');
  renderPeriod();
});
$('periodToggle').addEventListener('change', function (e) {
  period.enabled = e.target.checked;
  period.recordedEnd = null;
  persistPeriod();
  // Period ON karte hi agar koi alarm baj raha ho to woh bhi ruk jaye
  if (window.NamazLogic.isPeriodActive(period, todayStr()) && ringState) stopRinging();
  renderPeriod();
});
$('periodStart').addEventListener('change', function (e) {
  if (e.target.value) { period.start = e.target.value; period.recordedEnd = null; persistPeriod(); renderPeriod(); }
});
$('periodDuration').addEventListener('change', function (e) {
  var n = Math.round(Number(e.target.value));
  if (isFinite(n) && n >= 1 && n <= 15) {
    period.durationDays = n; period.recordedEnd = null; persistPeriod(); renderPeriod();
  } else {
    e.target.value = period.durationDays; // invalid value wapas purani par
  }
});
$('testZikrBtn').addEventListener('click', function () {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(function () {});
  }
  showZikrReminder('Fajr');
  document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-view') === 'home'); });
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
  $('view-home').classList.add('active');
  window.scrollTo(0, 0);
});

/* Tips list (Period screen) */
(function renderTips() {
  var ul = $('tipsList');
  window.NamazLogic.PERIOD_TIPS.forEach(function (tip) {
    var li = document.createElement('li');
    li.textContent = tip;
    ul.appendChild(li);
  });
})();

/* Scheduler: check every second (app must be open/foreground — see in-app note) */
function tick() {
  var now = new Date();
  expirePeriodIfEnded();
  renderPeriodBanner();
  var decision = window.NamazLogic.alarmDecision(period, todayStr(now));
  var key = todayStr(now) + '|' + hhmm(now);
  allPrayerEntries().forEach(function (p) {
    if (!p.enabled) return;
    if (p.time !== hhmm(now)) return;
    if (decision === 'zikr') {
      // Period Mode: alarm NAHI bajega — sirf zikr reminder, aik dafa har waqt par
      if (!zikrLog[key + '|' + p.name]) {
        zikrLog[key + '|' + p.name] = true;
        saveJSON('na_zikrlog', zikrLog);
        showZikrReminder(p.name);
      }
    } else if (!rungLog[key + '|' + p.name]) {
      rungLog[key + '|' + p.name] = true;
      saveJSON('na_runglog', rungLog);
      startRinging(p.name, false);
    }
  });
  if (angryDue && now.getTime() >= angryDue.dueTs) {
    var prayer = angryDue.prayer;
    angryDue = null;
    saveJSON('na_angrydue', null);
    if (decision === 'zikr') {
      showZikrReminder(prayer); // period mein angry re-ring bhi sirf zikr banega
    } else if (!ringState) startRinging(prayer, true);
    else { ringState.angry = true; }
  }
}
setInterval(tick, 1000);

/* Wazu: stop now, angry re-ring in EXACTLY 3 minutes */
function chooseWazu() {
  if (!ringState || ringState.angry) return; // no wazu option in angry mode
  var prayer = ringState.prayer;
  stopRinging();
  angryDue = { prayer: prayer, dueTs: Date.now() + WAZU_RERING_MS };
  saveJSON('na_angrydue', angryDue);
  alert('Theek hai, wazu kar lein. Theek 3 minute baad alarm dobara bajega — is dafa sirf JayeNamaz ki photo hi band karegi.');
}

/* ================= Swipe controls (tap alone does nothing) ================= */
function makeSwipe(el, onComplete) {
  if (!el) return;
  var thumb = el.querySelector('.swipe-thumb');
  var dragging = false, startX = 0, dx = 0;
  function maxDx() { return el.clientWidth - 60; }
  function setThumb(x) { thumb.style.transform = 'translateX(' + x + 'px)'; }
  el.addEventListener('pointerdown', function (e) {
    dragging = true; startX = e.clientX; dx = 0;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    dx = Math.max(0, Math.min(maxDx(), e.clientX - startX));
    setThumb(dx);
  });
  function end() {
    if (!dragging) return;
    dragging = false;
    if (dx >= maxDx() * 0.82) { setThumb(0); onComplete(); }
    else setThumb(0); // not far enough — snap back, nothing happens
    dx = 0;
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
makeSwipe($('swipePhoto'), function () { openCamera('alarm'); });
makeSwipe($('swipePhotoAngry'), function () { openCamera('alarm'); });
makeSwipe($('swipeWazu'), chooseWazu);

/* ================= Camera (camera ONLY — no gallery anywhere) ================= */
var cameraStream = null;
var cameraPurpose = 'alarm'; // 'alarm' | 'enroll'

function openCamera(purpose) {
  cameraPurpose = purpose;
  $('cameraHint').textContent = purpose === 'enroll'
    ? 'Apne JayeNamaz ki saaf photo lein — yahi reference banegi'
    : 'JayeNamaz ko frame mein rakhein aur photo lein';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('Is browser mein camera available nahi hai.');
    return;
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    .catch(function () { return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); })
    .then(function (stream) {
      cameraStream = stream;
      $('cameraVideo').srcObject = stream;
      $('cameraOverlay').hidden = false;
    })
    .catch(function () { alert('Camera ki permission chahiye — baghair photo ke alarm band nahi hoga.'); });
}
function closeCamera() {
  if (cameraStream) { cameraStream.getTracks().forEach(function (t) { t.stop(); }); cameraStream = null; }
  $('cameraOverlay').hidden = true;
}
$('cameraCancelBtn').addEventListener('click', closeCamera);
$('enrollBtn').addEventListener('click', function () { openCamera('enroll'); });

/* Downscale a video frame: returns {dataURL (320px), descriptor} */
function captureFrame() {
  var video = $('cameraVideo');
  var canvas = $('cameraCanvas');
  var scale = 320 / video.videoWidth;
  canvas.width = 320;
  canvas.height = Math.round(video.videoHeight * scale);
  var ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  var dataURL = canvas.toDataURL('image/jpeg', 0.7);
  // Small 64x64 copy for fast histogram comparison
  var small = document.createElement('canvas');
  small.width = 64; small.height = 64;
  var sctx = small.getContext('2d');
  sctx.drawImage(video, 0, 0, 64, 64);
  var pixels = sctx.getImageData(0, 0, 64, 64).data;
  var descriptor = window.NamazCompare.describe(pixels);
  return { dataURL: dataURL, descriptor: descriptor };
}

$('captureBtn').addEventListener('click', function () {
  var shot;
  try { shot = captureFrame(); } catch (e) { alert('Photo nahi li ja saki, dobara koshish karein.'); return; }
  closeCamera();

  if (cameraPurpose === 'enroll') {
    reference = { photo: shot.dataURL, descriptor: shot.descriptor };
    saveJSON('na_reference', reference);
    renderReference();
    alert('Reference photo save ho gayi. Ab alarm sirf isi JayeNamaz ki photo se band hoga.');
    return;
  }

  // Alarm-time capture
  if (!ringState) return;
  if (!reference) {
    // No reference yet: accept this capture and auto-enrol it as the reference.
    reference = { photo: shot.dataURL, descriptor: shot.descriptor };
    saveJSON('na_reference', reference);
    renderReference();
    completePrayer(shot.dataURL, 'Note: koi reference photo pehle se nahi thi, is liye ye photo hi reference save ho gayi hai. Agli dafa se sakht checking hogi.');
    return;
  }
  var result = window.NamazCompare.compareDescriptors(reference.descriptor, shot.descriptor);
  if (result.match) {
    completePrayer(shot.dataURL, '');
  } else {
    // EXACT wording Eman asked for. Alarm keeps ringing.
    var err = $('ringError');
    err.textContent = 'Dramay nahi karo, Namaz parho!';
    err.hidden = false;
    if (ringState && audio.paused) playRingtone(ringState.angry);
  }
});

/* ================= Completion: points + motivation ================= */
function completePrayer(photoDataURL, extraNote) {
  var wasAngry = ringState ? ringState.angry : false;
  var prayer = ringState ? ringState.prayer : 'Namaz';
  var pts = window.NamazLogic.pointsForMode(wasAngry);
  stopRinging();
  completions.push({ prayer: prayer, ts: new Date().toISOString(), points: pts, angry: wasAngry, photo: photoDataURL });
  saveJSON('na_completions', completions);
  renderAll();
  $('successPoints').textContent = '+' + pts + ' honesty points' + (wasAngry ? ' (angry mode ke baad — dugne points!)' : '');
  $('successMsg').textContent = window.NamazLogic.motivationForIndex(completions.length - 1);
  $('successNote').textContent = extraNote || '';
  $('successBox').hidden = false;
}
$('successOkBtn').addEventListener('click', function () { $('successBox').hidden = true; });

/* ================= Settings events ================= */
$('tahajjudToggle').addEventListener('change', function (e) {
  settings.tahajjud.enabled = e.target.checked;
  persistSettings(); renderHome();
});
$('tahajjudTime').addEventListener('change', function (e) {
  if (e.target.value) { settings.tahajjud.time = e.target.value; persistSettings(); renderHome(); }
});

/* ================= Test alarm ================= */
$('testAlarmBtn').addEventListener('click', function () {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(function () {});
  }
  alert('Test alarm 5 second mein bajega (Fajr). Wazu wala rasta bhi try karein: wazu swipe ke 3 minute baad angry mode aayega.');
  setTimeout(function () { startRinging('Fajr', false); }, 5000);
});

/* ================= Install (PWA) ================= */
var deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstallPrompt = e;
});
window.addEventListener('appinstalled', function () {
  deferredInstallPrompt = null;
  var b = $('installBtn'); if (b) b.hidden = true;
});
$('installBtn').addEventListener('click', function () {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(function () { deferredInstallPrompt = null; });
  } else {
    alert('Install karne ke liye Chrome ke upar-right menu (teen dots) par tap karein, phir "Install app" ya "Add to Home Screen" chunein. Agar app pehle se installed hai to ye button kaam nahi karega — home screen par icon check karein.');
  }
});

/* ================= Init ================= */
renderAll();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache unavailable */ });
}
