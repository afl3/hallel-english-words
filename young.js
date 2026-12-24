'use strict';
/* 🐣 מצב צעיר – לילד שעוד לא קורא אנגלית: חבילות תמונות, 4 משחקי שמיעה ודיבור, ואות השבוע.
   הקובץ נטען אחרי app.js ומשתמש בפונקציות שלו (cur, go, render, speak, answer, save…). */

/* ---------- חבילות תמונות ---------- */
const YOUNG_PACKS = [
  { id: 'pack:animals', name: 'חיות', e: '🐶', words: [['dog', 'כלב', '🐶'], ['cat', 'חתול', '🐱'], ['fish', 'דג', '🐟'], ['bird', 'ציפור', '🐦'], ['cow', 'פרה', '🐮'], ['horse', 'סוס', '🐴'], ['lion', 'אריה', '🦁'], ['monkey', 'קוף', '🐵'], ['elephant', 'פיל', '🐘'], ['frog', 'צפרדע', '🐸']] },
  { id: 'pack:colors', name: 'צבעים', e: '🎨', words: [['red', 'אדום', '🔴'], ['blue', 'כחול', '🔵'], ['green', 'ירוק', '🟢'], ['yellow', 'צהוב', '🟡'], ['orange', 'כתום', '🟠'], ['purple', 'סגול', '🟣'], ['black', 'שחור', '⚫'], ['white', 'לבן', '⚪'], ['brown', 'חום', '🟤'], ['pink', 'ורוד', '💗']] },
  { id: 'pack:numbers', name: 'מספרים', e: '🔢', words: [['one', 'אחת', '1️⃣'], ['two', 'שתיים', '2️⃣'], ['three', 'שלוש', '3️⃣'], ['four', 'ארבע', '4️⃣'], ['five', 'חמש', '5️⃣'], ['six', 'שש', '6️⃣'], ['seven', 'שבע', '7️⃣'], ['eight', 'שמונה', '8️⃣'], ['nine', 'תשע', '9️⃣'], ['ten', 'עשר', '🔟']] },
  { id: 'pack:food', name: 'אוכל', e: '🍎', words: [['apple', 'תפוח', '🍎'], ['banana', 'בננה', '🍌'], ['bread', 'לחם', '🍞'], ['milk', 'חלב', '🥛'], ['egg', 'ביצה', '🥚'], ['cake', 'עוגה', '🍰'], ['pizza', 'פיצה', '🍕'], ['water', 'מים', '💧'], ['cheese', 'גבינה', '🧀'], ['ice cream', 'גלידה', '🍦']] },
  { id: 'pack:body', name: 'הגוף', e: '👂', words: [['eye', 'עין', '👁️'], ['ear', 'אוזן', '👂'], ['nose', 'אף', '👃'], ['mouth', 'פה', '👄'], ['hand', 'יד', '✋'], ['foot', 'כף רגל', '🦶'], ['leg', 'רגל', '🦵'], ['tooth', 'שן', '🦷'], ['hair', 'שיער', '💇']] },
  { id: 'pack:family', name: 'משפחה', e: '👨‍👩‍👦', words: [['mom', 'אמא', '👩'], ['dad', 'אבא', '👨'], ['baby', 'תינוק', '👶'], ['sister', 'אחות', '👧'], ['brother', 'אח', '👦'], ['grandma', 'סבתא', '👵'], ['grandpa', 'סבא', '👴'], ['family', 'משפחה', '👨‍👩‍👦']] },
  { id: 'pack:clothes', name: 'בגדים', e: '👕', words: [['shirt', 'חולצה', '👕'], ['pants', 'מכנסיים', '👖'], ['shoes', 'נעליים', '👟'], ['hat', 'כובע', '🧢'], ['dress', 'שמלה', '👗'], ['socks', 'גרביים', '🧦'], ['coat', 'מעיל', '🧥'], ['glasses', 'משקפיים', '👓']] }
].map(p => ({ ...p, pack: true, words: p.words.map(([en, he, e]) => ({ en, he, e })) }));
const packById = id => YOUNG_PACKS.find(x => x.id === id) || null;
const YOUNG_UNLOCK = 0.7;          // חבילה נפתחת כש-70% מהקודמת נלמדו
const YOUNG_SESSION = 8;           // מילים בסשן
const MEMORY_PAIRS = 5;

Object.assign(MODE_NAMES, { listen: 'שומעים ובוחרים', parrot: 'התוכי', memory: 'זיכרון', whatis: 'מה זה?', letter: 'אות השבוע' });
const MODE_DEF = {
  listen: ['m5', '👂', 'שומעים ובוחרים', 'איזו תמונה?'],
  parrot: ['m6', '🦜', 'התוכי', 'שומעים ואומרים'],
  memory: ['m7', '🃏', 'זיכרון', 'תמונה וצליל'],
  whatis: ['m8', '🖼️', 'מה זה?', 'אומרים באנגלית'],
  dictation: ['m1', '✍️', 'הכתבה', 'שומעים וכותבים'],
  spelling: ['m2', '🔤', 'איות', 'מרכיבים את המילה'],
  meanings: ['m3', '📖', 'פירושי מילים', 'מה המילה אומרת?'],
  pronunciation: ['m4', '🗣️', 'הגייה', 'שומעים ואומרים']
};
const YOUNG_GAMES = ['listen', 'parrot', 'memory', 'whatis'];
const BIG_MODES = ['dictation', 'spelling', 'meanings', 'pronunciation'];
Object.assign(BACK, { memory: 'list', letter: 'home' });

function fixYoung(p) {
  if (!p) return p;
  if (!p.young) p.young = { on: p.name === 'יגל', games: { listen: true, parrot: true, memory: true, whatis: true, letter: true }, modes: { dictation: false, spelling: false, meanings: false, pronunciation: false }, allPacks: false, letter: { idx: 0, week: null } };
  const y = p.young;
  y.games = { listen: true, parrot: true, memory: true, whatis: true, letter: true, ...(y.games || {}) };
  y.modes = { dictation: false, spelling: false, meanings: false, pronunciation: false, ...(y.modes || {}) };
  y.letter = y.letter || { idx: 0, week: null };
  return p;
}
const isYoung = p => !!(p && fixYoung(p).young.on);
data.profiles.forEach(fixYoung);

const packKnown = (p, pk) => pk.words.filter(w => isKnown(p, w.en)).length;
// חבילה שנפתחה פעם אחת נשארת פתוחה, גם אם אחר כך טעו במילים של החבילה הקודמת (החלטת ליאור, 24.12)
function openedPacks(p) {
  const y = fixYoung(p).young;
  if (!Array.isArray(y.opened)) {
    // מילוי ראשון: חבילה שכבר שיחקו בה במשחקי הצעירים נחשבת כפתוחה
    const played = new Set((p.log || []).filter(l => YOUNG_GAMES.includes(l.mode)).map(l => l.list));
    y.opened = YOUNG_PACKS.filter((pk, i) => i > 0 && played.has(pk.name)).map(pk => pk.id);
  }
  return y.opened;
}
function packUnlocked(p, i) {
  if (i === 0 || fixYoung(p).young.allPacks) return true;
  const opened = openedPacks(p), pk = YOUNG_PACKS[i];
  if (opened.includes(pk.id)) return true;
  const prev = YOUNG_PACKS[i - 1];
  if (packKnown(p, prev) < Math.ceil(prev.words.length * YOUNG_UNLOCK)) return false;
  opened.push(pk.id);   // נשמר בשמירה הבאה (save משווה את כל הפרופיל)
  return true;
}
const emojiOf = w => w.e || (YOUNG_PACKS.flatMap(x => x.words).find(x => norm(x.en) === norm(w.en)) || {}).e || '';
// תמונה של מילה: אימוג׳י אם יש, אחרת הפירוש בעברית (יגל קורא עברית)
const picHtml = (w, big = false) => {
  const e = emojiOf(w);
  return e ? `<span class="pic ${big ? 'big' : ''}">${e}</span>` : `<span class="pic txt ${big ? 'big' : ''}">${esc(w.he || w.en)}</span>`;
};

/* ---------- כפתורי המצבים במסך הרשימה/החבילה ---------- */
function modeButtons(p) {
  const btn = m => { const [c, i, n, s] = MODE_DEF[m]; return `<button class="mode ${c}" data-act="start" data-mode="${m}"><span>${i}</span><b>${n}</b><small>${s}</small></button>`; };
  if (!isYoung(p)) return BIG_MODES.map(btn).join('');
  const y = p.young;
  const list = [...YOUNG_GAMES.filter(m => y.games[m]), ...BIG_MODES.filter(m => y.modes[m])];
  return list.length ? list.map(btn).join('') : '<p class="mini">אין משחקים פתוחים – ההורים יכולים לפתוח במסך ההורה</p>';
}

/* ---------- מסך הבית של ילד צעיר ---------- */
function youngHome(p) {
  if (!isYoung(p)) return '';
  const y = p.young;
  const L = y.games.letter ? LETTERS[curLetterIdx(p)] : null;
  return `
  ${L ? `<button class="card letterhome" data-act="openLetter"><span class="lh-l" dir="ltr">${L.L}${L.L.toLowerCase()}</span><span><b>⭐ אות השבוע</b><span class="mini">${L.words.map(w => w[1]).join(' ')} · לוחצים ללמוד</span></span></button>` : ''}
  <h2>🐣 העולם שלי</h2>
  <div class="packs">${YOUNG_PACKS.map((pk, i) => {
    const open = packUnlocked(p, i), k = packKnown(p, pk), pct = Math.round(k / pk.words.length * 100);
    return `<button class="card pack ${open ? '' : 'locked'}" data-act="openPack" data-id="${pk.id}" data-i="${i}">
      <span class="pk-e">${open ? pk.e : '🔒'}</span><b>${pk.name}</b>
      <span class="mini">${open ? `⭐ ${k}/${pk.words.length}` : 'נפתח בקרוב'}</span>
      <span class="bar"><i style="width:${open ? pct : 0}%"></i></span>
    </button>`;
  }).join('')}</div>`;
}

/* ---------- שאלות במשחקים ---------- */
function youngQuestion(s, item) {
  if (s.mode === 'listen') {
    const others = shuffle(s.pool.filter(x => norm(x.en) !== norm(item.en) && (emojiOf(x) || x.he))).slice(0, 3);
    return { kind: 'listen', options: shuffle([item, ...others]), chosen: null };
  }
  if (s.mode === 'whatis') return { kind: 'whatis', revealed: false };
  if (s.mode === 'parrot') return { kind: 'parrot', heard: !canSpeak, rec: false, recording: false };
  return null;
}
function youngPrompt(kind) {
  return { listen: 'מקשיבים ובוחרים את התמונה', whatis: 'איך אומרים את זה באנגלית? אומרים בקול', parrot: 'שומעים, ואז אומרים כמו התוכי' }[kind] || '';
}
function youngBody(s, item, q, P, speakRow) {
  if (q.kind === 'listen') {
    return `${P(youngPrompt('listen'), ' 👂')}
      ${speakRow}
      <div class="picopts">${q.options.map((o, i) => {
        const cls = s.answered ? (norm(o.en) === norm(item.en) ? 'right' : (q.chosen === i ? 'wrong' : '')) : '';
        return `<button class="picopt ${cls}" data-act="pickPic" data-i="${i}" ${s.answered ? 'disabled' : ''}>${picHtml(o)}${emojiOf(o) && o.he ? `<small>${esc(o.he)}</small>` : ''}</button>`;
      }).join('')}</div>`;
  }
  if (q.kind === 'whatis') {
    return `${P(youngPrompt('whatis'), ' 🗣️')}
      <div class="whatpic">${picHtml(item, true)}</div>
      ${emojiOf(item) && item.he ? `<p class="meaning">${esc(item.he)}</p>` : ''}
      ${q.revealed ? `<div class="bigword" dir="ltr">${esc(item.en)}</div>
        <div class="speak-row"><button class="speak" data-act="sayCur" aria-label="השמעה">🔊</button><button class="speak slow" data-act="sayCurSlow" aria-label="השמעה לאט">🐢</button></div>
        ${s.answered ? '' : `<div class="row"><button class="btn primary" data-act="selfOk">✅ ידעתי!</button><button class="btn" data-act="selfNo">🤔 עוד לא</button></div>`}`
      : `<button class="btn primary wide" data-act="reveal">👂 לשמוע את התשובה</button>`}`;
  }
  if (q.kind === 'parrot') {
    const canRec = recSupported && !q.noMic;
    return `${P(youngPrompt('parrot'), ' 🦜')}
      <div class="whatpic">${picHtml(item, true)}</div>
      <div class="bigword" dir="ltr">${esc(item.en)}</div>
      ${speakRow}
      ${canRec ? `
        <button class="btn wide rec ${q.recording ? 'on' : ''}" id="recBtn" data-act="recStart" ${q.heard && !q.recording ? '' : 'disabled'}>${q.recording ? '🔴 מקליט… אומרים עכשיו!' : q.rec ? '🔁 להקליט שוב' : '🎤 עכשיו אני! (הקלטה)'}</button>
        ${q.rec ? '<button class="btn wide" data-act="recCompare">▶️ להשוות: הדובר ואני</button>' : ''}
        <button class="btn primary wide" id="saidBtn" data-act="said" ${q.rec ? '' : 'disabled'}>✓ הבא</button>
        <p class="mini">${q.heard ? (q.rec ? 'שומעים את הדובר ואז את עצמך – נשמע אותו דבר?' : 'לוחצים על 🎤 ואומרים את המילה') : 'קודם מקשיבים 👂'} · ההקלטה נשארת רק במכשיר</p>`
      : `<button class="btn primary wide" id="saidBtn" data-act="said" ${q.heard ? '' : 'disabled'}>🎤 אמרתי!</button>
         ${q.heard ? '' : '<p class="mini">קודם מקשיבים 👂</p>'}`}`;
  }
  return '';
}
function youngFeedback(s, item, q) {
  if (q.kind === 'listen') return s.ok ? null : `<div class="fb bad">זה היה: ${picHtml(item)} <span class="correctword">${esc(item.en)}</span><span class="mini">נשמע את זה שוב בסוף 🔁</span></div>`;
  if (q.kind === 'whatis') return s.ok ? null : `<div class="fb bad">לא נורא! זה <span class="correctword">${esc(item.en)}</span><span class="mini">נחזור על זה בסוף 🔁</span></div>`;
  return null;
}
// מה להשמיע כשמגיעים לשאלה. מחזיר true אם טיפלנו בזה כאן
function youngSpeak(s, item, p) {
  const k = s.q.kind;
  if (!['listen', 'whatis', 'parrot'].includes(k)) return false;
  const he = p.readHe ? [s.promptText, 'he'] : null;
  if (k === 'whatis') { if (he) speakSeq([he]); return true; }
  const onHeard = k === 'parrot' ? () => { if (view.s && view.s.q === s.q && !s.q.heard) { s.q.heard = true; render(); } } : null;
  if (he) speakSeq([he, [item.en, 'en', onHeard]]); else speak(item.en, false, onHeard);
  return true;
}

/* ---------- 🦜 הקלטה מקומית (לא נשלחת לשום מקום) ---------- */
const recSupported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
let recStream = null, mediaRec = null, recUrl = null;
function stopMic() {
  try { if (mediaRec && mediaRec.state === 'recording') mediaRec.stop(); } catch (e) { /* ignore */ }
  if (recStream) { recStream.getTracks().forEach(t => t.stop()); recStream = null; }
}
async function recStart() {
  const s = view.s; if (!s || s.q.kind !== 'parrot' || s.q.recording) return;
  try { if (!recStream) recStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { s.q.noMic = true; toast('אין גישה למיקרופון – לוחצים "אמרתי!" במקום'); render(); return; }
  if (canSpeak) speechSynthesis.cancel();
  const chunks = [], q = s.q;
  mediaRec = new MediaRecorder(recStream);
  mediaRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  mediaRec.onstop = () => {
    if (recUrl) URL.revokeObjectURL(recUrl);
    recUrl = URL.createObjectURL(new Blob(chunks, { type: mediaRec.mimeType || 'audio/webm' }));
    q.recording = false; q.rec = true;
    if (view.s && view.s.q === q) { render(); recCompare(); }
  };
  mediaRec.start(); q.recording = true; render();
  setTimeout(() => { if (mediaRec && mediaRec.state === 'recording') mediaRec.stop(); }, 2200);
}
function recCompare() {
  const s = view.s; if (!s) return;
  let done = false;
  const mine = () => { if (done) return; done = true; if (recUrl) { const a = new Audio(recUrl); a.play().catch(() => { /* ignore */ }); } };
  speak(s.queue[s.idx].en, false, () => setTimeout(mine, 250));
}
function youngLeave(name) { if (name !== 'session') stopMic(); }

/* ---------- 🃏 זיכרון: תמונה + צליל ---------- */
function startMemory(words) {
  const p = cur();
  const pool = shuffle(words.filter(w => w.en));
  if (pool.length < 2) return toast('צריך לפחות 2 מילים למשחק הזיכרון');
  const chosen = [...pool.filter(w => !isKnown(p, w.en)), ...pool.filter(w => isKnown(p, w.en))].slice(0, MEMORY_PAIRS);
  const cards = shuffle(chosen.flatMap((w, k) => [{ k, w, t: 'pic' }, { k, w, t: 'snd' }])).map((c, i) => ({ ...c, i, m: false }));
  go('memory', { pid: view.pid, lid: view.lid, mg: { cards, open: [], moves: 0, pairs: chosen.length, found: 0, coins: 0, lock: false, done: false } });
}
V.memory = () => {
  const p = cur(), g = view.mg;
  if (g.done) return `
    <div class="summary">
      <div class="bigemoji">🃏🌟</div>
      <h2>מצאת את כל הזוגות!</h2>
      <p>${g.pairs} זוגות ב-${g.moves} ניסיונות</p>
      <p>🪙 +${g.coins} מטבעות</p>
      <p>🔥 ${streakNow(p)} ימים ברצף${g.streakBonus ? ` · <b>בונוס רצף +${g.streakBonus} 🪙</b>` : ''}</p>
      <div class="row"><button class="btn primary" data-act="memAgain">🔁 עוד משחק</button><button class="btn" data-act="backToList">📋 חזרה</button></div>
    </div>`;
  return `
  <div class="topbar">
    <button class="icon" data-act="backToList" aria-label="יציאה">✕</button>
    <span class="who">🃏 זיכרון · ${g.found}/${g.pairs}</span>
    <span class="coins">🪙 ${p.coins}</span>
  </div>
  <p class="prompt" style="text-align:center">מוצאים זוג: תמונה ⟷ צליל 🔊${p.readHe ? ' <button class="saybtn" data-act="memSayHelp" aria-label="הקראת ההוראה">🔈</button>' : ''}</p>
  <div class="memgrid">${g.cards.map(c => {
    const up = c.m || g.open.includes(c.i);
    return `<button class="mcard ${up ? 'up' : ''} ${c.m ? 'm' : ''}" data-act="memFlip" data-i="${c.i}" ${c.m ? 'disabled' : ''}>
      ${up ? (c.t === 'pic' || c.m ? picHtml(c.w) : '<span class="pic">🔊</span>') : '<span class="back">❓</span>'}
    </button>`;
  }).join('')}</div>`;
};
AFTER.memory = () => { const p = cur(); if (p && p.readHe && view.mg && !view.mg.spoke) { view.mg.spoke = true; speakSeq([['מוצאים זוגות: תמונה וצליל', 'he']]); } };
function memFlip(i) {
  const g = view.mg; if (!g || g.lock || g.done) return;
  const c = g.cards[i]; if (!c || c.m || g.open.includes(i)) return;
  if (c.t === 'snd') speak(c.w.en);
  g.open.push(i); render();
  if (g.open.length < 2) return;
  g.moves++;
  const [a, b] = g.open.map(j => g.cards[j]);
  if (a.k === b.k) {
    a.m = b.m = true; g.open = []; g.found++;
    const p = cur(); p.coins += 2; g.coins += 2;
    soundGood(); if (a.t === 'pic' || b.t === 'pic') setTimeout(() => speak(a.w.en), 300);
    if (g.found >= g.pairs) {
      const fb = finishBonus(g.pairs); p.coins += fb; g.coins += fb;
      g.streakBonus = bumpStreak(p); g.coins += g.streakBonus;
      const l = curList();
      p.log.push({ t: Date.now(), mode: 'memory', list: l ? l.name : '', total: g.pairs, first: g.pairs });
      if (p.log.length > 300) p.log = p.log.slice(-300);
      g.done = true; cheer();
    }
    save(); render();
  } else {
    g.lock = true;
    setTimeout(() => { g.open = []; g.lock = false; if (view.mg === g) render(); }, 1100);
  }
}

/* ---------- ⭐ אות השבוע ---------- */
const LETTERS = [
  ['A', [['🍎', 'apple', 'תפוח'], ['🐜', 'ant', 'נמלה']]], ['B', [['⚽', 'ball', 'כדור'], ['🐻', 'bear', 'דוב']]],
  ['C', [['🐱', 'cat', 'חתול'], ['🚗', 'car', 'מכונית']]], ['D', [['🐶', 'dog', 'כלב'], ['🦆', 'duck', 'ברווז']]],
  ['E', [['🥚', 'egg', 'ביצה'], ['🐘', 'elephant', 'פיל']]], ['F', [['🐟', 'fish', 'דג'], ['🐸', 'frog', 'צפרדע']]],
  ['G', [['🐐', 'goat', 'עז'], ['🍇', 'grapes', 'ענבים']]], ['H', [['🧢', 'hat', 'כובע'], ['🐴', 'horse', 'סוס']]],
  ['I', [['🍦', 'ice cream', 'גלידה'], ['🧊', 'ice', 'קרח']]], ['J', [['🧃', 'juice', 'מיץ'], ['✈️', 'jet', 'מטוס סילון']]],
  ['K', [['🪁', 'kite', 'עפיפון'], ['🔑', 'key', 'מפתח']]], ['L', [['🦁', 'lion', 'אריה'], ['🍋', 'lemon', 'לימון']]],
  ['M', [['🌙', 'moon', 'ירח'], ['🐵', 'monkey', 'קוף']]], ['N', [['👃', 'nose', 'אף'], ['🥜', 'nut', 'אגוז']]],
  ['O', [['🍊', 'orange', 'תפוז'], ['🦉', 'owl', 'ינשוף']]], ['P', [['🐷', 'pig', 'חזיר'], ['🍕', 'pizza', 'פיצה']]],
  ['Q', [['👸', 'queen', 'מלכה'], ['❓', 'question', 'שאלה']]], ['R', [['🐰', 'rabbit', 'ארנב'], ['🌈', 'rainbow', 'קשת']]],
  ['S', [['☀️', 'sun', 'שמש'], ['🐍', 'snake', 'נחש']]], ['T', [['🌳', 'tree', 'עץ'], ['🐯', 'tiger', 'נמר']]],
  ['U', [['☂️', 'umbrella', 'מטרייה'], ['🦄', 'unicorn', 'חד-קרן']]], ['V', [['🚐', 'van', 'טנדר'], ['🎻', 'violin', 'כינור']]],
  ['W', [['🐳', 'whale', 'לווייתן'], ['⌚', 'watch', 'שעון']]], ['X', [['🦊', 'fox', 'שועל'], ['📦', 'box', 'קופסה']]],
  ['Y', [['🪀', 'yo-yo', 'יו-יו'], ['🟡', 'yellow', 'צהוב']]], ['Z', [['🦓', 'zebra', 'זברה'], ['0️⃣', 'zero', 'אפס']]]
].map(([L, words]) => ({ L, words }));
const KB_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
// אות חדשה בכל שבוע (שבוע מתחיל ביום ראשון). ההורים יכולים לשנות במסך ההורה
function curLetterIdx(p) {
  const y = fixYoung(p).young, wk = weekKey(dayStr());
  if (!y.letter.week) { y.letter.week = wk; save(); }
  if (y.letter.week < wk) {
    let n = 0; for (let d = y.letter.week; d < wk && n < 60; d = addDays(d, 7)) n++;
    y.letter.idx = Math.min(LETTERS.length - 1, y.letter.idx + n); y.letter.week = wk; save();
  }
  return Math.max(0, Math.min(LETTERS.length - 1, y.letter.idx || 0));
}
V.letter = () => {
  const p = cur(), cIdx = curLetterIdx(p), li = view.li != null ? view.li : cIdx, L = LETTERS[li];
  const g = view.lg;
  const learned = LETTERS.slice(0, cIdx + 1);
  const kb = KB_ROWS.map(r => `<div class="kbrow">${[...r].map(ch => {
    const cls = g ? (g.flash === ch ? (g.flashOk ? 'ok' : 'bad') : '') : (ch === L.L ? 'hl' : '');
    return `<button class="kbk ${cls}" data-act="kbTap" data-k="${ch}">${ch}</button>`;
  }).join('')}</div>`).join('');
  return `
  ${topBar(p)}
  ${g ? `
    <div class="qcard">
      <p class="prompt">${g.done ? 'סיימת! 🎉' : 'מוצאים את האות במקלדת 🎯'}</p>
      ${g.done ? `<p>${g.first} מתוך ${g.rounds.length} בניסיון הראשון · 🪙 +${g.coins}</p>
        <div class="row"><button class="btn primary" data-act="kbGame">🔁 עוד פעם</button><button class="btn" data-act="kbExit">חזרה לאות</button></div>`
      : `<div class="kbtarget" dir="ltr">${g.rounds[g.i]}<small>${g.rounds[g.i].toLowerCase()}</small></div>
         <p class="mini">${'ontouchstart' in window ? 'לוחצים על האות במקלדת למטה' : 'לוחצים על האות במקלדת של המחשב (או למטה)'} · ${g.i + 1}/${g.rounds.length}</p>`}
    </div>` : `
    <div class="qcard lettercard">
      <p class="mini">${li === cIdx ? '⭐ אות השבוע' : 'אות שלמדתי'}</p>
      <div class="lprint" dir="ltr"><span>${L.L}</span><span>${L.L.toLowerCase()}</span></div>
      <p class="mini">בדפוס – אות גדולה ואות קטנה</p>
      <svg class="lhand" viewBox="0 0 320 170" dir="ltr" aria-label="האות בכתב יד"><text x="160" y="135" text-anchor="middle" class="draw" id="lhand">${L.L}${L.L.toLowerCase()}</text></svg>
      <div class="row center"><button class="btn ghost" data-act="ldraw">✏️ לראות שוב איך כותבים</button><button class="btn ghost" data-act="lsay">🔊 ${L.L}</button></div>
      <div class="lwords">${L.words.map(([e, en, he]) => `<button class="lword" data-act="lword" data-en="${esc(en)}"><span class="pic">${e}</span><b dir="ltr"><u>${esc(en.slice(0, 1))}</u>${esc(en.slice(1))}</b><small>${esc(he)}</small></button>`).join('')}</div>
      ${L.L === 'X' ? '<p class="mini">ל-X אין הרבה מילים שמתחילות בה – שומעים אותה בסוף המילה: fo<b>x</b>, bo<b>x</b></p>' : ''}
    </div>
    <h3>⌨️ איפה האות במקלדת?</h3>`}
  <div class="kb" dir="ltr">${kb}</div>
  ${g ? '' : `<button class="btn primary wide" data-act="kbGame">🎯 משחק: מצא את האות במקלדת</button>
  ${learned.length > 1 ? `<h3>האותיות שלמדתי</h3><div class="chips" dir="ltr">${learned.map((x, i) => `<button class="chip ${i === li ? 'on' : ''}" data-act="lpick" data-i="${i}">${x.L}${x.L.toLowerCase()}</button>`).join('')}</div>` : ''}`}`;
};
AFTER.letter = () => {
  const p = cur();
  if (!view.lg && !view.spoke) {
    view.spoke = true;
    const L = LETTERS[view.li != null ? view.li : curLetterIdx(p)];
    speakSeq([...(p.readHe ? [['האות של השבוע', 'he']] : []), [`${L.L}. ${L.words[0][1]}.`, 'en']]);
  }
  if (view.lg && !view.lg.done && p.readHe && view.lg.sayI !== view.lg.i) { view.lg.sayI = view.lg.i; speakSeq([[view.lg.rounds[view.lg.i], 'en']]); }
};
function startKbGame() {
  const p = cur(), cIdx = curLetterIdx(p), li = view.li != null ? view.li : cIdx;
  const cur1 = LETTERS[li].L, known = LETTERS.slice(0, cIdx + 1).map(x => x.L).filter(x => x !== cur1);
  const extra = shuffle(known.length ? known : KB_ROWS.join('').split('').filter(x => x !== cur1)).slice(0, 3);
  const rounds = shuffle([cur1, cur1, cur1, ...extra]).slice(0, 6);
  view.lg = { rounds, i: 0, first: 0, miss: false, coins: 0, done: false }; render();
}
function kbPress(ch) {
  const g = view.lg; if (!g || g.done || g.lockT) return;
  ch = String(ch || '').toUpperCase(); if (!/^[A-Z]$/.test(ch)) return;
  const p = cur(), target = g.rounds[g.i];
  g.flash = ch; g.flashOk = ch === target;
  if (ch === target) {
    if (!g.miss) { g.first++; p.coins += 2; g.coins += 2; }
    soundGood(); speak(ch);
    g.lockT = true; render();
    setTimeout(() => {
      g.lockT = false; g.flash = null; g.miss = false; g.i++;
      if (g.i >= g.rounds.length) {
        g.done = true; p.coins += 5; g.coins += 5; bumpStreak(p);
        p.log.push({ t: Date.now(), mode: 'letter', list: 'אות ' + LETTERS[view.li != null ? view.li : curLetterIdx(p)].L, total: g.rounds.length, first: g.first });
        if (p.log.length > 300) p.log = p.log.slice(-300);
        cheer();
      }
      save(); if (view.lg === g) render();
    }, 650);
  } else {
    g.miss = true; tone([300, 240], 0.12); render();
    setTimeout(() => { if (view.lg === g) { g.flash = null; render(); } }, 500);
  }
}
document.addEventListener('keydown', e => {
  if (view.name === 'letter' && view.lg && !view.lg.done && /^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); kbPress(e.key); }
});

/* ---------- הגדרות במסך ההורה ---------- */
function youngSettings() {
  return `<h3>🎒 מה כל ילד מתרגל</h3>${data.profiles.map(p => {
    const y = fixYoung(p).young, id = p.id;
    const cb = (key, label, checked) => `<label class="check"><input type="checkbox" data-yk="${key}" data-kid="${id}" ${checked ? 'checked' : ''}> ${label}</label>`;
    return `<details class="pw kidset" ${y.on ? 'open' : ''}>
      <summary>${p.avatar} ${esc(p.name)}${y.on ? ' · 🐣 מצב צעיר' : ''}</summary>
      ${cb('on', '🐣 מצב צעיר – חבילות תמונות ומשחקים בלי קריאה', y.on)}
      ${y.on ? `
        <p class="mini" style="margin:8px 0 2px">משחקי הצעירים:</p>
        ${cb('g.listen', '👂 שומעים ובוחרים', y.games.listen)}
        ${cb('g.parrot', '🦜 התוכי', y.games.parrot)}
        ${cb('g.memory', '🃏 זיכרון', y.games.memory)}
        ${cb('g.whatis', '🖼️ מה זה?', y.games.whatis)}
        ${cb('g.letter', '⭐ אות השבוע', y.games.letter)}
        <p class="mini" style="margin:8px 0 2px">החלקים של הגדולים:</p>
        ${cb('m.dictation', '✍️ הכתבה', y.modes.dictation)}
        ${cb('m.spelling', '🔤 איות', y.modes.spelling)}
        ${cb('m.meanings', '📖 פירושי מילים', y.modes.meanings)}
        ${cb('m.pronunciation', '🗣️ הגייה', y.modes.pronunciation)}
        ${cb('allPacks', '🔓 לפתוח את כל חבילות התמונות', y.allPacks)}
        ${y.games.letter ? `<label class="lbl">אות השבוע עכשיו</label>
          <select class="inp" data-yk="letter" data-kid="${id}" dir="ltr">${LETTERS.map((x, i) => `<option value="${i}" ${i === curLetterIdx(p) ? 'selected' : ''}>${x.L} ${x.L.toLowerCase()} – ${x.words[0][1]}</option>`).join('')}</select>
          <p class="mini">כל יום ראשון עוברים אוטומטית לאות הבאה</p>` : ''}` : ''}
    </details>`;
  }).join('')}`;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !el.dataset.yk) return;
  const p = data.profiles.find(x => x.id === el.dataset.kid); if (!p) return;
  const y = fixYoung(p).young, k = el.dataset.yk;
  if (k === 'on') y.on = el.checked;
  else if (k === 'allPacks') y.allPacks = el.checked;
  else if (k === 'letter') { y.letter.idx = +el.value; y.letter.week = weekKey(dayStr()); }
  else if (k.startsWith('g.')) y.games[k.slice(2)] = el.checked;
  else if (k.startsWith('m.')) y.modes[k.slice(2)] = el.checked;
  save();
  if (k === 'on' || k === 'g.letter') render(); else toast('נשמר ✓');
});

/* ---------- פעולות ---------- */
Object.assign(A, {
  openPack(el) {
    const p = cur(), i = +el.dataset.i;
    if (!packUnlocked(p, i)) { const prev = YOUNG_PACKS[i - 1]; return toast(`החבילה נפתחת כשלומדים ${Math.ceil(prev.words.length * YOUNG_UNLOCK)} מילים ב"${prev.name}" ⭐`); }
    go('list', { pid: view.pid, lid: el.dataset.id });
  },
  pickPic(el) { const s = view.s; if (!s || s.answered) return; s.q.chosen = +el.dataset.i; answer(norm(s.q.options[s.q.chosen].en) === norm(s.queue[s.idx].en)); },
  reveal() { const s = view.s; s.q.revealed = true; render(); speak(s.queue[s.idx].en); },
  selfOk() { answer(true); },
  selfNo() { answer(false); },
  recStart() { recStart(); },
  recCompare() { recCompare(); },
  memFlip(el) { memFlip(+el.dataset.i); },
  memAgain() { const l = curList(); if (l) startMemory(l.words); },
  memSayHelp() { speakSeq([['מוצאים זוגות: תמונה וצליל', 'he']]); },
  openLetter() { go('letter', { pid: view.pid }); },
  lpick(el) { go('letter', { pid: view.pid, li: +el.dataset.i }); },
  lsay() { const L = LETTERS[view.li != null ? view.li : curLetterIdx(cur())]; speak(L.L); },
  lword(el) { speak(el.dataset.en); },
  ldraw() { const t = document.getElementById('lhand'); if (t) { t.classList.remove('draw'); void t.getBoundingClientRect(); t.classList.add('draw'); } },
  kbGame() { startKbGame(); },
  kbExit() { view.lg = null; view.spoke = true; render(); },
  kbTap(el) { if (view.lg) kbPress(el.dataset.k); else speak(el.dataset.k); }
});
