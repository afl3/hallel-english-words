'use strict';
/* 🏆 תרגול ה-1000 – עולם 1 (Band I של משרד החינוך, מסודר לפי שכיחות NGSL)
   הקובץ מוסיף מסכים ופעולות לאפליקציה (V, A, AFTER, BACK מ-app.js).
   אם הוא לא נטען – האפליקציה הרגילה ממשיכה לעבוד (כל החיבורים ב-app.js בודקים שהפונקציות קיימות). */

const K1K = { items: null, byN: null, loading: null, err: null };
const K1K_ANIMALS = ['🐣','🐰','🐢','🦊','🐼','🐨','🦁','🐯','🐸','🐵','🦄','🐧','🐬','🦒','🐘','🦉','🦜','🐙','🦕','🐲'];
const K1K_PER = 50, K1K_STATIONS = 20, K1K_TOTAL = 1000;
const K1K_UNLOCK = 0.8;                       // תחנה הבאה נפתחת כש-80% מהמילים בתחנה ⭐
const K1K_BOX_DAYS = [1, 1, 3, 7, 14, 30, 60]; // חזרה מרווחת: אחרי כמה ימים המילה חוזרת, לפי "קופסה"
const K1K_BADGES = [100, 250, 500, 1000];
const K1K_STATION_BONUS = 100;
const K1K_PLACE_Q = 10, K1K_PLACE_PASS = 9;

/* ---------- טעינת המילים ---------- */
function k1kLoad() {
  if (K1K.items) return Promise.resolve(K1K.items);
  if (!K1K.loading) {
    K1K.loading = fetch('w1000.json?v=2').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => { K1K.items = j.items; K1K.byN = new Map(j.items.map(i => [i.n, i])); K1K.err = null; return K1K.items; })
      .catch(e => { K1K.loading = null; K1K.err = String(e && e.message || e); throw e; });
  }
  return K1K.loading;
}

/* ---------- מצב לכל ילד ---------- */
const k1kDefaultSize = p => (p.name === 'יגל' ? 5 : 10);
function k1kState(p) {
  if (!p.k1000) p.k1000 = { v: 1, started: false, next: 0, r: {}, done: [], skip: [], b: [], size: k1kDefaultSize(p), lastPack: null };
  const st = p.k1000;
  st.r = st.r || {}; st.done = st.done || []; st.skip = st.skip || []; st.b = st.b || [];
  return st;
}
function k1kGetSize(p) { return (p.k1000 && p.k1000.size) || k1kDefaultSize(p); }
function k1kSetSize(p, n) { k1kState(p).size = n === 5 ? 5 : 10; }

const k1kStItems = k => K1K.items.slice((k - 1) * K1K_PER, k * K1K_PER);
const k1kSkipped = (st, k) => !!st && st.skip.includes(k);
function k1kStKnown(p, k) {
  const st = p.k1000;
  if (k1kSkipped(st, k)) return K1K_PER;
  return k1kStItems(k).filter(i => isKnown(p, i.en)).length;
}
const k1kStDone = (p, k) => { const st = p.k1000; return !!st && (st.done.includes(k) || st.skip.includes(k)); };
function k1kUnlocked(p, k) {
  if (k <= 1) return true;
  const st = p.k1000;
  if (k1kSkipped(st, k)) return true;
  if (st && st.place && k <= st.place.start) return true;
  return k1kStDone(p, k - 1) || k1kStKnown(p, k - 1) >= K1K_PER * K1K_UNLOCK;
}
function k1kKnownTotal(p) {
  if (!K1K.items) return 0;
  let n = 0;
  for (let k = 1; k <= K1K_STATIONS; k++) n += k1kStKnown(p, k);
  return n;
}
function k1kCurrentStation(p) {
  for (let k = 1; k <= K1K_STATIONS; k++) if (!k1kStDone(p, k)) return k;
  return K1K_STATIONS;
}
const k1kSeen = (st, it) => !!(st && st.r[it.n]);

/* ---------- בניית חבילה ---------- */
function k1kBuildPack(p) {
  const st = k1kState(p), items = K1K.items, today = dayStr(), N = st.size || 10;
  const newMax = N <= 5 ? 3 : 7, minNew = N <= 5 ? 2 : 4;
  const intro = Object.keys(st.r).map(Number).map(n => K1K.byN.get(n)).filter(Boolean);
  const rank = it => (isKnown(p, it.en) ? 1 : 0) * 100 + (st.r[it.n][0] || 0);
  const due = intro.filter(it => st.r[it.n][1] <= today).sort((a, b) => rank(a) - rank(b) || (st.r[a.n][1] < st.r[b.n][1] ? -1 : 1));

  // מילים חדשות: לפי הסדר, מדלגים על מה שכבר הוצג/נלמד (גם מהמחברת) ועל תחנות שדילגו עליהן
  const fresh = [];
  let j = st.next;
  const newOk = it => !st.skip.includes(it.st) && !isKnown(p, it.en) && !st.r[it.n];
  const peekNew = () => { let x = j; while (x < items.length && !newOk(items[x])) x++; return x < items.length && k1kUnlocked(p, items[x].st) ? x : -1; };
  const gated = peekNew() < 0;
  const revN = Math.min(due.length, N - (gated ? 0 : minNew));
  const review = due.slice(0, revN);
  while (review.length + fresh.length < N && fresh.length < newMax && j < items.length) {
    const it = items[j];
    if (!newOk(it)) { j++; continue; }
    if (!k1kUnlocked(p, it.st)) break;
    fresh.push(it); j++;
  }
  // אם חסר – משלימים מחזרות (גם כאלה שעוד לא הגיע זמנן)
  const extra = [...due.slice(revN), ...intro.filter(it => st.r[it.n][1] > today && !isKnown(p, it.en)).sort((a, b) => st.r[a.n][1] < st.r[b.n][1] ? -1 : 1)];
  for (const it of extra) { if (review.length + fresh.length >= N) break; if (!review.includes(it)) review.push(it); }
  // ואם עדיין חסר (למשל בחבילה הראשונה, כשאין עוד מה לחזור) – עוד מילים חדשות עד גודל החבילה
  while (review.length + fresh.length < N && j < items.length) {
    const it = items[j];
    if (!newOk(it)) { j++; continue; }
    if (!k1kUnlocked(p, it.st)) break;
    fresh.push(it); j++;
  }
  return { id: uid(), fresh, review, nextAfter: fresh.length ? j : st.next };
}
// פריט לתרגול: אותו מבנה של מילה מרשימה ({en, he}) + שדות נוספים
const k1kWord = it => ({ en: it.en, he: it.he, k1n: it.n, x: it.x || null, say: it.say || null, e: it.e || null, drill: !!it.d });

function k1kOnAnswer(p, item, ok) {
  if (!item.k1n || item.retry) return;
  const st = k1kState(p), today = dayStr();
  const r = st.r[item.k1n] || [0, today, null];
  if (ok) {
    if (r[2] === today && r[0] > 0) return;           // כבר התקדמה היום – לא מקפיצים פעמיים באותו יום
    r[0] = Math.min(r[0] + 1, K1K_BOX_DAYS.length - 1);
    r[1] = addDays(today, K1K_BOX_DAYS[r[0]]);
  } else { r[0] = 0; r[1] = addDays(today, 1); }
  r[2] = today;
  st.r[item.k1n] = r;
}

function k1kAfterFinish(p, s) {
  const st = k1kState(p), out = { stations: [], badges: [], bonus: 0 };
  if (!K1K.items) return out;
  if (s.opts && s.opts.packId && st.lastPack !== s.opts.packId) {
    st.lastPack = s.opts.packId;
    st.pc = (st.pdc === dayStr() ? (st.pc || 0) : 0) + 1; st.pdc = dayStr();
  }
  for (let k = 1; k <= K1K_STATIONS; k++) {
    if (k1kStDone(p, k)) continue;
    if (k1kStKnown(p, k) >= K1K_PER * K1K_UNLOCK) { st.done.push(k); out.stations.push(k); out.bonus += K1K_STATION_BONUS; }
  }
  const tot = k1kKnownTotal(p);
  K1K_BADGES.forEach(t => { if (tot >= t && !st.b.includes(t)) { st.b.push(t); out.badges.push(t); } });
  if (out.bonus) { p.coins += out.bonus; s.coins += out.bonus; }
  return out;
}

/* ---------- חיבורים למסכים קיימים ---------- */
function k1kHomeCard(p) {
  const st = p.k1000;
  const sub = st && st.started ? (K1K.items ? `⭐ ${k1kKnownTotal(p)}/${K1K_TOTAL} · תחנה ${k1kCurrentStation(p)}` : '⭐ …') : 'מתחילים! 🚀';
  return `<button class="card feature k1kcard" data-act="k1kMap">🏆<b>תרגול ה-1000</b><span class="mini">${sub}</span></button>`;
}
function k1kParentLine(p) {
  const st = p.k1000;
  if (!st || !st.started) return '<p class="mini">🏆 תרגול ה-1000: עוד לא התחיל</p>';
  const wk = p.log.filter(x => x.list === 'תרגול ה-1000' && x.t > Date.now() - 7 * 864e5).length;
  const tot = K1K.items ? k1kKnownTotal(p) : '…';
  return `<p>🏆 תרגול ה-1000: <b>⭐ ${tot}/${K1K_TOTAL}</b> · תחנה ${K1K.items ? k1kCurrentStation(p) : '…'} · השבוע ${wk === 1 ? 'חבילה אחת' : `${wk} חבילות`}${st.skip.length ? ` · דילגה על ${st.skip.length} תחנות במבחן המיקום` : ''}</p>`;
}
function k1kSizeField(d) {
  const v = d.k1kSize || 10;
  return `<label class="lbl">🏆 גודל החבילה היומית בתרגול ה-1000</label>
  <select class="inp" id="k1kSize"><option value="10" ${v !== 5 ? 'selected' : ''}>10 מילים (7 חדשות + 3 לחזרה)</option><option value="5" ${v === 5 ? 'selected' : ''}>5 מילים (3 חדשות + 2 לחזרה)</option></select>`;
}

/* ---------- מסכים ---------- */
const k1kLoading = p => `${topBar(p)}<div class="empty">${K1K.err ? `לא הצלחתי לטעון את המילים 😕<br><button class="btn" data-act="k1kMap">לנסות שוב</button>` : '⏳ טוען את המפה…'}</div>`;
const k1kNeedData = () => { if (!K1K.items) k1kLoad().then(() => { if (view.name.startsWith('k1k')) render(); }).catch(() => { if (view.name.startsWith('k1k')) render(); }); };

V.k1kMap = () => {
  const p = cur();
  if (!K1K.items) return k1kLoading(p);
  const st = p.k1000;
  if (!st || !st.started) return `
    ${topBar(p)}
    <div class="qcard k1kstart">
      <div class="bigemoji">🏆</div>
      <h2>תרגול ה-1000</h2>
      <p>מסע של 20 תחנות, ובכל אחת 50 מילים חשובות באנגלית – המילים שלומדים ביסודי, מהנפוצות ביותר.</p>
      <p class="mini">כל יום: חבילה קטנה של מילים חדשות + חזרה על מילים קודמות. כשיודעים 80% מתחנה ⭐ – נפתחת הבאה!</p>
      <button class="btn primary wide" data-act="k1kBegin">🚀 מתחילים מתחנה 1</button>
      <button class="btn wide" data-act="k1kPlace">🧭 מבחן מיקום – כבר יודעים הרבה מילים?</button>
    </div>`;
  const tot = k1kKnownTotal(p), curK = k1kCurrentStation(p), today = dayStr();
  const didToday = st.pdc === today && st.pc > 0;
  const nodes = [];
  for (let k = 1; k <= K1K_STATIONS; k++) {
    const kn = k1kStKnown(p, k), done = k1kStDone(p, k), open = k1kUnlocked(p, k);
    const cls = done ? 'done' : open ? (k === curK ? 'now' : 'open') : 'locked';
    const seen = k1kStItems(k).filter(i => k1kSeen(st, i)).length;
    nodes.push(`<button class="k1knode ${cls} ${k % 2 ? 'l' : 'r'}" data-act="k1kStation" data-k="${k}">
      <span class="ani">${done ? '🏆' : open ? K1K_ANIMALS[k - 1] : '🔒'}</span>
      <span class="num">תחנה ${k}</span>
      <span class="mini">${done ? (k1kSkipped(st, k) ? 'דילגתי ✔' : `⭐ ${kn}/${K1K_PER}`) : open ? `⭐ ${kn}/${K1K_PER}${seen ? ` · 👀 ${seen}` : ''}` : ''}</span>
      ${!done && open ? `<span class="bar"><i style="width:${Math.round(kn / K1K_PER * 100)}%"></i></span>` : ''}
    </button>`);
  }
  return `
  ${topBar(p)}
  <div class="stats">
    <div class="stat"><b>⭐ ${tot}</b><span>מתוך ${K1K_TOTAL}</span></div>
    <div class="stat"><b>🏆 ${st.done.length + st.skip.length}</b><span>תחנות</span></div>
    <div class="stat"><b>🔥 ${streakNow(p)}</b><span>ימים ברצף</span></div>
  </div>
  ${st.b.length ? `<div class="chips center">${st.b.map(t => `<span class="chip badge">🏅 ${t} מילים</span>`).join('')}</div>` : ''}
  ${didToday ? '<div class="notice good">✅ החבילה של היום בוצעה! אפשר עוד אחת אם רוצים 💪</div>' : ''}
  <button class="btn primary wide big" data-act="k1kPack">🎯 ${didToday ? 'עוד חבילה' : 'החבילה של היום'} <small>(${st.size || 10} מילים)</small></button>
  <div class="worlds">
    <span class="world on">🌳 עולם 1</span><span class="world off">🌊 עולם 2 · בקרוב</span><span class="world off">🚀 עולם 3 · בקרוב</span>
  </div>
  <div class="k1kpath">${nodes.join('')}</div>`;
};
AFTER.k1kMap = k1kNeedData;

V.k1kStation = () => {
  const p = cur();
  if (!K1K.items) return k1kLoading(p);
  const k = view.k, st = p.k1000 || {}, its = k1kStItems(k);
  const open = k1kUnlocked(p, k);
  return `
  ${topBar(p)}
  <h2>${open ? K1K_ANIMALS[k - 1] : '🔒'} תחנה ${k}</h2>
  <p class="mini" style="margin-top:-6px">${open ? `⭐ ${k1kStKnown(p, k)}/${K1K_PER} נלמדו${k1kSkipped(st, k) ? ' · דילגתי במבחן המיקום' : ''}` : `נפתחת כשיודעים ${Math.round(K1K_UNLOCK * 100)}% מתחנה ${k - 1}`}</p>
  <ul class="words">${its.map(i => {
    const show = open && (k1kSeen(st, i) || isKnown(p, i.en) || k1kSkipped(st, k));
    return show ? `<li>
      <span class="en" dir="ltr">${i.e ? i.e + ' ' : ''}${esc(i.en)}</span><span class="he">${esc(i.he)}</span>
      ${isKnown(p, i.en) ? '<span title="למדתי">⭐</span>' : ''}
      <button class="icon" data-act="say" data-text="${esc(i.say || i.en)}" aria-label="השמעה">🔊</button></li>`
    : `<li class="hidden"><span class="en">❔ ❔ ❔</span><span class="he mini">עוד לא הגענו</span></li>`;
  }).join('')}</ul>`;
};
AFTER.k1kStation = k1kNeedData;

V.k1kIntro = () => {
  const p = cur(), pk = view.pack, it = pk.fresh[view.i];
  return `
  ${topBar(p)}
  <p class="mini center">מילים חדשות · ${view.i + 1}/${pk.fresh.length}</p>
  <div class="dots">${pk.fresh.map((_, i) => `<i class="${i <= view.i ? 'on' : ''}"></i>`).join('')}</div>
  <div class="qcard introcard">
    <div class="bigemoji">${it.e || '✨'}</div>
    <div class="bigword" dir="ltr">${esc(it.en)}</div>
    <div class="speak-row"><button class="speak" data-act="k1kSayIntro" aria-label="השמעה">🔊</button><button class="speak slow" data-act="k1kSayIntro" data-slow="1" aria-label="השמעה לאט">🐢</button></div>
    <p class="meaning">${esc(it.he)}</p>
    ${it.x ? `<p class="example full"><span dir="ltr">${esc(it.x[0])}</span>${it.x[1] ? ` = ${esc(it.x[1])}` : ''}</p>` : ''}
  </div>
  <button class="btn primary wide" data-act="k1kIntroNext">${view.i + 1 >= pk.fresh.length ? 'לתרגול! 💪' : 'הבא ←'}</button>`;
};
AFTER.k1kIntro = () => {
  if (view.spoken === view.i) return;
  view.spoken = view.i;
  const it = view.pack.fresh[view.i], p = cur();
  if (p.readHe) speakSeq([[it.say || it.en, 'en'], [it.he.replace(/\(.*?\)/g, ''), 'he']]);
  else speak(it.say || it.en);
};

V.k1kModes = () => {
  const p = cur(), pk = view.pack;
  return `
  ${topBar(p)}
  <h2>🎯 איך מתרגלים את החבילה?</h2>
  <p class="mini" style="margin-top:-6px">${pk.fresh.length ? `${pk.fresh.length} מילים חדשות` : ''}${pk.fresh.length && pk.review.length ? ' + ' : ''}${pk.review.length ? `${pk.review.length} לחזרה 🔁` : ''}</p>
  <div class="modes">
    <button class="mode m1" data-act="k1kGo" data-mode="dictation"><span>✍️</span><b>הכתבה</b><small>שומעים וכותבים</small></button>
    <button class="mode m2" data-act="k1kGo" data-mode="spelling"><span>🔤</span><b>איות</b><small>מרכיבים את המילה</small></button>
    <button class="mode m3" data-act="k1kGo" data-mode="meanings"><span>📖</span><b>פירושי מילים</b><small>מה המילה אומרת?</small></button>
    <button class="mode m4" data-act="k1kGo" data-mode="pronunciation"><span>🗣️</span><b>הגייה</b><small>שומעים ואומרים</small></button>
  </div>
  <p class="hint">בהכתבה ובאיות, מילים קטנות וצירופים (כמו "Do you like …?") מתורגלים בפירושים. בהגייה לא סופרים ⭐.</p>`;
};

V.k1kPlace = () => {
  const p = cur(), pl = view.pl;
  if (!K1K.items) return k1kLoading(p);
  if (pl.end) {
    const start = pl.start;
    return `
    ${topBar(p)}
    <div class="qcard k1kstart">
      <div class="bigemoji">${start > 1 ? '🎉' : '🐣'}</div>
      <h2>${start > 1 ? `מדלגים ישר לתחנה ${start}!` : 'מתחילים מתחנה 1'}</h2>
      <p>${start > 1 ? `עברת את המבחן ב-${start - 1} ${start - 1 === 1 ? 'תחנה' : 'תחנות'} – הן מסומנות 🏆 על המפה.` : 'כדאי להתחיל מההתחלה – זה יהיה קל ומהיר 💪'}</p>
      <button class="btn primary wide" data-act="k1kPlaceDone">🚀 יאללה, למפה</button>
    </div>`;
  }
  const q = pl.q[pl.i];
  return `
  ${topBar(p)}
  <p class="mini center">🧭 מבחן מיקום · תחנה ${pl.k} · שאלה ${pl.i + 1}/${pl.q.length}</p>
  <div class="qcard">
    <p class="prompt">מה הפירוש?</p>
    <div class="bigword" dir="ltr">${esc(q.it.en)}</div>
    <div class="speak-row"><button class="speak slow" data-act="k1kSayPlace" aria-label="השמעה">🔊</button></div>
    <div class="options">${q.opts.map((o, i) => {
      const cls = q.chosen != null ? (o === q.it.he ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
      return `<button class="opt ${cls}" data-act="k1kPlaceAns" data-i="${i}" ${q.chosen != null ? 'disabled' : ''}>${esc(o)}</button>`;
    }).join('')}</div>
    <button class="link" data-act="k1kPlaceAns" data-i="-1" ${q.chosen != null ? 'disabled' : ''}>🤷 לא יודע/ת</button>
  </div>
  <button class="btn ghost wide" data-act="k1kPlaceStop">לעצור כאן ולהתחיל מתחנה ${pl.k}</button>`;
};
AFTER.k1kPlace = () => {
  const pl = view.pl;
  if (!pl || pl.end || !pl.q || pl.spoken === pl.i) return;
  pl.spoken = pl.i; speak(pl.q[pl.i].it.say || pl.q[pl.i].it.en);
};
function k1kPlaceQs(k) {
  const its = k1kStItems(k);
  return shuffle(its).slice(0, K1K_PLACE_Q).map(it => {
    const others = shuffle(its.filter(x => x !== it && x.he !== it.he)).slice(0, 3).map(x => x.he);
    return { it, opts: shuffle([it.he, ...others]), chosen: null };
  });
}

Object.assign(BACK, { k1kMap: 'home', k1kStation: 'k1kMap', k1kIntro: 'k1kMap', k1kModes: 'k1kMap', k1kPlace: 'k1kMap' });

/* ---------- סיכום אחרי חבילה ---------- */
function k1kSummaryHtml(p, s) {
  const r = s.k1k || { stations: [], badges: [] };
  let h = '';
  r.stations.forEach(k => { h += `<div class="notice good big">🏆 השלמת את תחנה ${k}! +${K1K_STATION_BONUS} 🪙${k < K1K_STATIONS ? `<br>תחנה ${k + 1} ${K1K_ANIMALS[k]} נפתחה!` : '<br>סיימת את עולם 1!! 🌳🎉'}</div>`; });
  r.badges.forEach(t => { h += `<div class="notice good">🏅 תג חדש: ${t} מילים!</div>`; });
  if (K1K.items) h += `<p>🏆 תרגול ה-1000: ⭐ ${k1kKnownTotal(p)}/${K1K_TOTAL}</p>`;
  return h;
}

/* ---------- פעולות ---------- */
let k1kResetArmed = false;
Object.assign(A, {
  k1kMap() { go('k1kMap', { pid: view.pid }); },
  k1kBegin() { const st = k1kState(cur()); st.started = true; save(); render(); },
  k1kStation(el) {
    const k = +el.dataset.k, p = cur();
    if (!k1kUnlocked(p, k)) return toast(`🔒 תחנה ${k} נפתחת כשיודעים ${Math.round(K1K_UNLOCK * 100)}% מתחנה ${k - 1}`);
    go('k1kStation', { pid: view.pid, k });
  },
  k1kPack() {
    const p = cur();
    if (!K1K.items) return toast('⏳ רגע, טוען…');
    const pk = k1kBuildPack(p);
    if (!pk.fresh.length && !pk.review.length) return toast('אין כרגע מילים לתרגל 🎉');
    if (!pk.fresh.length) return go('k1kModes', { pid: view.pid, pack: pk });
    go('k1kIntro', { pid: view.pid, pack: pk, i: 0, spoken: -1 });
  },
  k1kSayIntro(el) { const it = view.pack.fresh[view.i]; speak(it.say || it.en, el.dataset.slow === '1'); },
  k1kIntroNext() {
    if (view.i + 1 < view.pack.fresh.length) { view.i++; return render(); }
    // סוף ההיכרות: המילים החדשות נכנסות למסלול
    const p = cur(), st = k1kState(p), pk = view.pack, today = dayStr();
    pk.fresh.forEach(it => { if (!st.r[it.n]) st.r[it.n] = [0, today, null]; });
    if (pk.nextAfter > st.next) st.next = pk.nextAfter;
    st.started = true;
    save();
    go('k1kModes', { pid: view.pid, pack: pk });
  },
  k1kGo(el) {
    const p = cur(), pk = view.pack, mode = el.dataset.mode;
    const words = [...pk.fresh, ...pk.review].map(k1kWord).map(w =>
      ((mode === 'dictation' || mode === 'spelling') && !w.drill) ? { ...w, mode: 'meanings' } : w);
    const st = p.k1000;
    const poolIts = K1K.items.filter(i => k1kSeen(st, i) || i.st === (pk.fresh[0] || pk.review[0]).st);
    startSession(mode, words, { ctx: 'k1000', pool: poolIts.map(k1kWord), packId: pk.id });
  },
  k1kPlace() {
    if (!K1K.items) return toast('⏳ רגע, טוען…');
    go('k1kPlace', { pid: view.pid, pl: { k: 1, i: 0, right: 0, wrong: 0, q: k1kPlaceQs(1), spoken: -1 } });
  },
  k1kSayPlace() { const q = view.pl.q[view.pl.i]; speak(q.it.say || q.it.en, true); },
  k1kPlaceAns(el) {
    const pl = view.pl, q = pl.q[pl.i];
    if (q.chosen != null) return;
    const i = +el.dataset.i; q.chosen = i;
    const ok = i >= 0 && q.opts[i] === q.it.he;
    if (ok) { pl.right++; soundGood(); } else { pl.wrong++; soundBad(); }
    render();
    setTimeout(() => {
      if (view.name !== 'k1kPlace' || view.pl !== pl) return;
      if (pl.wrong > K1K_PLACE_Q - K1K_PLACE_PASS) { pl.end = true; pl.start = pl.k; return render(); }   // נכשל בתחנה הזו
      if (pl.i + 1 < pl.q.length) { pl.i++; return render(); }
      if (pl.k >= K1K_STATIONS) { pl.end = true; pl.start = K1K_STATIONS + 1; return render(); }
      pl.k++; pl.i = 0; pl.right = 0; pl.wrong = 0; pl.q = k1kPlaceQs(pl.k); pl.spoken = -1;
      toast(`✅ עברת את תחנה ${pl.k - 1}!`); render();
    }, ok ? 450 : 1100);
  },
  k1kPlaceStop() { const pl = view.pl; pl.end = true; pl.start = pl.k; render(); },
  k1kPlaceDone() {
    const p = cur(), st = k1kState(p), start = Math.min(view.pl.start, K1K_STATIONS);
    st.skip = []; for (let k = 1; k < start; k++) st.skip.push(k);
    st.place = { d: dayStr(), start };
    st.next = (start - 1) * K1K_PER;
    st.started = true;
    save(); go('k1kMap', { pid: view.pid });
  },
  testReset() {
    if (!TEST) return;
    if (!k1kResetArmed) { k1kResetArmed = true; toast('ללחוץ שוב כדי לאפס את גרסת הניסיון (מעתיק מחדש מהאפליקציה הרגילה)'); setTimeout(() => { k1kResetArmed = false; }, 4000); return; }
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    location.reload();
  }
});

// טעינה ברקע, כדי שהמונה במסך הבית יהיה מעודכן
k1kLoad().then(() => { if (['home', 'parent', 'profiles'].includes(view.name)) render(); }).catch(() => { /* ננסה שוב בכניסה למפה */ });
