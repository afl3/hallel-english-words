'use strict';
/* מילים באנגלית – שלב 1: הכול נשמר על המכשיר (localStorage) */

const STORE_KEY = 'hillel-words-v1';
const AVATARS = ['🦊','🐼','🐯','🐨','🦁','🐰','🐻','🐸','🐵','🦄','🐧','🐶','🐱','🐹'];
const STICKERS = ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦆','🦉','🐺','🐴','🦄','🐝','🦋','🐌','🐞','🐢','🦖','🐙','🦀','🐠','🐬','🐳','🦈','🦒','🦘','🦔','🦥','🦦','🦩','🐘','🦛','🦜','🐿️','🦓','🐪','🦚'];
const STICKER_PRICE = 30;
const KNOWN_AT = 3;          // כמה תשובות נכונות ברצף כדי שמילה תיחשב "למדתי"
const COIN_FIRST = 10, COIN_RETRY = 5, COIN_SAY = 3, COIN_FINISH = 20;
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
let enVoice = null;
function pickVoice() {
  if (!canSpeak) return;
  const vs = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
  const pref = ['Samantha', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Ava', 'Allison', 'Karen', 'Daniel'];
  enVoice = pref.map(p => vs.find(v => v.name.includes(p))).find(Boolean)
    || vs.find(v => /en[-_]US/i.test(v.lang)) || vs[0] || null;
}
if (canSpeak) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text, slow = false) {
  if (!canSpeak || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; if (enVoice) u.voice = enVoice;
  u.rate = slow ? 0.5 : 0.85;
  speechSynthesis.speak(u);
}

/* ---------- data ---------- */
function mkProfile(name, avatar) {
  return { id: uid(), name, avatar, coins: 0, streak: { count: 0, last: null }, stickers: [], lists: [], stats: {} };
}
let data = null;
try { data = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { data = null; }
if (!data || !Array.isArray(data.profiles)) {
  data = { profiles: [mkProfile('הלל', '🦊'), mkProfile('מיתר', '🐼'), mkProfile('יגל', '🐯')] };
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { toast('לא הצלחתי לשמור במכשיר'); } }
save();

const cur = () => data.profiles.find(p => p.id === view.pid);
const curList = () => { const p = cur(); return p && p.lists.find(l => l.id === view.lid); };
const isKnown = (p, en) => ((p.stats[norm(en)] || {}).s || 0) >= KNOWN_AT;
function allWords(p) {
  const m = new Map();
  p.lists.forEach(l => l.words.forEach(w => { if (!m.has(norm(w.en))) m.set(norm(w.en), w); }));
  return [...m.values()];
}
const knownCount = p => allWords(p).filter(w => isKnown(p, w.en)).length;
const streakNow = p => (p.streak.last === dayStr() || p.streak.last === yesterdayStr()) ? p.streak.count : 0;
function bumpStreak(p) {
  const t = dayStr();
  if (p.streak.last === t) return;
  p.streak.count = p.streak.last === yesterdayStr() ? p.streak.count + 1 : 1;
  p.streak.last = t;
}
function record(p, en, ok) {
  const k = norm(en);
  const s = p.stats[k] || (p.stats[k] = { c: 0, w: 0, s: 0 });
  if (ok) { s.c++; s.s++; } else { s.w++; s.s = 0; }
}

/* ---------- router ---------- */
let view = { name: 'profiles' };
function go(name, params = {}) { view = { ...params, name }; render(); window.scrollTo(0, 0); }
function render() { $app.innerHTML = (V[view.name] || V.profiles)(); if (AFTER[view.name]) AFTER[view.name](); }

const topBar = (p, back = 'back') => `
  <div class="topbar">
    <button class="icon" data-act="${back}" aria-label="חזרה">→</button>
    <span class="who">${p.avatar} ${esc(p.name)}</span>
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
  <div class="row center"><button class="btn ghost" data-act="manage">✏️ עריכת הילדים</button></div>`;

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
  <div class="avatars">${AVATARS.map(a => `<button class="${a === d.avatar ? 'on' : ''}" data-act="pickAvatar" data-a="${a}">${a}</button>`).join('')}</div>
  <button class="btn primary wide" data-act="saveProfile">💾 שמירה</button>
  ${d.id && data.profiles.length > 1 ? `<button class="btn ghost danger wide" data-act="delProfile">${view.confirmDel ? 'בטוח? כל המילים וההתקדמות יימחקו. ללחוץ שוב' : '🗑️ מחיקת הפרופיל'}</button>` : ''}`;
};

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

V.editList = () => {
  const p = cur(), d = view.draft;
  return `
  ${topBar(p)}
  <h2>${d.id ? 'עריכת רשימה' : 'רשימה חדשה'}</h2>
  <label class="lbl">שם הרשימה</label>
  <input class="inp" data-field="name" value="${esc(d.name)}" placeholder="למשל: הכתבה ליום ראשון">
  <button class="btn photo" disabled>📷 צילום מהמחברת <small>בקרוב</small></button>
  <div class="tabs">
    <button class="${d.tab === 'type' ? 'on' : ''}" data-act="tab" data-tab="type">⌨️ הקלדה</button>
    <button class="${d.tab === 'paste' ? 'on' : ''}" data-act="tab" data-tab="paste">📋 הדבקת רשימה</button>
  </div>
  ${d.tab === 'type' ? `
    <div class="wordrows">
      <div class="wr head"><span>באנגלית</span><span>פירוש בעברית</span><span></span></div>
      ${d.words.map((w, i) => `
        <div class="wr">
          <input class="inp" ${ENG_ATTRS} data-field="en" data-i="${i}" value="${esc(w.en)}" placeholder="word">
          <input class="inp" data-field="he" data-i="${i}" value="${esc(w.he)}" placeholder="פירוש">
          <button class="icon" data-act="delRow" data-i="${i}" aria-label="מחיקה">✕</button>
        </div>`).join('')}
    </div>
    <button class="btn ghost wide" data-act="addRow">➕ עוד מילה</button>` : `
    <p class="hint">כל מילה בשורה נפרדת: המילה באנגלית, מקף והפירוש.<br>לדוגמה: <span dir="ltr">apple - תפוח</span></p>
    <textarea class="inp area" data-field="paste" placeholder="apple - תפוח&#10;dog - כלב">${esc(d.paste)}</textarea>
    <button class="btn wide" data-act="parsePaste">⬇️ הוספה לרשימה</button>`}
  <button class="btn primary wide" data-act="saveList">💾 שמירת הרשימה</button>`;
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
  <h2>${esc(l.name)}</h2>
  <p class="mini" style="margin-top:-6px">מה מתרגלים?</p>
  <div class="modes">
    <button class="mode m1" data-act="start" data-mode="dictation"><span>✍️</span><b>הכתבה</b><small>שומעים וכותבים</small></button>
    <button class="mode m2" data-act="start" data-mode="spelling"><span>🔤</span><b>איות</b><small>מרכיבים את המילה</small></button>
    <button class="mode m3" data-act="start" data-mode="meanings"><span>📖</span><b>פירושי מילים</b><small>מה המילה אומרת?</small></button>
    <button class="mode m4" data-act="start" data-mode="pronunciation"><span>🗣️</span><b>הגייה</b><small>שומעים ואומרים</small></button>
  </div>
  ${canSpeak ? '' : '<div class="notice">הדפדפן הזה לא יודע להקריא מילים. כדאי לפתוח בכרום או בספארי.</div>'}
  <label class="check"><input type="checkbox" id="onlyNew" ${view.onlyNew ? 'checked' : ''}> רק מילים שעוד לא למדתי</label>
  <h3>המילים ברשימה (${l.words.length})</h3>
  <ul class="words">
    ${l.words.map(w => `
      <li>
        <span class="en" dir="ltr">${esc(w.en)}</span>
        <span class="he">${esc(w.he)}</span>
        ${isKnown(p, w.en) ? '<span title="למדתי">⭐</span>' : ''}
        <button class="icon" data-act="say" data-text="${esc(w.en)}" aria-label="השמעה">🔊</button>
      </li>`).join('')}
  </ul>
  <div class="row">
    <button class="btn ghost" data-act="editList">✏️ עריכה</button>
    <button class="btn ghost danger" data-act="delList">${view.confirmDel ? 'בטוח? ללחוץ שוב' : '🗑️ מחיקה'}</button>
  </div>`;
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
    mode, queue: shuffle(ws).map(w => ({ en: w.en.trim(), he: (w.he || '').trim(), retry: false })),
    idx: 0, total: ws.length, firstTry: 0, coins: 0, wrong: [], pool, answered: false, ok: null, spoken: -1
  };
  s.q = buildQuestion(s);
  go('session', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew, s });
}

function answer(ok) {
  const s = view.s, p = cur(), item = s.queue[s.idx];
  if (s.answered) return;
  s.answered = true; s.ok = ok;
  record(p, item.en, ok);
  if (ok) {
    const gain = item.retry ? COIN_RETRY : COIN_FIRST;
    s.gain = gain; s.coins += gain; p.coins += gain;
    if (!item.retry) s.firstTry++;
    soundGood(); cheer();
  } else {
    if (!item.retry) { s.queue.push({ ...item, retry: true }); }
    if (!s.wrong.some(x => norm(x.en) === norm(item.en))) s.wrong.push({ en: item.en, he: item.he });
    soundBad();
    setTimeout(() => speak(item.en), 350);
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
  p.coins += COIN_FINISH; s.coins += COIN_FINISH;
  bumpStreak(p); save();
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
  const speakRow = `<div class="speak-row"><button class="speak" data-act="sayCur" aria-label="השמעה">🔊</button><button class="speak slow" data-act="sayCurSlow" aria-label="השמעה לאט">🐢</button></div>`;
  let body = '';

  if (q.kind === 'dict') {
    body = `
      <p class="prompt">מקשיבים וכותבים את המילה באנגלית</p>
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
      <p class="prompt">${q.mode === 'scramble' ? 'מסדרים את האותיות למילה' : 'משלימים את האותיות החסרות'}</p>
      ${speakRow}
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      <div class="slots" dir="ltr">${slotsHtml}</div>
      ${s.answered ? '' : `<div class="tiles" dir="ltr">${q.tiles.map(t => `<button class="tile ${t.used ? 'used' : ''}" data-act="tile" data-t="${t.id}" ${t.used ? 'disabled' : ''}>${esc(t.ch)}</button>`).join('')}</div>`}`;
  } else if (q.kind === 'choose') {
    body = `
      <p class="prompt">איך כותבים נכון?</p>
      ${speakRow}
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      <div class="options" dir="ltr">${q.options.map((o, i) => {
        const cls = s.answered ? (norm(o) === norm(item.en) ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
        return `<button class="opt ${cls}" data-act="choose" data-i="${i}" ${s.answered ? 'disabled' : ''}>${esc(o)}</button>`;
      }).join('')}</div>`;
  } else if (q.kind === 'mean') {
    body = q.dirEnHe ? `
      <p class="prompt">מה הפירוש?</p>
      <div class="bigword" dir="ltr">${esc(item.en)}</div>
      <div class="speak-row"><button class="speak slow" data-act="sayCur" aria-label="השמעה">🔊</button></div>` : `
      <p class="prompt">איך אומרים באנגלית?</p>
      <div class="bigword">${esc(item.he)}</div>`;
    body += `<div class="options" ${q.dirEnHe ? '' : 'dir="ltr"'}>${q.options.map((o, i) => {
      const cls = s.answered ? (norm(o) === norm(q.answer) ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
      return `<button class="opt ${cls}" data-act="mean" data-i="${i}" ${s.answered ? 'disabled' : ''}>${esc(o)}</button>`;
    }).join('')}</div>`;
  } else if (q.kind === 'say') {
    body = `
      <p class="prompt">מקשיבים ואומרים בקול 🗣️</p>
      <div class="bigword" dir="ltr">${esc(item.en)}</div>
      ${item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      ${speakRow}
      <button class="btn primary wide" data-act="said">🎤 אמרתי!</button>`;
  }

  let fb = '';
  if (s.answered) {
    fb = s.ok
      ? `<div class="fb good">${pick(PRAISE)} +${s.gain} 🪙</div>`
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
    if (needs) speak(item.en);
  }
  const ans = document.getElementById('ans');
  if (ans && !s.answered) { ans.focus(); const v = ans.value; ans.value = ''; ans.value = v; }
  const nb = document.getElementById('nextBtn');
  if (nb) nb.focus({ preventScroll: true });
};

V.summary = () => {
  const p = cur(), s = view.s;
  const say = s.mode === 'pronunciation';
  const ratio = s.total ? s.firstTry / s.total : 1;
  const stars = say ? '🌟🌟🌟' : ratio === 1 ? '🌟🌟🌟' : ratio >= 0.7 ? '🌟🌟' : '🌟';
  return `
  <div class="summary">
    <div class="bigemoji">${stars}</div>
    <h2>${ratio === 1 || say ? 'מושלם! ' : ''}סיימנו ${MODE_NAMES[s.mode]}!</h2>
    ${say ? `<p>תרגלנו ${s.total} מילים בקול 🗣️</p>` : `<p><b>${s.firstTry}</b> מתוך <b>${s.total}</b> נכונות כבר בפעם הראשונה</p>`}
    <p>🪙 +${s.coins} מטבעות (כולל ${COIN_FINISH} בונוס סיום)</p>
    <p>🔥 ${streakNow(p)} ימים ברצף</p>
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
  return `
  ${topBar(p)}
  <h2>🎁 אלבום המדבקות</h2>
  <p class="mini">כל מדבקת הפתעה עולה ${STICKER_PRICE} מטבעות. אוספים את כל ${STICKERS.length} החיות!</p>
  ${view.got ? `<div class="reveal">${view.got}</div><p style="text-align:center;font-weight:700">מדבקה חדשה באלבום!</p>` : ''}
  <button class="btn primary wide" data-act="buySticker" ${p.coins < STICKER_PRICE || !left.length ? 'disabled' : ''}>
    ${left.length ? (p.coins < STICKER_PRICE ? `צריך עוד ${STICKER_PRICE - p.coins} 🪙 למדבקה הבאה` : `מדבקת הפתעה · ${STICKER_PRICE} 🪙`) : 'אספת את כולן! 🏆'}
  </button>
  <div class="album">${STICKERS.map(x => p.stickers.includes(x) ? `<div>${x}</div>` : '<div class="no">?</div>').join('')}</div>`;
};

/* ---------- actions ---------- */
const BACK = { manage: 'profiles', profileEdit: 'manage', home: 'profiles', editList: null, list: 'home', stickers: 'home', summary: 'list' };
const A = {
  back() {
    if (view.name === 'editList') return view.draft.id ? go('list', { pid: view.pid, lid: view.draft.id }) : go('home', { pid: view.pid });
    if (view.name === 'stickers' && view.from === 'summary') return go('list', { pid: view.pid, lid: view.lid });
    go(BACK[view.name] || 'profiles', { pid: view.pid, lid: view.lid });
  },
  openProfile(el) { go('home', { pid: el.dataset.id }); },
  manage() { go('manage'); },
  editProfile(el) { const p = data.profiles.find(x => x.id === el.dataset.id); go('profileEdit', { draft: { id: p.id, name: p.name, avatar: p.avatar } }); },
  addProfile() { go('profileEdit', { draft: { id: null, name: '', avatar: pick(AVATARS) } }); },
  pickAvatar(el) { view.draft.avatar = el.dataset.a; render(); },
  saveProfile() {
    const d = view.draft, name = (d.name || '').trim();
    if (!name) return toast('צריך לכתוב שם');
    if (d.id) { const p = data.profiles.find(x => x.id === d.id); p.name = name; p.avatar = d.avatar; }
    else data.profiles.push(mkProfile(name, d.avatar));
    save(); go('manage');
  },
  delProfile() {
    if (!view.confirmDel) { view.confirmDel = true; return render(); }
    data.profiles = data.profiles.filter(x => x.id !== view.draft.id); save(); go('manage');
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
    startSession(el.dataset.mode, ws);
  },
  sayCur() { speak(view.s.queue[view.s.idx].en); },
  sayCurSlow() { speak(view.s.queue[view.s.idx].en, true); },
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
    p.coins += COIN_SAY; s.coins += COIN_SAY; s.firstTry++; save();
    soundGood(); nextQ();
  },
  next() { nextQ(); },
  quit() { if (canSpeak) speechSynthesis.cancel(); go('list', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew }); },
  retryWrong() { const ws = view.s.wrong, mode = view.s.mode; view = { name: 'list', pid: view.pid, lid: view.lid }; startSession(mode, ws); },
  backToList() { go('list', { pid: view.pid, lid: view.lid, onlyNew: view.onlyNew }); },
  stickers() { go('stickers', { pid: view.pid, lid: view.lid, from: view.name }); },
  buySticker() {
    const p = cur(), left = STICKERS.filter(x => !p.stickers.includes(x));
    if (p.coins < STICKER_PRICE || !left.length) return;
    const got = pick(left);
    p.coins -= STICKER_PRICE; p.stickers.push(got); save();
    soundGood(); go('stickers', { pid: view.pid, lid: view.lid, from: view.from, got });
  }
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
  const field = el.dataset && el.dataset.field;
  if (!field || !view.draft) return;
  if (el.dataset.i != null) view.draft.words[+el.dataset.i][field] = el.value;
  else view.draft[field] = el.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'onlyNew') view.onlyNew = e.target.checked;
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'ans' && view.s && !view.s.answered) { e.preventDefault(); A.checkDict(); return; }
  if (view.name === 'editList' && e.target.dataset && e.target.dataset.field === 'he') {
    const i = +e.target.dataset.i;
    if (i === view.draft.words.length - 1) { e.preventDefault(); A.addRow(); }
  }
});

render();
