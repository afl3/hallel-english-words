'use strict';
/* מילים באנגלית – שלב 1: הכול נשמר על המכשיר (localStorage) */

const STORE_KEY = 'hillel-words-v1';
const AVATARS = ['🦊','🐼','🐯','🐨','🦁','🐰','🐻','🐸','🐵','🦄','🐧','🐶','🐱','🐹'];
const STICKERS = ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦆','🦉','🐺','🐴','🦄','🐝','🦋','🐌','🐞','🐢','🦖','🐙','🦀','🐠','🐬','🐳','🦈','🦒','🦘','🦔','🦥','🦦','🦩','🐘','🦛','🦜','🐿️','🦓','🐪','🦚','🐤','🐣','🐥','🦅','🦇','🐗','🐛','🐜','🦗','🐍','🦎','🦕','🦑','🦐','🦞','🐡','🐟','🐋','🐊','🐅','🐆','🦍','🦧','🦏','🐫','🐃','🐂','🐄','🐎','🐖','🐏','🐑','🦙','🐐','🦌','🐕','🐩','🐈','🐓','🦃','🦢','🕊️','🐇','🦝','🦨','🦡','🦫','🦭','🐉','🐲','🦬','🦣'];
// מדבקה: מתחילה ב-100, מתייקרת ב-10 אחרי כל קנייה, תקרה 300
const STICKER_BASE = 100, STICKER_STEP = 10, STICKER_MAX = 300;
const stickerPrice = p => Math.min(STICKER_MAX, STICKER_BASE + STICKER_STEP * p.stickers.length);
const KNOWN_AT = 3;          // תשובות נכונות ברצף כדי שמילה תיחשב "נלמדה" – ובשני ימים שונים לפחות
const KNOWN_DAYS = 2;
const COIN_FIRST = 5, COIN_RETRY = 3, COIN_KNOWN = 2, COIN_SAY = 1, COIN_LEARNED = 15;
const finishBonus = n => Math.min(20, 2 * n);   // בונוס סיום: 2 למילה, עד 20
const STREAK_BONUS = n => n === 3 ? 30 : n === 7 ? 100 : n === 14 ? 250 : (n > 14 && (n - 14) % 7 === 0) ? 100 : 0;
const PRAISE = ['כל הכבוד!','מעולה!','יש!','אלופים!','וואו!','מדהים!','בול!','סחתיין!'];
const CHEERS = ['🎉','⭐','🌟','🦄','🐼','🦊','🐯','✨'];

/* ---------- helpers ---------- */
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
const isLetter = c => /[a-z]/i.test(c);
const dayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const yesterdayStr = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); };
const MODE_NAMES = { dictation: 'הכתבה', spelling: 'איות', meanings: 'פירושי מילים', pronunciation: 'הגייה' };
const ENG_ATTRS = 'dir="ltr" lang="en" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"';

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function cheer() {
  const d = document.createElement('div');
  d.className = 'cheer'; d.textContent = pick(CHEERS);
  document.body.appendChild(d); setTimeout(() => d.remove(), 950);
}

/* ---------- sounds ---------- */
let actx = null;
function tone(freqs, dur = 0.12) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    freqs.forEach(f => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.8;
    });
  } catch (e) { /* no sound */ }
}
const soundGood = () => tone([660, 880, 1175]);
const soundBad = () => tone([330, 260], 0.16);

/* ---------- speech ---------- */
const canSpeak = 'speechSynthesis' in window;
let enVoice = null, heVoice = null;
// דירוג קולות: מעדיפים קולות "טבעיים"/משופרים ומבטא אמריקאי, ומרחיקים קולות משעשעים/רובוטיים
const VOICE_KEY = 'hillel-words-voice';   // בחירה לכל מכשיר בנפרד (הקולות שונים בכל מכשיר)
const NOVELTY = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed|Kathy)\b/i;
// במכשירים בעברית אפל מתרגמת את שמות הקולות – אותם קולות משעשעים בשמות עבריים
const NOVELTY_HE = /(אוף|אלברט|בוינג|בועות|ג׳וניור|ג'וניור|התנודדות|זארווקס|חדשות טובות|חדשות רעות|טרינואה|לחישה|ליצן|סופרסטאר|עוגב|פעמונים|פרד|צ׳לו|צ'לו|קאת׳י|קאת'י|ראלף|סבתא|סבא|אדי|פלו|ריד|רוקו|שלי|סנדי)/;
function voiceScore(v) {
  if (!/^en[-_]/i.test(v.lang)) return -1;
  let sc = 0;
  let uk = false; try { uk = data.family.accent === 'uk'; } catch (e) { /* data עוד לא נטען */ }
  if (/en[-_]US/i.test(v.lang)) sc += uk ? 15 : 30;
  else if (/en[-_]GB/i.test(v.lang)) sc += uk ? 30 : 15;
  else if (/en[-_](AU|IE|CA|NZ)/i.test(v.lang)) sc += 10;
  if (/natural|neural|online/i.test(v.name)) sc += 50;
  if (/premium|פרימיום/i.test(v.name)) sc += 45;
  if (/enhanced|משופר|מתקדם/i.test(v.name)) sc += 35;
  if (/^Google/i.test(v.name)) sc += 30;
  if (/Samantha|Ava|Zoe|Allison|Susan|Evan|Nathan|Aria|Jenny|Guy|Michelle|Nicky|סמנתה|אווה|זואי|אליסון|סוזן|אוון|נתן/i.test(v.name)) sc += 10;
  if (v.localService === false) sc += 5;
  if (NOVELTY.test(v.name) || NOVELTY_HE.test(v.name.split('(')[0].trim())) sc -= 100;
  return sc;
}
const enVoices = () => canSpeak ? speechSynthesis.getVoices().filter(v => voiceScore(v) >= 0).sort((a, b) => voiceScore(b) - voiceScore(a)) : [];
const heVoices = () => canSpeak ? speechSynthesis.getVoices().filter(v => /^(he|iw)([-_]|$)/i.test(v.lang)) : [];
function savedVoices() { try { return JSON.parse(localStorage.getItem(VOICE_KEY)) || {}; } catch (e) { return {}; } }
function pickVoice() {
  if (!canSpeak) return;
  const sv = savedVoices(), en = enVoices(), he = heVoices();
  enVoice = en.find(v => v.name === sv.en) || en[0] || null;
  heVoice = he.find(v => v.name === sv.he) || he.find(v => /natural|online|enhanced|premium/i.test(v.name)) || he[0] || null;
}
if (canSpeak) { pickVoice(); speechSynthesis.onvoiceschanged = () => { pickVoice(); if (view && view.name === 'parent' && parentUnlocked) render(); }; }
// ניקוי לפני הקראה: CAT → cat (אחרת נקרא אות-אות), big/large → big or large
const speakable = t => { t = String(t).replace(/\s*\/\s*/g, ' or ').replace(/_/g, ' ').trim(); return /^[A-Z]{2,}$/.test(t) ? t.toLowerCase() : t; };
function utter(text, lang, slow) {
  const u = new SpeechSynthesisUtterance(lang === 'he' ? text : speakable(text));
  if (lang === 'he') { u.lang = 'he-IL'; if (heVoice) u.voice = heVoice; u.rate = 0.95; }
  else { u.lang = enVoice ? enVoice.lang : (data.family && data.family.accent === 'uk' ? 'en-GB' : 'en-US'); if (enVoice) u.voice = enVoice; u.rate = slow ? 0.6 : 0.85; }
  return u;
}
function speak(text, slow = false, onend = null) {
  if (!canSpeak || !text) return;
  speechSynthesis.cancel();
  const u = utter(text, 'en', slow);
  if (onend) { u.onend = onend; setTimeout(onend, 3500); }   // גיבוי לדפדפנים שלא מדווחים על סיום
  speechSynthesis.speak(u);
}
// items: [[text, 'he'|'en'], ...] – נאמרים ברצף
function speakSeq(items) {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  items.filter(x => x && x[0]).forEach(([t, l, cb]) => {
    const u = utter(t, l);
    if (cb) { u.onend = cb; setTimeout(cb, 6000); }
    speechSynthesis.speak(u);
  });
}

/* ---------- data ---------- */
function mkProfile(name, avatar, readHe = false) {
  return { id: uid(), name, avatar, coins: 0, streak: { count: 0, last: null }, stickers: [], lists: [], stats: {}, log: [], readHe, updatedAt: 0, challenge: { on: false, settled: null, hist: [] } };
}
function fixProfile(p) {
  p.coins = p.coins || 0; p.streak = p.streak || { count: 0, last: null };
  p.stickers = p.stickers || []; p.lists = p.lists || []; p.stats = p.stats || {}; p.log = p.log || [];
  if (p.readHe == null) p.readHe = p.name === 'יגל';
  p.updatedAt = p.updatedAt || 0;
  p.challenge = p.challenge || { on: false, settled: null, hist: [] };
  p.challenge.hist = p.challenge.hist || [];
  return p;
}
let data = null;
try { data = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { data = null; }
if (!data || !Array.isArray(data.profiles)) {
  data = { profiles: [mkProfile('הלל', '🦊'), mkProfile('מיתר', '🐼'), mkProfile('יגל', '🐯', true)] };
}
data.profiles.forEach(fixProfile);
data.deleted = data.deleted || [];      // ילדים שנמחקו וצריך לעדכן בענן
data.dirty = data.dirty || [];          // ילדים שהשתנו ועוד לא עלו לענן
data.family = data.family || { pin: null, updatedAt: 0 };
data.family.accent = data.family.accent === 'uk' ? 'uk' : 'us';
if (canSpeak) pickVoice();
data.familyDirty = !!data.familyDirty;

const strip = p => { const { updatedAt, ...rest } = p; return rest; };
const snapOf = p => JSON.stringify(strip(p));
const snap = {};
data.profiles.forEach(p => { snap[p.id] = snapOf(p); });
function markDirty(id) { if (!data.dirty.includes(id)) data.dirty.push(id); }
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { toast('לא הצלחתי לשמור במכשיר'); } }
function resnap() { Object.keys(snap).forEach(k => delete snap[k]); data.profiles.forEach(p => { snap[p.id] = snapOf(p); }); }
function save() {
  const now = Date.now();
  data.profiles.forEach(p => { const sn = snapOf(p); if (snap[p.id] !== sn) { snap[p.id] = sn; p.updatedAt = now; markDirty(p.id); } });
  persist();
  if (typeof schedulePush === 'function') schedulePush();
}
persist();

const cur = () => data.profiles.find(p => p.id === view.pid);
const curList = () => {
  const p = cur(); if (!p) return null;
  if (String(view.lid || '').startsWith('pack:') && typeof packById === 'function') return packById(view.lid);
  return p.lists.find(l => l.id === view.lid);
};
const isKnown = (p, en) => {
  const st = p.stats[norm(en)];
  if (!st || (st.s || 0) < KNOWN_AT) return false;
  return !st.days || st.days.length >= KNOWN_DAYS;   // מילים ישנות בלי מעקב ימים נשארות "נלמדו"
};
function allWords(p) {
  const m = new Map();
  p.lists.forEach(l => l.words.forEach(w => { if (!m.has(norm(w.en))) m.set(norm(w.en), w); }));
  return [...m.values()];
}
const knownCount = p => allWords(p).filter(w => isKnown(p, w.en)).length;
const streakNow = p => (p.streak.last === dayStr() || p.streak.last === yesterdayStr()) ? p.streak.count : 0;
function bumpStreak(p) {
  const t = dayStr();
  if (p.streak.last === t) return 0;
  p.streak.count = p.streak.last === yesterdayStr() ? p.streak.count + 1 : 1;
  p.streak.last = t;
  const b = STREAK_BONUS(p.streak.count);
  p.coins += b;
  return b;
}
function record(p, en, ok) {
  const k = norm(en);
  const st = p.stats[k] || (p.stats[k] = { c: 0, w: 0, s: 0, days: [] });
  if (ok) { if (!st.days) st.days = st.s >= KNOWN_AT ? ['legacy'] : []; st.c++; st.s++; if (!st.days.includes(dayStr())) st.days = [...st.days, dayStr()].slice(-KNOWN_DAYS); }
  else { st.w++; st.s = 0; st.days = []; }
}


/* ---------- מצב אתגר: קנס על יום בלי תרגול + יום אילוצים ---------- */
const CH_PENALTY = 50, CH_MAX_DAYS = 3;
const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const parseDay = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); };
const addDays = (d, n) => { const x = parseDay(d); x.setDate(x.getDate() + n); return dayStr(x); };
const weekKey = d => { const x = parseDay(d); x.setDate(x.getDate() - x.getDay()); return dayStr(x); };   // שבוע מתחיל ביום ראשון
const dayLabel = d => { const x = parseDay(d); return `יום ${HE_DAYS[x.getDay()]} (${x.getDate()}.${x.getMonth() + 1})`; };
/* מצב אתגר משותף עם אפליקציית לוח הכפל: תרגול באחת מהן מספיק לשתיהן, וקנס או יום אילוצים נספרים פעם אחת */
const OTHER_KEY = 'shemi-kefel-v1';
let otherCache = { at: 0, map: null }, otherFresh = false;
const BOOT = Date.now();
function otherOf(p) {
  if (!otherCache.map || Date.now() - otherCache.at > 3000) {
    const map = {};
    const add = q => {
      if (!q || !q.name) return;
      const o = map[q.name] || (map[q.name] = { days: new Set(), hist: new Map() });
      (q.log || []).forEach(x => x && x.t && o.days.add(dayStr(new Date(x.t))));
      ((q.challenge || {}).hist || []).forEach(h => { if (h && h.d && !o.hist.has(h.d)) o.hist.set(h.d, h.t); });
    };
    try { const o = JSON.parse(localStorage.getItem(OTHER_KEY)); ((o && o.profiles) || []).forEach(add); } catch (e) { /* ignore */ }
    Object.entries((data && data.other) || {}).forEach(([name, q]) => add({ ...q, name }));
    otherCache = { at: Date.now(), map };
  }
  return otherCache.map[p.name] || { days: new Set(), hist: new Map() };
}
const excuseFree = (p, d) => !p.challenge.hist.some(h => h.t === 'x' && weekKey(h.d) === weekKey(d))
  && ![...otherOf(p).hist].some(([dd, t]) => t === 'x' && weekKey(dd) === weekKey(d));
// ימים שכבר טופלו באפליקציית לוח הכפל נסגרים כאן לבד, בלי קנס נוסף
function autoSettle(p) {
  const ch = p.challenge; if (!ch || !ch.on) return false;
  const oh = otherOf(p).hist; let changed = false;
  pendingMissed(p).forEach(d => {
    const t = oh.get(d); if (!t) return;
    if (t === 'x') { ch.hist.push({ d, t: 'x', via: 'kefel' }); if (p.streak.last === addDays(d, -1)) p.streak.last = d; }
    else ch.hist.push({ d, t: 'o' });
    changed = true;
  });
  return changed;
}
const challengeReady = () => !sb || !user || otherFresh || Date.now() - BOOT > 8000;

/* ---------- 🚀 החללית המשפחתית (משותפת עם אפליקציית לוח הכפל) ---------- */
// היעד והפרס נקבעים במסך ההורה של אפליקציית לוח הכפל. כאן רק מציגים, וכל תשובה נכונה בשתי האפליקציות = ליטר דלק
function kefelGoal() {
  let best = data.kgoal || null;
  try { const o = JSON.parse(localStorage.getItem(OTHER_KEY)); const f = o && o.family; if (f && f.goal && (!best || (f.goalAt || 0) > (best.goalAt || 0))) best = { goal: f.goal, goalAt: f.goalAt || 0 }; } catch (e) { /* ignore */ }
  return best && best.goal;
}
function kefelLogs(name) {
  const seen = new Map();
  try { const o = JSON.parse(localStorage.getItem(OTHER_KEY)); ((o && o.profiles) || []).filter(q => q.name === name).forEach(q => (q.log || []).forEach(x => x && x.t && seen.set(x.t, x))); } catch (e) { /* ignore */ }
  ((((data && data.other) || {})[name] || {}).log || []).forEach(x => { if (x && x.t && !seen.has(x.t)) seen.set(x.t, x); });
  return [...seen.values()];
}
function goalState() {
  const g = kefelGoal(); if (!g || !g.start) return null;
  const end = addDays(g.start, g.days), s0 = parseDay(g.start).getTime(), e0 = parseDay(end).getTime();
  const sumIn = logs => logs.filter(x => x.t >= s0 && x.t < e0).reduce((a, x) => a + (x.first || 0), 0);
  const per = {}; let total = 0;
  data.profiles.forEach(p => { const v = sumIn(p.log || []) + sumIn(kefelLogs(p.name)); per[p.id] = v; total += v; });
  const t = dayStr();
  return { g, total, per, pct: Math.min(100, Math.round(total / g.target * 100)), done: total >= g.target, over: t >= end, daysLeft: Math.max(0, Math.round((parseDay(end) - parseDay(t)) / 864e5)) };
}
function goalCard() {
  const st = goalState(); if (!st) return '';
  const { g, total, pct, done, over, daysLeft } = st;
  return `<div class="card goal ${done ? 'full' : ''}">
    <div class="goalhead"><b>🚀 החללית המשפחתית</b><span class="mini">${done ? '' : over ? 'הזמן נגמר' : daysLeft === 1 ? 'יום אחרון!' : `עוד ${daysLeft} ימים`}</span></div>
    <div class="fuelbar"><i style="width:${pct}%"></i><span class="rk" style="right:calc(${pct}% - 14px)">🚀</span></div>
    <b>⛽ ${total} / ${g.target} ליטר דלק</b>
    <span class="mini">${done ? `🎉 החללית מלאה! הפרס: <b>${esc(g.prize)}</b>` : over ? `הגעתם ל-${total}. ההורים יכולים להתחיל סבב חדש באפליקציית לוח הכפל` : `כל תשובה נכונה – במילים וגם בלוח הכפל – היא ליטר דלק. כשהחללית מתמלאת: <b>${esc(g.prize)}</b>`}</span>
  </div>`;
}
function goalMini(p) {
  const st = goalState(); if (!st || (st.over && !st.done)) return '';
  return `<div class="notice goalmini">🚀 החללית המשפחתית: ⛽ ${st.total}/${st.g.target}${st.done ? ' · 🎉 מלאה!' : ''} · אני תרמתי ${st.per[p.id] || 0} ליטר</div>`;
}
// הימים שפוספסו ועוד לא טופלו (לפי הסדר)
function pendingMissed(p) {
  const ch = p.challenge;
  if (!ch || !ch.on || !ch.settled) return [];
  const y = yesterdayStr();
  const practiced = new Set((p.log || []).map(x => dayStr(new Date(x.t))));
  otherOf(p).days.forEach(d => practiced.add(d));
  const handled = new Set(ch.hist.map(h => h.d));
  const out = [];
  for (let d = addDays(ch.settled, 1); d <= y && out.length < 400; d = addDays(d, 1)) {
    if (!practiced.has(d) && !handled.has(d)) out.push(d);
  }
  return out;
}
// כמה קנסות ברצף כבר ניתנו עד היום הזה (לתקרה)
function penaltiesInRowBefore(p, d) {
  let n = 0;
  for (let k = addDays(d, -1); ; k = addDays(k, -1)) {
    const h = p.challenge.hist.find(x => x.d === k);
    if (!h || (h.t !== 'p' && h.t !== 'c')) break;
    if (h.t === 'p') n++;
    if (n >= CH_MAX_DAYS) break;
  }
  return n;
}
function settleDay(p, d, useExcuse) {
  const ch = p.challenge;
  if (useExcuse && excuseFree(p, d)) {
    ch.hist.push({ d, t: 'x' });
    if (p.streak.last === addDays(d, -1)) p.streak.last = d;   // הרצף לא נשבר
  } else if (penaltiesInRowBefore(p, d) >= CH_MAX_DAYS) {
    ch.hist.push({ d, t: 'c' });                                 // מעבר לתקרה – בלי קנס
  } else {
    const amt = Math.min(CH_PENALTY, p.coins);
    p.coins -= amt;
    ch.hist.push({ d, t: 'p', amt });
  }
  if (!ch.settled || d > ch.settled) ch.settled = d;
  if (ch.hist.length > 120) ch.hist = ch.hist.slice(-120);
}
function chWeekSummary(p) {
  const wk = weekKey(dayStr());
  const h = (p.challenge.hist || []).filter(x => weekKey(x.d) === wk);
  return { pen: h.filter(x => x.t === 'p').length, exc: h.filter(x => x.t === 'x').length };
}

/* ---------- router ---------- */
let view = { name: 'profiles' };
const BUSY = ['session', 'editList', 'profileEdit'];
function go(name, params = {}) {
  if (view.name === 'hatch' && name !== 'hatch' && typeof stopRoll === 'function') stopRoll();
  if (typeof youngLeave === 'function') youngLeave(name);
  view = { ...params, name }; render(); window.scrollTo(0, 0);
  if (!BUSY.includes(name) && typeof pendingPull !== 'undefined' && pendingPull) pull();
}
function render() { $app.innerHTML = (V[view.name] || V.profiles)(); if (AFTER[view.name]) AFTER[view.name](); }

const topBar = (p, back = 'back') => `
  <div class="topbar">
    <button class="icon" data-act="${back}" aria-label="חזרה">→</button>
    ${view.name === 'home' ? `<button class="who whobtn" data-act="pickMe" aria-label="החלפת דמות">${p.avatar} ${esc(p.name)} <small>🎭</small></button>` : `<span class="who">${p.avatar} ${esc(p.name)}</span>`}
    <span class="coins">🪙 ${p.coins}</span>
  </div>`;

/* ---------- views ---------- */
const V = {};
const AFTER = {};

V.profiles = () => `
  <header class="top">
    <h1>מילים באנגלית <span class="paw">🐾</span></h1>
    <p class="sub">מי מתרגל היום?</p>
  </header>
  <div class="grid profiles">
    ${data.profiles.map(p => `
      <button class="card profile" data-act="openProfile" data-id="${p.id}">
        <span class="avatar big">${p.avatar}</span>
        <span class="pname">${esc(p.name)}</span>
        <span class="mini">🪙 ${p.coins} · 🔥 ${streakNow(p)} · ⭐ ${knownCount(p)}</span>
      </button>`).join('')}
  </div>
  ${goalCard()}
  <div class="row center">
    <button class="btn ghost" data-act="manage">✏️ עריכת הילדים</button>
    <button class="btn ghost" data-act="parent">👨‍👩‍👧 מסך הורה</button>
  </div>
  <div class="row center"><button class="syncbadge ${syncState}" data-act="${user ? 'parent' : 'account'}">${syncLabel()}</button></div>`;

V.manage = () => `
  <div class="topbar"><button class="icon" data-act="back">→</button><span class="who">עריכת הילדים</span></div>
  <div class="lists">
    ${data.profiles.map(p => `
      <button class="card listcard" data-act="editProfile" data-id="${p.id}">
        <span class="lname">${p.avatar} ${esc(p.name)}</span><span class="mini">עריכה ←</span>
      </button>`).join('')}
  </div>
  <button class="btn primary wide" data-act="addProfile">➕ הוספת ילד</button>`;

V.profileEdit = () => {
  const d = view.draft;
  return `
  <div class="topbar"><button class="icon" data-act="back">→</button><span class="who">${d.avatar} ${esc(d.name || 'פרופיל חדש')}</span></div>
  <label class="lbl">שם</label>
  <input class="inp" data-field="name" value="${esc(d.name)}" placeholder="השם">
  <label class="lbl">בוחרים חיה</label>
  <div class="avatars">${[...new Set([...AVATARS, ...((data.profiles.find(x => x.id === d.id) || {}).stickers || [])])].map(a => `<button class="${a === d.avatar ? 'on' : ''}" data-act="pickAvatar" data-a="${a}">${a}</button>`).join('')}</div>
  <label class="check" style="margin-top:16px"><input type="checkbox" id="readHe" ${d.readHe ? 'checked' : ''}> 🔈 להקריא את ההוראות בעברית</label>
  <label class="check"><input type="checkbox" id="chOn" ${d.chOn ? 'checked' : ''}> 🔥 מצב אתגר – יורדים ${CH_PENALTY} 🪙 על יום בלי תרגול (עם יום אילוצים אחד בשבוע)</label>
  ${canSpeak && !heVoice ? '<p class="hint">ייתכן שבמכשיר הזה אין קול עברי, ואז ההקראה בעברית לא תישמע.</p>' : ''}
  <button class="btn primary wide" data-act="saveProfile">💾 שמירה</button>
  ${d.id && data.profiles.length > 1 ? `<button class="btn ghost danger wide" data-act="delProfile">${view.confirmDel ? 'בטוח? כל המילים וההתקדמות יימחקו. ללחוץ שוב' : '🗑️ מחיקת הפרופיל'}</button>` : ''}`;
};

V.settle = () => {
  const p = cur();
  const days = pendingMissed(p);
  if (!days.length) return '';
  const d = days[0];
  const capped = penaltiesInRowBefore(p, d) >= CH_MAX_DAYS;
  const free = excuseFree(p, d);
  return `
  ${topBar(p)}
  <div class="qcard">
    <div class="bigemoji">🔥</div>
    <p class="prompt">לא היה תרגול ב${dayLabel(d)}</p>
    ${capped ? `<p>כבר ירדו ${CH_MAX_DAYS} ימים ברצף, אז על היום הזה לא יורדות מטבעות. מתחילים מחדש! 💪</p>
      <button class="btn primary wide" data-act="settle" data-x="0">המשך</button>`
    : free ? `<p>מה קרה?</p>
      <button class="btn primary wide" data-act="settle" data-x="1">🛟 היה לי אילוץ (יום האילוצים של השבוע)</button>
      <button class="btn wide" data-act="settle" data-x="0">קיבלתי, ירדו לי ${CH_PENALTY} 🪙</button>`
    : `<p>יום האילוצים של אותו שבוע כבר נוצל, אז יורדים ${CH_PENALTY} 🪙.</p>
      <button class="btn primary wide" data-act="settle" data-x="0">הבנתי</button>`}
    ${days.length > 1 ? `<p class="mini">עוד ${days.length - 1} ${days.length - 1 === 1 ? 'יום' : 'ימים'} לבדוק אחרי זה</p>` : ''}
  </div>`;
};
AFTER.settle = () => { const p = cur(); if (autoSettle(p)) save(); if (!pendingMissed(p).length) go('home', { pid: view.pid }); };

V.home = () => {
  const p = cur();
  const lists = [...p.lists].reverse();
  return `
  ${topBar(p)}
  <div class="stats">
    <div class="stat"><b>🪙 ${p.coins}</b><span>מטבעות</span></div>
    <div class="stat"><b>🔥 ${streakNow(p)}</b><span>ימים ברצף</span></div>
    <div class="stat"><b>⭐ ${knownCount(p)}</b><span>מילים שלמדתי</span></div>
  </div>
  ${challengeNotice(p)}
  ${goalMini(p)}
  ${typeof youngHome === 'function' ? youngHome(p) : ''}
  <button class="btn primary wide" data-act="newList">➕ רשימת מילים חדשה</button>
  <h2>הרשימות שלי</h2>
  ${lists.length ? `<div class="lists">${lists.map(l => {
    const k = l.words.filter(w => isKnown(p, w.en)).length;
    const pct = l.words.length ? Math.round(k / l.words.length * 100) : 0;
    return `<button class="card listcard" data-act="openList" data-id="${l.id}">
      <span class="lname">${esc(l.name)}</span>
      <span class="mini">${l.words.length} מילים · ⭐ ${k}</span>
      <span class="bar"><i style="width:${pct}%"></i></span>
    </button>`;
  }).join('')}</div>` : `<div class="empty">🐣 עוד אין רשימות.<br>מוסיפים את המילים מהמחברת ומתחילים!</div>`}
  <div class="grid two">
    <button class="card feature" data-act="stickers">🎁<b>אלבום המדבקות</b><span class="mini">${p.stickers.length}/${STICKERS.length}</span></button>
    <div class="card feature soon" aria-disabled="true">🏆<b>תרגול ה-1000</b><span>בקרוב!</span></div>
  </div>`;
};

V.avatarPick = () => {
  const p = cur();
  const opts = [...new Set([...AVATARS, ...p.stickers])];
  return `
  ${topBar(p)}
  <h2>🎭 בוחרים דמות</h2>
  <p class="mini">אפשר לבחור כל חיה מהרשימה או כל מדבקה שאספת באלבום.</p>
  <div class="album">${opts.map(a => `<button class="${a === p.avatar ? 'me' : ''}" data-act="useAvatar" data-a="${a}">${a}</button>`).join('')}</div>
  <button class="btn wide" data-act="stickers" style="margin-top:16px">🎁 לאלבום המדבקות</button>`;
};

V.editList = () => {
  const p = cur(), d = view.draft;
  return `
  ${topBar(p)}
  <h2>${d.id ? 'עריכת רשימה' : 'רשימה חדשה'}</h2>
  <label class="lbl">שם הרשימה</label>
  <input class="inp" data-field="name" value="${esc(d.name)}" placeholder="למשל: הכתבה ליום ראשון">
  <button class="btn photo" data-act="photo" ${view.reading ? 'disabled' : ''}>${view.reading ? '🔍 קורא את המחברת… רגע' : '📷 צילום מהמחברת'}</button>
  <input type="file" id="photoInput" accept="image/*" hidden>
  ${d.fromPhoto ? '<div class="notice">📷 המילים נקראו מהתמונה. כדאי לעבור עליהן ולתקן לפני השמירה – זיהוי כתב יד יכול לטעות.</div>' : ''}
  ${view.photoErr ? `<div class="notice">הקריאה מהתמונה נכשלה: <span dir="ltr">${esc(view.photoErr)}</span></div>` : ''}
  <div class="tabs">
    <button class="${d.tab === 'type' ? 'on' : ''}" data-act="tab" data-tab="type">⌨️ הקלדה</button>
    <button class="${d.tab === 'paste' ? 'on' : ''}" data-act="tab" data-tab="paste">📋 הדבקת רשימה</button>
  </div>
  ${d.tab === 'type' ? `
    <div class="wordrows">
      <div class="wr head"><span>באנגלית</span><span>פירוש בעברית</span><span></span><span></span></div>
      ${d.words.map((w, i) => `
        <div class="wr">
          <input class="inp" ${ENG_ATTRS} data-field="en" data-i="${i}" value="${esc(w.en)}" placeholder="word">
          <input class="inp" data-field="he" data-i="${i}" value="${esc(w.he)}" placeholder="פירוש">
          <button class="icon" data-act="sayRow" data-i="${i}" aria-label="השמעה">🔊</button>
          <button class="icon" data-act="delRow" data-i="${i}" aria-label="מחיקה">✕</button>
        </div>`).join('')}
    </div>
    <button class="btn ghost wide" data-act="addRow">➕ עוד מילה</button>` : `
    <p class="hint">כל מילה בשורה נפרדת: המילה באנגלית, מקף והפירוש.<br>לדוגמה: <span dir="ltr">apple - תפוח</span></p>
    <textarea class="inp area" data-field="paste" placeholder="apple - תפוח&#10;dog - כלב">${esc(d.paste)}</textarea>
    <button class="btn wide" data-act="parsePaste">⬇️ הוספה לרשימה</button>`}
  <button class="btn primary wide" data-act="saveList">💾 שמירת הרשימה</button>`;
};
function challengeNotice(p) {
  if (!p.challenge || !p.challenge.on) return '';
  const t = dayStr();
  const here = p.streak.last === t && !p.challenge.hist.some(h => h.d === t), there = otherOf(p).days.has(t);
  const done = here || there;
  const ex = excuseFree(p, t) ? '🛟 יום אילוצים זמין השבוע' : '🛟 יום האילוצים של השבוע נוצל';
  return done
    ? `<div class="notice good">🔥 מצב אתגר: תרגלת היום${!here ? ' באפליקציית לוח הכפל' : ''} ✅ · ${ex}<br><span class="mini">מצב האתגר משותף לשתי האפליקציות: תרגול באחת מהן מספיק</span></div>`
    : `<div class="notice">🔥 מצב אתגר: היום עוד לא תרגלת – אם לא, יירדו ${CH_PENALTY} 🪙<br><span class="mini">${ex}</span></div>`;
}
AFTER.home = () => {
  const p = cur(); if (!p) return;
  if (autoSettle(p)) save();
  if (challengeReady() && pendingMissed(p).length) go('settle', { pid: view.pid });
};

AFTER.editList = () => {
  if (view.focusLast) {
    view.focusLast = false;
    const ins = $app.querySelectorAll('input[data-field="en"]');
    if (ins.length) ins[ins.length - 1].focus();
  }
};

V.list = () => {
  const p = cur(), l = curList();
  return `
  ${topBar(p)}
  <h2>${l.pack ? l.e + ' ' : ''}${esc(l.name)}</h2>
  <p class="mini" style="margin-top:-6px">מה מתרגלים?</p>
  <div class="modes">
    ${typeof modeButtons === 'function' ? modeButtons(p) : `
    <button class="mode m1" data-act="start" data-mode="dictation"><span>✍️</span><b>הכתבה</b><small>שומעים וכותבים</small></button>
    <button class="mode m2" data-act="start" data-mode="spelling"><span>🔤</span><b>איות</b><small>מרכיבים את המילה</small></button>
    <button class="mode m3" data-act="start" data-mode="meanings"><span>📖</span><b>פירושי מילים</b><small>מה המילה אומרת?</small></button>
    <button class="mode m4" data-act="start" data-mode="pronunciation"><span>🗣️</span><b>הגייה</b><small>שומעים ואומרים</small></button>`}
  </div>
  ${canSpeak ? '' : '<div class="notice">הדפדפן הזה לא יודע להקריא מילים. כדאי לפתוח בכרום או בספארי.</div>'}
  <label class="check"><input type="checkbox" id="onlyNew" ${view.onlyNew ? 'checked' : ''}> רק מילים שעוד לא למדתי</label>
  <h3>המילים ברשימה (${l.words.length})</h3>
  <ul class="words">
    ${l.words.map(w => `
      <li>
        ${w.e ? `<span class="wemoji">${w.e}</span>` : ''}
        <span class="en" dir="ltr">${esc(w.en)}</span>
        <span class="he">${esc(w.he)}</span>
        ${isKnown(p, w.en) ? '<span title="למדתי">⭐</span>' : ''}
        <button class="icon" data-act="say" data-text="${esc(w.en)}" aria-label="השמעה">🔊</button>
      </li>`).join('')}
  </ul>
  ${l.pack ? '' : `<div class="row">
    <button class="btn ghost" data-act="editList">✏️ עריכה</button>
    <button class="btn ghost danger" data-act="delList">${view.confirmDel ? 'בטוח? ללחוץ שוב' : '🗑️ מחיקה'}</button>
  </div>`}`;
};

/* ---------- session ---------- */
function misspell(w) {
  const lower = w.toLowerCase();
  const idx = [...lower].map((c, i) => isLetter(c) ? i : -1).filter(i => i >= 0);
  if (idx.length < 2) return null;
  const ops = [
    () => { const i = pick(idx.slice(0, -1)); const j = i + 1; if (!isLetter(lower[j]) || lower[i] === lower[j]) return null; return lower.slice(0, i) + lower[j] + lower[i] + lower.slice(j + 1); },
    () => { const i = pick(idx); return lower.slice(0, i) + lower.slice(i + 1); },
    () => { const i = pick(idx); return lower.slice(0, i + 1) + lower[i] + lower.slice(i + 1); },
    () => { const vs = idx.filter(i => 'aeiou'.includes(lower[i])); if (!vs.length) return null; const i = pick(vs); const n = pick('aeiou'.replace(lower[i], '')); return lower.slice(0, i) + n + lower.slice(i + 1); },
    () => {
      const pairs = [['ph','f'],['ck','k'],['ee','ea'],['ea','ee'],['c','k'],['k','c'],['s','c'],['y','i'],['i','y'],['er','ar'],['tion','shun'],['ou','ow'],['ai','ay'],['oo','u'],['wh','w'],['gh','g'],['le','el']];
      const opts = pairs.filter(([a]) => lower.includes(a));
      if (!opts.length) return null;
      const [a, b] = pick(opts); const at = lower.indexOf(a);
      return lower.slice(0, at) + b + lower.slice(at + a.length);
    }
  ];
  for (let t = 0; t < 10; t++) { const m = ops[rand(ops.length)](); if (m && m !== lower && /[a-z]/.test(m)) return m; }
  return null;
}
function misspellings(w, n) {
  const out = new Set();
  for (let t = 0; t < 60 && out.size < n; t++) { const m = misspell(w); if (m && norm(m) !== norm(w)) out.add(m); }
  return [...out];
}

function buildQuestion(s) {
  const item = s.queue[s.idx];
  const w = item.en;
  const chars = [...w];
  if (typeof youngQuestion === 'function') { const yq = youngQuestion(s, item); if (yq) return yq; }
  if (s.mode === 'dictation') return { kind: 'dict', typed: '', hint: false };
  if (s.mode === 'pronunciation') return { kind: 'say' };
  if (s.mode === 'meanings') {
    const dirEnHe = Math.random() < 0.5;
    const pool = shuffle(s.pool.filter(x => norm(x.en) !== norm(w) && x.he && norm(x.he) !== norm(item.he))).slice(0, 3);
    const options = shuffle([item, ...pool]).map(x => dirEnHe ? x.he : x.en);
    return { kind: 'mean', dirEnHe, options, answer: dirEnHe ? item.he : item.en, chosen: null };
  }
  // spelling
  const letterIdx = chars.map((c, i) => isLetter(c) ? i : -1).filter(i => i >= 0);
  const types = letterIdx.length >= 3 ? ['scramble', 'missing', 'choose'] : ['choose', 'scramble'];
  let type = pick(types);
  if (type === 'choose') {
    const wrongs = misspellings(w, 2);
    if (wrongs.length === 2) return { kind: 'choose', options: shuffle([w, ...wrongs]), chosen: null };
    type = letterIdx.length >= 2 ? 'scramble' : 'missing';
  }
  if (type === 'scramble' && letterIdx.length >= 2) {
    let order = shuffle(letterIdx);
    for (let t = 0; t < 8 && order.map(i => chars[i]).join('').toLowerCase() === letterIdx.map(i => chars[i]).join('').toLowerCase(); t++) order = shuffle(letterIdx);
    const tiles = order.map((i, k) => ({ id: k, ch: chars[i].toLowerCase(), used: false }));
    return { kind: 'build', mode: 'scramble', chars, slots: letterIdx, fill: {}, tiles };
  }
  // missing letters
  const nBlank = Math.max(1, Math.min(letterIdx.length - 1, Math.round(letterIdx.length * 0.4))) || 1;
  const blanks = shuffle(letterIdx).slice(0, nBlank).sort((a, b) => a - b);
  const extra = [];
  const abc = 'abcdefghijklmnopqrstuvwxyz';
  while (extra.length < 2) { const c = pick(abc); if (!blanks.some(i => chars[i].toLowerCase() === c) && !extra.includes(c)) extra.push(c); }
  const tiles = shuffle([...blanks.map(i => chars[i].toLowerCase()), ...extra]).map((ch, k) => ({ id: k, ch, used: false }));
  return { kind: 'build', mode: 'missing', chars, slots: blanks, fill: {}, tiles };
}

function startSession(mode, words) {
  const p = cur();
  let ws = words.filter(w => w.en);
  if (mode === 'meanings') {
    ws = ws.filter(w => w.he);
    if (!ws.length) { toast('כדי לתרגל פירושים צריך להוסיף לרשימה פירוש בעברית'); return; }
  }
  const l = curList();
  let pool = (l ? l.words : ws).filter(w => w.he);
  if (pool.length < 4) pool = allWords(p).filter(w => w.he);
  const s = {
    mode, queue: shuffle(ws).map(w => ({ en: w.en.trim(), he: (w.he || '').trim(), e: w.e || '', retry: false })),
    idx: 0, total: ws.length, firstTry: 0, coins: 0, wrong: [], pool, answered: false, ok: null, spoken: -1
  };
  s.q = buildQuestion(s);
  go('session', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew, s });
}

function answer(ok) {
  const s = view.s, p = cur(), item = s.queue[s.idx];
  if (s.answered) return;
  s.answered = true; s.ok = ok;
  const wasKnown = isKnown(p, item.en);
  record(p, item.en, ok);
  s.learnedNow = false;
  if (ok) {
    const gain = wasKnown ? COIN_KNOWN : item.retry ? COIN_RETRY : COIN_FIRST;
    s.gain = gain; s.coins += gain; p.coins += gain;
    if (!wasKnown && isKnown(p, item.en)) {
      s.learnedNow = true; s.coins += COIN_LEARNED; p.coins += COIN_LEARNED;
      s.learned = (s.learned || 0) + 1;
    }
    if (!item.retry) s.firstTry++;
    soundGood(); cheer();
    if (p.readHe) setTimeout(() => speakSeq([[pick(PRAISE), 'he']]), 300);
  } else {
    if (!item.retry) { s.queue.push({ ...item, retry: true }); }
    if (!s.wrong.some(x => norm(x.en) === norm(item.en))) s.wrong.push({ en: item.en, he: item.he });
    if (s.q.kind !== 'whatis') soundBad();
    setTimeout(() => p.readHe ? speakSeq([[s.q.kind === 'whatis' ? 'לא נורא! ככה אומרים:' : 'כמעט! ככה אומרים:', 'he'], [item.en, 'en']]) : speak(item.en), 350);
  }
  save(); render();
}

function nextQ() {
  const s = view.s;
  s.idx++;
  if (s.idx >= s.queue.length) return finish();
  s.answered = false; s.ok = null; s.gain = 0;
  s.q = buildQuestion(s);
  render();
}

function finish() {
  const s = view.s, p = cur();
  s.finishBonus = finishBonus(s.total);
  p.coins += s.finishBonus; s.coins += s.finishBonus;
  s.streakBonus = bumpStreak(p); s.coins += s.streakBonus;
  const l = curList();
  p.log.push({ t: Date.now(), mode: s.mode, list: l ? l.name : '', total: s.total, first: s.firstTry });
  if (p.log.length > 300) p.log = p.log.slice(-300);
  save();
  go('summary', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew, s });
}

function diffHtml(typed, correct) {
  const t = [...norm(typed)];
  return [...correct].map((c, i) => (t[i] || '') === c.toLowerCase() ? esc(c) : `<span class="miss">${esc(c)}</span>`).join('');
}

function builtWord(q) { return q.chars.map((c, i) => q.slots.includes(i) ? (q.fill[i] != null ? q.tiles[q.fill[i]].ch : '') : c).join(''); }

V.session = () => {
  const p = cur(), s = view.s, item = s.queue[s.idx], q = s.q;
  const pct = Math.round(s.idx / s.queue.length * 100);
  const P = (t, deco = '') => { s.promptText = t; return `<p class="prompt">${esc(t)}${deco}${p.readHe ? ' <button class="saybtn" data-act="sayPrompt" aria-label="הקראת ההוראה">🔈</button>' : ''}</p>`; };
  const speakRow = `<div class="speak-row"><button class="speak" data-act="sayCur" aria-label="השמעה">🔊</button><button class="speak slow" data-act="sayCurSlow" aria-label="השמעה לאט">🐢</button></div>`;
  let body = '';

  if (q.kind === 'dict') {
    body = `
      ${P('מקשיבים וכותבים את המילה באנגלית')}
      ${speakRow}
      ${item.he ? (q.hint || s.answered ? `<p class="meaning">${esc(item.he)}</p>` : `<button class="link" data-act="hint">💡 מה הפירוש?</button>`) : ''}
      <input id="ans" class="inp answer" ${ENG_ATTRS} value="${esc(q.typed)}" ${s.answered ? 'disabled' : ''} placeholder="...">
      ${s.answered ? '' : `<button class="btn primary wide" data-act="checkDict">בדיקה ✔️</button>`}`;
  } else if (q.kind === 'build') {
    const slotsHtml = q.chars.map((c, i) => {
      if (q.slots.includes(i)) {
        const f = q.fill[i];
        return `<button class="slot ${f != null ? 'f' : ''}" data-act="unslot" data-i="${i}" ${s.answered ? 'disabled' : ''}>${f != null ? esc(q.tiles[f].ch) : ''}</button>`;
      }
      return c === ' ' ? '<span class="gap"></span>' : `<span class="fixed">${esc(c.toLowerCase())}</span>`;
    }).join('');
    body = `
      ${P(q.mode === 'scramble' ? 'מסדרים את האותיות למילה' : 'משלימים את האותיות החסרות')}
      ${speakRow}
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      <div class="slots" dir="ltr">${slotsHtml}</div>
      ${s.answered ? '' : `<div class="tiles" dir="ltr">${q.tiles.map(t => `<button class="tile ${t.used ? 'used' : ''}" data-act="tile" data-t="${t.id}" ${t.used ? 'disabled' : ''}>${esc(t.ch)}</button>`).join('')}</div>`}`;
  } else if (q.kind === 'choose') {
    body = `
      ${P('איך כותבים נכון?')}
      ${speakRow}
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      <div class="options" dir="ltr">${q.options.map((o, i) => {
        const cls = s.answered ? (norm(o) === norm(item.en) ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
        return `<button class="opt ${cls}" data-act="choose" data-i="${i}" ${s.answered ? 'disabled' : ''}>${esc(o)}</button>`;
      }).join('')}</div>`;
  } else if (q.kind === 'mean') {
    body = q.dirEnHe ? `
      ${P('מה הפירוש?')}
      <div class="bigword" dir="ltr">${esc(item.en)}</div>
      <div class="speak-row"><button class="speak slow" data-act="sayCur" aria-label="השמעה">🔊</button></div>` : `
      ${P('איך אומרים באנגלית?')}
      <div class="bigword">${esc(item.he)}</div>`;
    body += `<div class="options" ${q.dirEnHe ? '' : 'dir="ltr"'}>${q.options.map((o, i) => {
      const cls = s.answered ? (norm(o) === norm(q.answer) ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
      return `<button class="opt ${cls}" data-act="mean" data-i="${i}" ${s.answered ? 'disabled' : ''}>${esc(o)}</button>`;
    }).join('')}</div>`;
  } else if (q.kind === 'say') {
    body = `
      ${P('מקשיבים ואומרים בקול', ' 🗣️')}
      <div class="bigword" dir="ltr">${esc(item.en)}</div>
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      ${speakRow}
      <button class="btn primary wide" id="saidBtn" data-act="said" ${q.heard || !canSpeak ? '' : 'disabled'}>🎤 אמרתי!</button>
      ${q.heard || !canSpeak ? '' : '<p class="mini">קודם מקשיבים 👂</p>'}`;
  } else if (typeof youngBody === 'function') {
    body = youngBody(s, item, q, P, speakRow);
  }

  let fb = '';
  if (s.answered) {
    const yfb = typeof youngFeedback === 'function' ? youngFeedback(s, item, q) : null;
    fb = yfb ? yfb : s.ok
      ? `<div class="fb good">${pick(PRAISE)} +${s.gain} 🪙${s.learnedNow ? `<span class="learned">⭐ המילה נלמדה! +${COIN_LEARNED} 🪙</span>` : ''}</div>`
      : `<div class="fb bad">כמעט! ככה כותבים:
           <span class="correctword">${q.kind === 'dict' ? diffHtml(q.typed, item.en) : q.kind === 'build' ? diffHtml(builtWord(q), item.en) : esc(q.kind === 'mean' && q.dirEnHe ? item.he : item.en)}</span>
           <span class="mini">המילה תחזור שוב בסוף 🔁</span></div>`;
    fb += `<button class="btn primary wide" data-act="next" id="nextBtn">${s.idx + 1 >= s.queue.length ? 'לסיום 🏁' : 'הבא ←'}</button>`;
  }

  return `
    <div class="topbar">
      <button class="icon" data-act="quit" aria-label="יציאה">✕</button>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <span class="coins">🪙 ${p.coins}</span>
    </div>
    <p class="mini" style="text-align:center;margin:4px 0 0">${MODE_NAMES[s.mode]} · ${Math.min(s.idx + 1, s.queue.length)}/${s.queue.length}</p>
    <div class="qcard">${body}${fb}</div>`;
};
AFTER.session = () => {
  const s = view.s, item = s.queue[s.idx];
  if (!s.answered && s.spoken !== s.idx) {
    s.spoken = s.idx;
    const needs = s.mode !== 'meanings' || s.q.dirEnHe;
    const onHeard = s.q.kind === 'say' ? markHeard : null;
    if (typeof youngSpeak === 'function' && youngSpeak(s, item, cur())) { /* נאמר במשחק של הצעירים */ }
    else if (cur().readHe) speakSeq([[s.promptText, 'he'], needs ? [item.en, 'en', onHeard] : [item.he, 'he']]);
    else if (needs) speak(item.en, false, onHeard);
  }
  const ans = document.getElementById('ans');
  if (ans && !s.answered) { ans.focus(); const v = ans.value; ans.value = ''; ans.value = v; }
  const nb = document.getElementById('nextBtn');
  if (nb) nb.focus({ preventScroll: true });
};

function nextStreakHint(p) {
  const n = streakNow(p);
  for (let k = n + 1; k <= n + 7; k++) { const b = STREAK_BONUS(k); if (b) return `<p class="mini">עוד ${k - n} ${k - n === 1 ? 'יום' : 'ימים'} ברצף ← בונוס ${b} 🪙</p>`; }
  return '';
}
V.summary = () => {
  const p = cur(), s = view.s;
  const say = s.mode === 'pronunciation' || s.mode === 'parrot';
  const ratio = s.total ? s.firstTry / s.total : 1;
  const stars = say ? '🌟🌟🌟' : ratio === 1 ? '🌟🌟🌟' : ratio >= 0.7 ? '🌟🌟' : '🌟';
  return `
  <div class="summary">
    <div class="bigemoji">${stars}</div>
    <h2>${ratio === 1 || say ? 'מושלם! ' : ''}סיימנו ${MODE_NAMES[s.mode]}!</h2>
    ${say ? `<p>תרגלנו ${s.total} מילים בקול 🗣️</p>` : `<p><b>${s.firstTry}</b> מתוך <b>${s.total}</b> נכונות כבר בפעם הראשונה</p>`}
    <p>🪙 +${s.coins} מטבעות (כולל ${s.finishBonus} בונוס סיום)</p>
    ${s.learned ? `<p>⭐ ${s.learned} מילים חדשות נלמדו!</p>` : ''}
    <p>🔥 ${streakNow(p)} ימים ברצף${s.streakBonus ? ` · <b>בונוס רצף +${s.streakBonus} 🪙</b>` : ''}</p>
    ${nextStreakHint(p)}
    ${s.wrong.length ? `
      <h3>מילים לחזור עליהן</h3>
      <div class="chips" dir="ltr">${s.wrong.map(w => `<span class="chip">${esc(w.en)}</span>`).join('')}</div>
      <button class="btn primary wide" data-act="retryWrong">🔁 לתרגל שוב רק אותן</button>` : ''}
    <div class="row">
      <button class="btn" data-act="backToList">📋 לרשימה</button>
      <button class="btn" data-act="stickers">🎁 למדבקות</button>
    </div>
  </div>`;
};

V.stickers = () => {
  const p = cur();
  const left = STICKERS.filter(x => !p.stickers.includes(x));
  const price = stickerPrice(p);
  return `
  ${topBar(p)}
  <h2>🎁 אלבום המדבקות</h2>
  <p class="mini">אוספים את כל ${STICKERS.length} החיות! כל מדבקה מתייקרת קצת (עד ${STICKER_MAX} 🪙).<br>נוגעים במדבקה שכבר יש ← היא הופכת לדמות שלי.</p>
  ${view.got ? `<div class="reveal">${view.got}</div><p style="text-align:center;font-weight:700">מדבקה חדשה באלבום!</p>` : ''}
  <button class="btn primary wide" data-act="buySticker" ${p.coins < price || !left.length ? 'disabled' : ''}>
    ${left.length ? (p.coins < price ? `צריך עוד ${price - p.coins} 🪙 למדבקה הבאה (${price})` : `מדבקת הפתעה · ${price} 🪙`) : 'כל האלבום נאסף! 🏆'}
  </button>
  ${view.got ? `<button class="btn wide" data-act="useAvatar" data-a="${view.got}">${view.got} להפוך לדמות שלי</button>` : ''}
  <p class="mini" style="text-align:center">${p.stickers.length}/${STICKERS.length} באלבום</p>
  <div class="album">${STICKERS.map(x => p.stickers.includes(x) ? `<button class="${x === p.avatar ? 'me' : ''}" data-act="useAvatar" data-a="${x}">${x}</button>` : '<div class="no">?</div>').join('')}</div>`;
};

function markHeard() {
  const s = view.s;
  if (view.name !== 'session' || !s || !s.q || s.q.kind !== 'say' || s.q.heard) return;
  s.q.heard = true;
  const b = document.getElementById('saidBtn'); if (b) { b.disabled = false; const h = b.nextElementSibling; if (h && h.classList.contains('mini')) h.remove(); }
}


/* ---------- 🥚 ביצת הפתעה: חשיפת מדבקה חדשה ---------- */
function ac() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
  catch (e) { return null; }
}
let noiseBuf = null;
function noise() {
  const a = ac(); if (!a) return null;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = a.createBufferSource(); src.buffer = noiseBuf; return src;
}
function burst(freq, type, dur, vol, q = 1) {
  const a = ac(), src = noise(); if (!a || !src) return;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(), t = a.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(a.destination); src.start(t); src.stop(t + dur + 0.05);
}
function drumHit(vol) {
  burst(1800, 'bandpass', 0.09, vol, 0.7);                       // שירה של תוף סנר
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
  g.gain.setValueAtTime(vol * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.12);
}
const sfxCrack = lvl => { burst(3200, 'bandpass', 0.05, 0.5, 2); setTimeout(() => burst(2400, 'bandpass', 0.06, 0.35 + lvl * 0.1, 2), 40); };
const sfxCrash = () => { burst(5000, 'highpass', 1.6, 0.35); burst(300, 'lowpass', 0.4, 0.5); };
const sfxFanfare = () => setTimeout(() => tone([523, 659, 784, 1047, 1319], 0.16), 120);
const buzz = pat => { try { navigator.vibrate && navigator.vibrate(pat); } catch (e) { /* ignore */ } };
let rollTimer = null;
function stopRoll() { clearTimeout(rollTimer); rollTimer = null; }
function startRoll() {
  stopRoll();
  const tick = () => {
    if (view.name !== 'hatch' || view.taps >= 3) return stopRoll();
    drumHit(0.10 + 0.07 * view.taps);
    rollTimer = setTimeout(tick, [150, 95, 55][view.taps] || 55);
  };
  tick();
}
const HATCH_TITLES = ['לוחצים על הביצה! 👆', 'היא זזה... עוד! 👀', 'עוד פעם אחת!! 😮'];
const CRACKS = ['', '<path d="M62 52 L74 72 L63 86 L77 104"/>', '<path d="M62 52 L74 72 L63 86 L77 104"/><path d="M104 78 L94 96 L107 110 L96 130 L104 142"/>'];
V.hatch = () => {
  const done = view.taps >= 3;
  if (done) return `
  <div class="hatch done">
    <div class="shells" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + rand(20)}deg;--d:${110 + rand(90)}px;--r:${rand(540) - 270}deg"></i>`).join('')}</div>
    <div class="newsticker">${view.got}</div>
    <h2>מדבקה חדשה! 🎉</h2>
    <button class="btn primary wide" data-act="useAvatar" data-a="${view.got}">${view.got} להפוך לדמות שלי</button>
    <button class="btn wide" data-act="hatchAlbum">🎁 לאלבום המדבקות</button>
  </div>`;
  return `
  <div class="hatch">
    <button class="skip" data-act="hatchSkip">דלג ⏭</button>
    <p class="hatch-title">${HATCH_TITLES[view.taps]}</p>
    <button class="egg lvl${view.taps}" data-act="hatchTap" aria-label="לפתוח את הביצה">
      <svg class="cracks" viewBox="0 0 160 210" aria-hidden="true">${CRACKS[view.taps]}</svg>
    </button>
    <div class="taps">${[0, 1, 2].map(i => `<i class="${i < view.taps ? 'on' : ''}"></i>`).join('')}</div>
  </div>`;
};
AFTER.hatch = () => {
  if (view.taps >= 3) {
    const box = document.querySelector('.hatch.done'); if (!box) return;
    const colors = ['#ff8a65', '#6cc4f0', '#ffd166', '#62d2a2', '#b39ddb', '#ff6b9a'];
    for (let i = 0; i < 60; i++) {
      const c = document.createElement('span'); c.className = 'confetti';
      c.style.cssText = `left:${rand(100)}%;background:${pick(colors)};--x:${rand(160) - 80}px;--r:${rand(720)}deg;animation-delay:${rand(400)}ms;animation-duration:${1400 + rand(1200)}ms`;
      box.appendChild(c);
    }
    return;
  }
  if (!rollTimer) startRoll();
  const p = cur(); if (p && p.readHe) speakSeq([[HATCH_TITLES[view.taps].replace(/[^\u0590-\u05FF\s!.]/g, ''), 'he']]);
};

/* ---------- account / parent ---------- */
let parentUnlocked = false;
const daysAgoText = t => {
  if (!t) return 'אין עדיין תרגול';
  const d0 = new Date(dayStr()).getTime(), d1 = new Date(dayStr(new Date(t))).getTime();
  const n = Math.round((d0 - d1) / 864e5);
  return n <= 0 ? 'תרגול אחרון: היום' : n === 1 ? 'תרגול אחרון: אתמול' : `תרגול אחרון: לפני ${n} ימים`;
};

V.account = () => `
  <div class="topbar"><button class="icon" data-act="back" aria-label="חזרה">→</button><span class="who">☁️ חיבור המכשיר למשפחה</span></div>
  ${!sb ? '<div class="notice">אין כרגע חיבור לשרת. אפשר להמשיך לתרגל – הכול נשמר במכשיר.</div>' : user ? `
    <div class="card" style="align-items:stretch;text-align:right">
      <b>✅ המכשיר הזה מחובר למשפחה</b>
      <span class="mini">חשבון: <span dir="ltr">${esc(user.email || '')}</span></span>
      <span class="syncbadge ${syncState}">${syncLabel()}</span>
    </div>
    <button class="btn primary wide" data-act="pairNew">📱 חיבור מכשיר חדש</button>
    <button class="btn wide" data-act="syncNow">🔄 סנכרון עכשיו</button>
    <button class="btn ghost danger wide" data-act="logout">ניתוק המכשיר הזה</button>` : `
    <p>כשהמכשיר מחובר, המילים, המטבעות והמדבקות של כל הילדים זהים בכל המכשירים בבית.</p>
    <div class="qcard">
      <p class="prompt">🔑 מקלידים קוד חיבור</p>
      <p class="hint">את הקוד מקבלים במכשיר שכבר מחובר:<br>מסך הורה ← 📱 חיבור מכשיר חדש</p>
      <input class="inp answer paircode-in" id="paircode" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" dir="ltr" placeholder="······">
      <button class="btn primary wide" data-act="redeemCode">חיבור</button>
    </div>
    <details class="pw" ${view.sent ? 'open' : ''}>
      <summary>זה המכשיר הראשון של המשפחה? כניסה עם מייל</summary>
      <label class="lbl">המייל של ההורה</label>
      <input class="inp" id="email" type="email" dir="ltr" autocomplete="email" inputmode="email" value="${esc(view.email || '')}" placeholder="name@example.com">
      ${view.sent ? `<div class="fb good">📬 ${esc(view.sentMsg || 'שלחנו קישור כניסה')}<br><span dir="ltr">${esc(view.sent)}</span></div>` : ''}
      <button class="btn wide" data-act="sendLink">📧 שלחו לי קישור כניסה</button>
    </details>`}
  ${view.err ? `<div class="notice">${esc(view.err)}</div>` : ''}`;
AFTER.account = () => { const el = document.getElementById('paircode'); if (el && !('ontouchstart' in window)) el.focus(); };

let pairTimer = null;
function qrSvg(text) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
  catch (e) { return ''; }
}
const pairLink = code => APP_URL + '?pair=' + code;
function pairLeftText() {
  const left = Math.max(0, Math.round((view.until - Date.now()) / 1000));
  return left ? `תקף עוד ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · לחיבור של מכשיר אחד` : 'הקוד פג תוקף – יוצרים קוד חדש';
}
V.pairing = () => {
  const code = view.code || '', link = pairLink(code);
  const wa = 'https://wa.me/?text=' + encodeURIComponent(`לחיבור אפליקציית המילים למשפחה – לוחצים על הקישור:\n${link}\n\nאו פותחים את האפליקציה ומקלידים את הקוד: ${code}\n(תקף ל-10 דקות)`);
  return `
  <div class="topbar"><button class="icon" data-act="back" aria-label="חזרה">→</button><span class="who">📱 חיבור מכשיר חדש</span></div>
  <div class="qcard">
    <p class="prompt">במכשיר החדש סורקים במצלמה</p>
    <div class="qr">${qrSvg(link)}</div>
    <p class="mini">או פותחים בו את האפליקציה ← "☁️ חיבור לסנכרון" ומקלידים:</p>
    <div class="paircode" dir="ltr">${esc(code.slice(0, 3))} ${esc(code.slice(3))}</div>
    <p class="mini" id="pairLeft">${pairLeftText()}</p>
    <a class="btn primary wide wa" href="${wa}" target="_blank" rel="noopener">💬 שליחה בוואטסאפ</a>
    <button class="btn wide" data-act="pairNew">🔄 קוד חדש</button>
  </div>
  <p class="hint">כל קוד מחבר מכשיר אחד בלבד. למכשיר נוסף יוצרים קוד חדש.</p>`;
};
AFTER.pairing = () => {
  clearInterval(pairTimer);
  pairTimer = setInterval(() => {
    if (view.name !== 'pairing') { clearInterval(pairTimer); return; }
    const el = document.getElementById('pairLeft'); if (el) el.textContent = pairLeftText();
    if (Date.now() > view.until) clearInterval(pairTimer);
  }, 1000);
};
let redeeming = false;
async function redeemCode(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 6) return toast('הקוד הוא 6 ספרות');
  if (!sb) return toast('אין חיבור לשרת');
  if (redeeming) return;
  redeeming = true;
  try { await doRedeem(code); } finally { redeeming = false; }
}
async function doRedeem(code) {
  toast('מחבר…');
  const { data: res, error } = await sb.functions.invoke('pair', { body: { action: 'redeem', code } });
  if (error || !res || !res.token_hash) {
    let e = ''; try { e = (await error.context.json()).error; } catch (x) { /* ignore */ }
    return toast(e === 'too_many' ? 'יותר מדי ניסיונות – נסו שוב בעוד כמה דקות' : 'הקוד לא נכון או שפג תוקפו');
  }
  const { error: ve } = await sb.auth.verifyOtp({ token_hash: res.token_hash, type: 'email' });
  if (ve) return toast('החיבור נכשל – בקשו קוד חדש');
  toast('המכשיר חובר למשפחה! ☁️');
}

function pinView() {
  const setting = !data.family.pin || view.changing;
  return `
  <div class="topbar"><button class="icon" data-act="back" aria-label="חזרה">→</button><span class="who">👨‍👩‍👧 מסך הורה</span></div>
  <div class="qcard">
    <p class="prompt">${setting ? 'בוחרים קוד הורה בן 4 ספרות' : 'מקלידים את קוד ההורה'}</p>
    <input class="inp answer" id="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" dir="ltr">
    ${setting ? '<p class="mini">ושוב, לאישור:</p><input class="inp answer" id="pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" dir="ltr">' : ''}
    <button class="btn primary wide" data-act="pinSubmit">${setting ? 'שמירת הקוד' : 'כניסה'}</button>
  </div>`;
}
AFTER.parent = () => { const el = document.getElementById('pin'); if (el) el.focus(); };

function kidCard(p) {
  const ws = allWords(p), known = ws.filter(w => isKnown(p, w.en)).length;
  const last = p.log.length ? p.log[p.log.length - 1].t : null;
  const wk = p.log.filter(x => x.t > Date.now() - 7 * 864e5);
  const graded = wk.filter(x => x.mode !== 'pronunciation');
  const tot = graded.reduce((a, x) => a + x.total, 0), first = graded.reduce((a, x) => a + x.first, 0);
  const acc = tot ? Math.round(first / tot * 100) : null;
  const modes = Object.keys(MODE_NAMES).map(m => [m, wk.filter(x => x.mode === m).length]).filter(x => x[1]);
  const hard = Object.entries(p.stats).filter(([k, v]) => v.w > 0 && !isKnown(p, k))
    .sort((a, b) => (b[1].w - b[1].c * 0.5) - (a[1].w - a[1].c * 0.5)).slice(0, 6);
  return `
  <div class="card kid">
    <div class="kidhead"><span class="avatar">${p.avatar}</span><b>${esc(p.name)}</b><span class="mini">${daysAgoText(last)}</span></div>
    <div class="stats small">
      <div class="stat"><b>⭐ ${known}/${ws.length}</b><span>מילים שנלמדו</span></div>
      <div class="stat"><b>🔥 ${streakNow(p)}</b><span>ימים ברצף</span></div>
      <div class="stat"><b>🪙 ${p.coins}</b><span>מטבעות</span></div>
    </div>
    <p>השבוע: <b>${wk.length}</b> סשנים${acc != null ? ` · <b>${acc}%</b> נכון כבר בפעם הראשונה` : ''}</p>
    ${p.challenge && p.challenge.on ? (() => { const c = chWeekSummary(p); return `<p class="mini">🔥 מצב אתגר · השבוע: ${c.pen} קנסות, ${c.exc} ימי אילוצים</p>`; })() : ''}
    ${modes.length ? `<div class="chips">${modes.map(([m, n]) => `<span class="chip">${MODE_NAMES[m]} ×${n}</span>`).join('')}</div>` : ''}
    ${hard.length ? `<p class="mini">מילים לחזק:</p><div class="chips" dir="ltr">${hard.map(([k, v]) => `<span class="chip">${esc(k)} <small class="bad">✗${v.w}</small></span>`).join('')}</div>` : '<p class="mini">אין עדיין מילים שצריך לחזק 👍</p>'}
  </div>`;
}

function voiceSettings() {
  if (!canSpeak) return '<div class="notice">הדפדפן הזה לא יודע להקריא. כדאי לפתוח בכרום או בספארי.</div>';
  const en = enVoices(), he = heVoices();
  const opt = (v, cur) => `<option value="${esc(v.name)}" ${cur && cur.name === v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`;
  return `
  <div class="card voicecard">
    <b>🔊 הקולות במכשיר הזה</b>
    <span class="mini">כל מכשיר בוחר בנפרד. הקול המומלץ נבחר אוטומטית – אפשר להחליף ולשמוע.</span>
    <label class="lbl">מבטא מועדף (לכל המשפחה)</label>
    <div class="tabs accent">
      <button class="${data.family.accent !== 'uk' ? 'on' : ''}" data-act="setAccent" data-a="us">🇺🇸 אמריקאי</button>
      <button class="${data.family.accent === 'uk' ? 'on' : ''}" data-act="setAccent" data-a="uk">🇬🇧 בריטי</button>
    </div>
    <label class="lbl">הקול באנגלית במכשיר הזה ${savedVoices().en ? '<span class="mini">(נבחר ידנית · <button class="link" data-act="voiceAuto">חזרה לבחירה אוטומטית</button>)</span>' : '<span class="mini">(נבחר אוטומטית)</span>'}</label>
    <div class="vrow"><select class="inp" id="voiceEn">${en.map(v => opt(v, enVoice)).join('') || '<option>אין קול אנגלי</option>'}</select>
      <button class="icon" data-act="voiceTest" data-l="en" aria-label="השמעה">🔊</button></div>
    <label class="lbl">עברית (להקראת הוראות)</label>
    <div class="vrow"><select class="inp" id="voiceHe">${he.map(v => opt(v, heVoice)).join('') || '<option>אין קול עברי במכשיר</option>'}</select>
      <button class="icon" data-act="voiceTest" data-l="he" aria-label="השמעה">🔊</button></div>
    <details class="pw"><summary>איך מקבלים קול טוב יותר?</summary>
      <p class="hint"><b>אייפון/אייפד:</b> הגדרות ← נגישות ← תוכן מוקרא ← קולות ← אנגלית, ומורידים קול שמסומן "משופר" או "פרימיום" (למשל Ava). אחרי ההורדה הוא יופיע כאן.<br>
      <b>אנדרואיד:</b> הגדרות ← פלט טקסט לדיבור ← מנוע Google ← התקנת נתוני קול ← אנגלית (ארה״ב).<br>
      <b>מחשב:</b> בדפדפן Edge יש קולות "Natural" מצוינים; בכרום – "Google US English".</p>
    </details>
  </div>`;
}

V.parent = () => {
  if (!parentUnlocked || view.changing) return pinView();
  return `
  <div class="topbar"><button class="icon" data-act="back" aria-label="חזרה">→</button><span class="who">👨‍👩‍👧 מסך הורה</span></div>
  <div class="row center"><button class="syncbadge ${syncState}" data-act="account">${syncLabel()}</button></div>
  ${user ? '<button class="btn primary wide" data-act="pairNew">📱 חיבור מכשיר חדש</button>' : '<button class="btn primary wide" data-act="account">☁️ חיבור המכשיר הזה למשפחה</button>'}
  <div class="lists" style="margin-top:12px">${data.profiles.map(kidCard).join('')}</div>
  ${typeof youngSettings === 'function' ? youngSettings() : ''}
  ${voiceSettings()}
  <div class="row">
    <button class="btn ghost" data-act="changePin">🔑 שינוי קוד הורה</button>
    <button class="btn ghost" data-act="account">☁️ חשבון וסנכרון</button>
  </div>`;
};

/* ---------- actions ---------- */
const BACK = { hatch: 'stickers', settle: 'profiles', avatarPick: 'home', manage: 'profiles', profileEdit: 'manage', home: 'profiles', editList: null, list: 'home', stickers: 'home', summary: 'list' };
const A = {

  account() { go('account', { from: view.name }); },
  photo() {
    if (!sb || !user) return toast('כדי לצלם צריך קודם להתחבר: מסך הורה ← חשבון וסנכרון');
    const inp = document.getElementById('photoInput'); if (inp) inp.click();
  },
  parent() { go('parent'); },
  async sendLink() {
    const email = readEmail(); if (!email) return;
    view.err = ''; view.sent = null; render(); toast('שולח…');
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: APP_URL } });
    if (error) view.err = 'לא הצלחתי לשלוח את המייל: ' + error.message;
    else { view.sent = email; view.sentMsg = 'שלחנו קישור כניסה. פותחים את המייל במכשיר הזה ולוחצים על הקישור.'; }
    render();
  },
  async pairNew() {
    if (!sb || !user) return toast('צריך שהמכשיר הזה יהיה מחובר');
    const from = view.name === 'pairing' ? view.from : view.name;
    toast('יוצר קוד…');
    const { data: res, error } = await sb.functions.invoke('pair', { body: { action: 'create' } });
    if (error || !res || !res.code) return toast('לא הצלחתי ליצור קוד – נסו שוב');
    go('pairing', { from, code: res.code, until: Date.now() + (res.expires_in || 600) * 1000 });
  },
  redeemCode() { redeemCode((document.getElementById('paircode') || {}).value); },
  async logout() { await sb.auth.signOut(); parentUnlocked = false; toast('התנתקת – הנתונים נשארו במכשיר'); go('profiles'); },
  syncNow() { pull(true); },
  pinSubmit() {
    const a = (document.getElementById('pin') || {}).value || '';
    const b = (document.getElementById('pin2') || {}).value;
    if (!/^\d{4}$/.test(a)) return toast('הקוד הוא 4 ספרות');
    if (!data.family.pin || view.changing) {
      if (a !== b) return toast('שני הקודים לא זהים');
      data.family = { ...data.family, pin: a, updatedAt: Date.now() }; data.familyDirty = true; persist(); schedulePush();
      parentUnlocked = true; view.changing = false; toast('הקוד נשמר 🔑'); return render();
    }
    if (a !== data.family.pin) { toast('קוד לא נכון'); const el = document.getElementById('pin'); if (el) { el.value = ''; el.focus(); } return; }
    parentUnlocked = true; render();
  },
  changePin() { view.changing = true; render(); },
  setAccent(el) {
    const a = el.dataset.a === 'uk' ? 'uk' : 'us';
    if (data.family.accent === a) return;
    data.family = { ...data.family, accent: a, updatedAt: Date.now() }; data.familyDirty = true;
    const sv = savedVoices(); delete sv.en; try { localStorage.setItem(VOICE_KEY, JSON.stringify(sv)); } catch (x) { /* ignore */ }
    pickVoice(); persist(); schedulePush(); render();
    A.voiceTest({ dataset: { l: 'en' } });
    toast(a === 'uk' ? '🇬🇧 מבטא בריטי נבחר לכל המשפחה' : '🇺🇸 מבטא אמריקאי נבחר לכל המשפחה');
  },
  voiceAuto() {
    const sv = savedVoices(); delete sv.en; try { localStorage.setItem(VOICE_KEY, JSON.stringify(sv)); } catch (x) { /* ignore */ }
    pickVoice(); render(); A.voiceTest({ dataset: { l: 'en' } });
  },
  voiceTest(el) {
    if (el.dataset.l === 'he') speakSeq([['שלום! ככה נשמעות ההוראות בעברית.', 'he']]);
    else speakSeq([['Hello! apple, beautiful, tomorrow, breakfast.', 'en']]);
  },
  sayRow(el) { const w = view.draft && view.draft.words[+el.dataset.i]; if (w && w.en.trim()) speak(w.en.trim()); },
  back() {
    if (view.name === 'pairing') return go(view.from === 'account' ? 'account' : 'parent', { from: 'parent' });
    if (view.name === 'account') return go(view.from === 'parent' ? 'parent' : 'profiles');
    if (view.name === 'parent') { view.changing = false; return go('profiles'); }
    if (view.name === 'editList') return view.draft.id ? go('list', { pid: view.pid, lid: view.draft.id }) : go('home', { pid: view.pid });
    if (view.name === 'stickers' && view.from === 'summary') return go('list', { pid: view.pid, lid: view.lid });
    go(BACK[view.name] || 'profiles', { pid: view.pid, lid: view.lid });
  },
  openProfile(el) { go('home', { pid: el.dataset.id }); },
  settle(el) {
    const p = cur(); const days = pendingMissed(p); if (!days.length) return go('home', { pid: view.pid });
    const before = p.coins;
    settleDay(p, days[0], el.dataset.x === '1');
    save();
    if (p.coins < before) toast(`ירדו ${before - p.coins} 🪙 – מחר מתרגלים! 💪`);
    else if (el.dataset.x === '1') toast('🛟 יום אילוצים נרשם – הרצף נשמר');
    if (pendingMissed(p).length) render(); else go('home', { pid: view.pid });
  },
  manage() { go('manage'); },
  editProfile(el) { const p = data.profiles.find(x => x.id === el.dataset.id); go('profileEdit', { draft: { id: p.id, name: p.name, avatar: p.avatar, readHe: !!p.readHe, chOn: !!(p.challenge && p.challenge.on) } }); },
  addProfile() { go('profileEdit', { draft: { id: null, name: '', avatar: pick(AVATARS), readHe: false, chOn: false } }); },
  pickAvatar(el) { view.draft.avatar = el.dataset.a; render(); },
  saveProfile() {
    const d = view.draft, name = (d.name || '').trim();
    if (!name) return toast('צריך לכתוב שם');
    if (d.id) {
      const p = data.profiles.find(x => x.id === d.id); p.name = name; p.avatar = d.avatar; p.readHe = !!d.readHe;
      if (d.chOn && !p.challenge.on) { p.challenge.on = true; p.challenge.settled = yesterdayStr(); }   // מתחיל מהיום, בלי קנסות על העבר
      if (!d.chOn) p.challenge.on = false;
    }
    else { const np = mkProfile(name, d.avatar, !!d.readHe); if (d.chOn) np.challenge = { on: true, settled: yesterdayStr(), hist: [] }; data.profiles.push(np); }
    save(); go('manage');
  },
  delProfile() {
    if (!view.confirmDel) { view.confirmDel = true; return render(); }
    const id = view.draft.id;
    data.profiles = data.profiles.filter(x => x.id !== id);
    data.dirty = data.dirty.filter(x => x !== id); delete snap[id];
    if (!data.deleted.includes(id)) data.deleted.push(id);
    save(); go('manage');
  },
  newList() { go('editList', { pid: view.pid, draft: { id: null, name: '', words: [{ en: '', he: '' }, { en: '', he: '' }, { en: '', he: '' }], tab: 'type', paste: '' } }); },
  editList() { const l = curList(); go('editList', { pid: view.pid, lid: l.id, draft: { id: l.id, name: l.name, words: l.words.map(w => ({ ...w })).concat([{ en: '', he: '' }]), tab: 'type', paste: '' } }); },
  tab(el) { view.draft.tab = el.dataset.tab; render(); },
  addRow() { view.draft.words.push({ en: '', he: '' }); view.focusLast = true; render(); },
  delRow(el) { view.draft.words.splice(+el.dataset.i, 1); if (!view.draft.words.length) view.draft.words.push({ en: '', he: '' }); render(); },
  parsePaste() {
    const d = view.draft;
    const rows = String(d.paste || '').split(/\r?\n/).map(parseLine).filter(Boolean);
    if (!rows.length) return toast('לא מצאתי מילים באנגלית');
    d.words = d.words.filter(w => w.en.trim() || w.he.trim()).concat(rows);
    d.paste = ''; d.tab = 'type'; render(); toast(`נוספו ${rows.length} מילים`);
  },
  saveList() {
    const p = cur(), d = view.draft, seen = new Set();
    const words = d.words.map(w => ({ en: w.en.trim().replace(/\s+/g, ' '), he: (w.he || '').trim() }))
      .filter(w => w.en && /[a-z]/i.test(w.en) && !seen.has(norm(w.en)) && seen.add(norm(w.en)));
    if (!words.length) return toast('צריך לפחות מילה אחת באנגלית');
    const now = new Date();
    const name = (d.name || '').trim() || `רשימה ${now.getDate()}.${now.getMonth() + 1}`;
    let id = d.id;
    if (id) { const l = p.lists.find(x => x.id === id); l.name = name; l.words = words; }
    else { id = uid(); p.lists.push({ id, name, created: Date.now(), words }); }
    save(); toast('נשמר! 🎉'); go('list', { pid: view.pid, lid: id });
  },
  openList(el) { go('list', { pid: view.pid, lid: el.dataset.id }); },
  delList() {
    if (!view.confirmDel) { view.confirmDel = true; return render(); }
    const p = cur(); p.lists = p.lists.filter(x => x.id !== view.lid); save(); go('home', { pid: view.pid });
  },
  say(el) { speak(el.dataset.text); },
  start(el) {
    const p = cur(), l = curList();
    let ws = l.words;
    if (view.onlyNew && el.dataset.mode !== 'pronunciation') {
      const fresh = ws.filter(w => !isKnown(p, w.en));
      if (fresh.length) ws = fresh; else toast('כל המילים כבר נלמדו – מתרגלים את כולן ⭐');
    }
    if (typeof isYoung === 'function' && isYoung(p)) {
      if (el.dataset.mode === 'memory') return startMemory(ws);
      if (ws.length > YOUNG_SESSION) { const fresh = shuffle(ws.filter(w => !isKnown(p, w.en))), old = shuffle(ws.filter(w => isKnown(p, w.en))); ws = [...fresh, ...old].slice(0, YOUNG_SESSION); }
    }
    startSession(el.dataset.mode, ws);
  },
  sayCur() { speak(view.s.queue[view.s.idx].en, false, view.s.q.kind === 'say' ? markHeard : null); },
  sayPrompt() { speakSeq([[view.s.promptText, 'he']]); },
  sayCurSlow() { speak(view.s.queue[view.s.idx].en, true, view.s.q.kind === 'say' ? markHeard : null); },
  hint() { view.s.q.hint = true; render(); },
  checkDict() {
    const s = view.s, item = s.queue[s.idx];
    const typed = (document.getElementById('ans') || {}).value || s.q.typed;
    if (!typed.trim()) return toast('קודם כותבים את המילה ✍️');
    s.q.typed = typed;
    answer(norm(typed) === norm(item.en));
  },
  tile(el) {
    const s = view.s, q = s.q, t = q.tiles[+el.dataset.t];
    if (s.answered || t.used) return;
    const slot = q.slots.find(i => q.fill[i] == null);
    if (slot == null) return;
    q.fill[slot] = t.id; t.used = true;
    if (q.slots.every(i => q.fill[i] != null)) return answer(norm(builtWord(q)) === norm(s.queue[s.idx].en));
    render();
  },
  unslot(el) {
    const q = view.s.q, i = +el.dataset.i, f = q.fill[i];
    if (view.s.answered || f == null) return;
    q.tiles[f].used = false; delete q.fill[i]; render();
  },
  choose(el) { const s = view.s; s.q.chosen = +el.dataset.i; answer(norm(s.q.options[s.q.chosen]) === norm(s.queue[s.idx].en)); },
  mean(el) {
    const s = view.s; s.q.chosen = +el.dataset.i;
    const ok = norm(s.q.options[s.q.chosen]) === norm(s.q.answer);
    const en = s.queue[s.idx].en;
    if (ok && !s.q.dirEnHe) setTimeout(() => speak(en), 300);
    answer(ok);
  },
  said() {
    const s = view.s, p = cur();
    if (canSpeak && !s.q.heard) return toast('קודם מקשיבים למילה 👂');
    p.coins += COIN_SAY; s.coins += COIN_SAY; s.firstTry++; save();
    soundGood(); nextQ();
  },
  next() { nextQ(); },
  quit() { if (canSpeak) speechSynthesis.cancel(); go('list', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew }); },
  retryWrong() { const ws = view.s.wrong, mode = view.s.mode; view = { name: 'list', pid: view.pid, lid: view.lid }; startSession(mode, ws); },
  backToList() { go('list', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew }); },
  stickers() { go('stickers', { pid: view.pid, lid: view.lid, from: view.name }); },
  useAvatar(el) {
    const p = cur(); const a = el.dataset.a;
    if (!a || (!p.stickers.includes(a) && !AVATARS.includes(a))) return;
    p.avatar = a; save(); toast(`${a} זו הדמות החדשה שלך!`);
    if (view.name === 'hatch') return go('stickers', { pid: view.pid, lid: view.lid, from: view.from, got: a });
    if (view.name === 'avatarPick') go('home', { pid: view.pid }); else render();
  },
  pickMe() { go('avatarPick', { pid: view.pid }); },
  buySticker() {
    const p = cur(), left = STICKERS.filter(x => !p.stickers.includes(x));
    const price = stickerPrice(p);
    if (p.coins < price || !left.length) return;
    const got = pick(left);
    p.coins -= price; p.stickers.push(got); save();
    go('hatch', { pid: view.pid, lid: view.lid, from: view.from, got, taps: 0 });
  },
  hatchTap() {
    if (view.name !== 'hatch' || view.taps >= 3) return;
    view.taps++;
    if (view.taps < 3) { sfxCrack(view.taps); buzz(25 * view.taps); }
    else { stopRoll(); sfxCrash(); sfxFanfare(); buzz([60, 40, 140]); }
    render();
  },
  hatchSkip() { stopRoll(); view.taps = 3; sfxFanfare(); render(); },
  hatchAlbum() { go('stickers', { pid: view.pid, lid: view.lid, from: view.from, got: view.got }); }
};

function parseLine(line) {
  line = line.replace(/^\s*[\d]+[.)]\s*/, '').trim();
  if (!line) return null;
  let en, he;
  const m = line.match(/^(.*?)\s*[-–—:=|\t]\s*(.*)$/);
  if (m && /[a-z]/i.test(m[1])) { en = m[1]; he = m[2]; }
  else {
    const h = line.search(/[\u0590-\u05FF]/);
    if (h > 0) { en = line.slice(0, h); he = line.slice(h); }
    else if (h === 0) { const e = line.search(/[a-z]/i); if (e < 0) return null; he = line.slice(0, e); en = line.slice(e); }
    else { en = line; he = ''; }
  }
  en = en.replace(/[^a-z' -]/gi, ' ').replace(/\s+/g, ' ').trim();
  he = he.trim();
  return /[a-z]/i.test(en) ? { en, he } : null;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = A[el.dataset.act];
  if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'ans' && view.s) { view.s.q.typed = el.value; return; }
  if (el.id === 'email') { view.email = el.value; return; }
  if (el.id === 'paircode') { el.value = el.value.replace(/\D/g, '').slice(0, 6); if (el.value.length === 6) redeemCode(el.value); return; }
  const field = el.dataset && el.dataset.field;
  if (!field || !view.draft) return;
  if (el.dataset.i != null) view.draft.words[+el.dataset.i][field] = el.value;
  else view.draft[field] = el.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'onlyNew') view.onlyNew = e.target.checked;
  if (e.target.id === 'readHe' && view.draft) view.draft.readHe = e.target.checked;
  if (e.target.id === 'chOn' && view.draft) view.draft.chOn = e.target.checked;
  if (e.target.id === 'voiceEn' || e.target.id === 'voiceHe') {
    const sv = savedVoices(); sv[e.target.id === 'voiceEn' ? 'en' : 'he'] = e.target.value;
    try { localStorage.setItem(VOICE_KEY, JSON.stringify(sv)); } catch (x) { /* ignore */ }
    pickVoice(); A.voiceTest({ dataset: { l: e.target.id === 'voiceEn' ? 'en' : 'he' } });
  }
  if (e.target.id === 'photoInput') { handlePhoto(e.target.files && e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'ans' && view.s && !view.s.answered) { e.preventDefault(); A.checkDict(); return; }
  if (e.target.id === 'pin' || e.target.id === 'pin2') { e.preventDefault(); A.pinSubmit(); return; }
  if (e.target.id === 'paircode') { e.preventDefault(); A.redeemCode(); return; }
  if (view.name === 'editList' && e.target.dataset && e.target.dataset.field === 'he') {
    const i = +e.target.dataset.i;
    if (i === view.draft.words.length - 1) { e.preventDefault(); A.addRow(); }
  }
});

/* ---------- photo → words ---------- */
function fileToJpegB64(file, max = 1600) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image_decode')); };
    img.src = url;
  });
}
async function handlePhoto(file) {
  if (!file || !view.draft) return;
  const d = view.draft;
  view.reading = true; view.photoErr = ''; render();
  try {
    const image = await fileToJpegB64(file);
    const { data: res, error } = await sb.functions.invoke('read-words', { body: { image, mime: 'image/jpeg' } });
    if (error) {
      let detail = error.message;
      try { const j = await error.context.json(); detail = j.error + (j.detail ? ': ' + j.detail : ''); } catch (e) { /* keep message */ }
      throw new Error(detail);
    }
    const ws = ((res && res.words) || []).filter(w => w && w.en);
    if (!ws.length) toast('לא מצאתי מילים בתמונה – נסו לצלם שוב, קרוב ובאור טוב');
    else {
      d.words = d.words.filter(w => w.en.trim() || w.he.trim()).concat(ws.map(w => ({ en: w.en, he: w.he || '' })));
      d.tab = 'type'; d.fromPhoto = true;
      toast(`נמצאו ${ws.length} מילים 🎉`);
    }
  } catch (e) {
    const m = String((e && e.message) || e);
    if (view.draft === d) view.photoErr = m.includes('missing_key') ? 'עוד לא הוגדר מפתח OpenAI בשרת'
      : /credit|quota|billing/i.test(m) ? 'נגמר הקרדיט בחשבון OpenAI – צריך להוסיף קרדיט (הורה)'
      : m.includes('auth') ? 'צריך להתחבר מחדש' : m;
  } finally {
    if (view.draft === d) { view.reading = false; render(); }
  }
}

/* ---------- sync (Supabase) ---------- */
const SB_URL = 'https://txtdyynheirdztimqbkp.supabase.co';
const SB_KEY = 'sb_publishable_S8rmDWP2F_gclj8kYXvytQ_fszNAHOt'; // מפתח ציבורי – ההגנה היא ב-RLS
const APP_URL = location.origin + location.pathname;
let sb = null, user = null, syncState = 'off', pendingPull = false, pushing = false, pushTimer = null;
try {
  if (window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
  }
} catch (e) { sb = null; }
if (!sb) syncState = 'local';

function syncLabel() {
  return { off: '☁️ חיבור לסנכרון', local: '📱 נשמר רק במכשיר', syncing: '🔄 מסנכרן…', ok: '☁️ מסונכרן', error: '⚠️ אין חיבור – נשמר במכשיר' }[syncState] || '';
}
function setSync(st) {
  syncState = st;
  document.querySelectorAll('.syncbadge').forEach(b => { b.className = 'syncbadge ' + st; b.textContent = syncLabel(); });
}
function readEmail() {
  const el = document.getElementById('email');
  const e = ((el && el.value) || view.email || '').trim();
  view.email = e;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { toast('צריך כתובת מייל תקינה'); return null; }
  return e;
}
const isPristine = p => !p.lists.length && !p.coins && !p.stickers.length && !Object.keys(p.stats).length;
function mergeProfiles(a, b) {
  const lists = [...a.lists];
  b.lists.forEach(l => { if (!lists.some(x => x.id === l.id)) lists.push(l); });
  const stats = { ...a.stats };
  Object.entries(b.stats).forEach(([k, v]) => { const o = stats[k]; if (!o || (v.c + v.w) > (o.c + o.w)) stats[k] = v; });
  const streak = (b.streak.last || '') > (a.streak.last || '') ? b.streak : a.streak;
  const seen = new Set(); const log = [...a.log, ...b.log].sort((x, y) => x.t - y.t).filter(x => !seen.has(x.t) && seen.add(x.t)).slice(-300);
  return { ...a, lists, stats, streak, log, coins: Math.max(a.coins, b.coins), stickers: [...new Set([...a.stickers, ...b.stickers])] };
}

async function pull(manual = false) {
  if (!sb || !user) return;
  if (BUSY.includes(view.name)) { pendingPull = true; return; }
  pendingPull = false; setSync('syncing');
  try {
    const [{ data: rows, error: e1 }, { data: fam, error: e2 }] = await Promise.all([
      sb.from('kids').select('id,data,sort,deleted,updated_at'),
      sb.from('family').select('settings,updated_at').maybeSingle()
    ]);
    if (e1 || e2) throw (e1 || e2);
    try {
      const { data: kk, error: e3 } = await sb.from('kefel_kids').select('name:data->>name,log:data->log,challenge:data->challenge').eq('deleted', false);
      if (!e3 && kk) {
        data.other = {};
        kk.forEach(k => { if (k.name) data.other[k.name] = { log: (k.log || []).map(x => ({ t: x.t, first: x.first || 0 })).slice(-300), challenge: { hist: ((k.challenge || {}).hist || []).slice(-60) } }; });
        otherCache.map = null;
      }
      const { data: kf } = await sb.from('kefel_family').select('settings').maybeSingle();
      if (kf && kf.settings && kf.settings.goal) data.kgoal = { goal: kf.settings.goal, goalAt: kf.settings.goalAt || 0 };
    } catch (e) { /* אפליקציית הכפל לא חובה */ }
    otherFresh = true;
    if (BUSY.includes(view.name)) { pendingPull = true; setSync('ok'); return; }
    mergeRemote(rows || [], fam);
    setSync('ok');
    if (!BUSY.includes(view.name)) render();
    if (manual) toast('מסונכרן ☁️');
    push();
  } catch (e) { setSync('error'); if (manual) toast('הסנכרון נכשל – ננסה שוב אחר כך'); }
}

function mergeRemote(rows, fam) {
  const live = rows.filter(r => !r.deleted);
  if (!data.syncedOnce && live.length) {
    // מכשיר שמתחבר בפעם הראשונה: לא ליצור כפילויות של אותו ילד
    data.profiles = data.profiles.filter(p => {
      if (rows.some(r => r.id === p.id)) return true;
      const twin = live.find(r => r.data && r.data.name === p.name);
      if (isPristine(p)) return false;
      if (twin) { twin.data = mergeProfiles(fixProfile({ ...twin.data }), p); twin._merged = true; return false; }
      return true;
    });
  }
  data.syncedOnce = true;
  rows.forEach(r => {
    const rt = Date.parse(r.updated_at) || 0;
    const i = data.profiles.findIndex(p => p.id === r.id);
    if (r.deleted) { if (i >= 0) data.profiles.splice(i, 1); data.dirty = data.dirty.filter(x => x !== r.id); return; }
    if (data.deleted.includes(r.id)) return;
    const remoteP = () => fixProfile({ ...r.data, id: r.id, updatedAt: rt, _sort: r.sort });
    if (i < 0) { data.profiles.push(remoteP()); }
    else if (r._merged) { data.profiles[i] = { ...remoteP(), updatedAt: Date.now() }; markDirty(r.id); }
    else if (rt > (data.profiles[i].updatedAt || 0)) { data.profiles[i] = remoteP(); data.dirty = data.dirty.filter(x => x !== r.id); }
    else if ((data.profiles[i].updatedAt || 0) > rt) markDirty(r.id);
    if (r._merged && i < 0) { const p = data.profiles[data.profiles.length - 1]; p.updatedAt = Date.now(); markDirty(p.id); }
  });
  data.profiles.forEach(p => { if (!rows.some(r => r.id === p.id)) markDirty(p.id); });
  const order = new Map(rows.map(r => [r.id, r.sort]));
  const pos = new Map(data.profiles.map((p, i) => [p.id, i]));
  const key = p => order.has(p.id) ? order.get(p.id) : 1000 + pos.get(p.id);
  data.profiles.sort((x, y) => key(x) - key(y));
  data.profiles.forEach(p => { delete p._sort; });
  if (fam) {
    const ft = Date.parse(fam.updated_at) || 0;
    if (ft > (data.family.updatedAt || 0)) {
      const st = fam.settings || {}, oldAccent = data.family.accent;
      data.family = { pin: st.pin || null, accent: st.accent === 'uk' ? 'uk' : 'us', updatedAt: ft }; data.familyDirty = false;
      if (oldAccent !== data.family.accent) pickVoice();
    }
    else if ((data.family.updatedAt || 0) > ft) data.familyDirty = true;
  } else if (data.family.pin) data.familyDirty = true;
  resnap(); persist();
}

function schedulePush() { if (!sb || !user) return; clearTimeout(pushTimer); pushTimer = setTimeout(push, 1200); }
async function push() {
  if (!sb || !user || pushing) return;
  const ids = [...data.dirty], del = [...data.deleted];
  if (!ids.length && !del.length && !data.familyDirty) return;
  pushing = true; setSync('syncing');
  const stamps = {};
  try {
    const rows = ids.map(id => data.profiles.find(p => p.id === id)).filter(Boolean).map(p => {
      stamps[p.id] = p.updatedAt;
      return { id: p.id, data: strip(p), sort: data.profiles.indexOf(p), deleted: false, updated_at: new Date(p.updatedAt || Date.now()).toISOString() };
    });
    const now = new Date().toISOString();
    const delRows = del.map(id => ({ id, data: {}, sort: 0, deleted: true, updated_at: now }));
    if (rows.length || delRows.length) {
      const { error } = await sb.from('kids').upsert([...rows, ...delRows]);
      if (error) throw error;
    }
    if (data.familyDirty) {
      const { error } = await sb.from('family').upsert({ user_id: user.id, settings: { pin: data.family.pin, accent: data.family.accent }, updated_at: new Date(data.family.updatedAt || Date.now()).toISOString() });
      if (error) throw error;
      data.familyDirty = false;
    }
    data.dirty = data.dirty.filter(id => { const p = data.profiles.find(x => x.id === id); return !(id in stamps) || (p && p.updatedAt !== stamps[id]); });
    data.deleted = data.deleted.filter(id => !del.includes(id));
    persist(); setSync('ok');
  } catch (e) {
    setSync('error');
  } finally {
    pushing = false;
    if (syncState === 'ok' && (data.dirty.length || data.deleted.length)) schedulePush();
  }
}

let PAIR_FROM_URL = (new URLSearchParams(location.search).get('pair') || '').replace(/\D/g, '');
if (PAIR_FROM_URL) { try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ } }
if (sb) {
  sb.auth.onAuthStateChange((event, session) => {
    const was = user;
    user = session ? session.user : null;
    if (PAIR_FROM_URL && event === 'INITIAL_SESSION') {
      const c = PAIR_FROM_URL; PAIR_FROM_URL = '';
      if (user) setTimeout(() => toast('המכשיר הזה כבר מחובר למשפחה ☁️'), 300);
      else setTimeout(() => redeemCode(c), 0);
    }
    if (!user) { setSync('off'); return; }
    if (!was) {
      setTimeout(() => pull(), 0);
      if (event === 'SIGNED_IN' && view.name === 'account') { toast('התחברת! מסנכרן ☁️'); go('profiles'); }
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
  window.addEventListener('online', () => pull());
  setInterval(() => { if (document.visibilityState === 'visible') pull(); }, 90000);
}

render();
