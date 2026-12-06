'use strict';
/* ===== موتور مسابقه: توابع خالص، بدون وابستگی به DOM (قابل تست) ===== */
const MAX_PLAYERS = 32, MIN_PLAYERS = 4, NAME_MAX = 40;
const KO_LEGS = 3, FINAL_LEGS = 4;
const letter = g => 'ABCDEFGHIJKLMNOP'[g];

/* عدد تصادفی بدون سوگیری برای قرعه‌کشی */
function randInt(n) {
  const c = globalThis.crypto;
  if (!c || !c.getRandomValues) return Math.floor(Math.random() * n);
  const lim = Math.floor(4294967296 / n) * n, b = new Uint32Array(1);
  do c.getRandomValues(b); while (b[0] >= lim);
  return b[0] % n;
}
function shuffle(a, rnd = randInt) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* تعداد گروه‌های مجاز: هر گروه ۳ تا ۸ نفر */
function groupOptions(n) {
  const out = [];
  for (let k = 1; k <= 16; k++) if (Math.floor(n / k) >= 3 && Math.ceil(n / k) <= 8) out.push(k);
  return out;
}
/* پیشنهاد: گروه‌های حدوداً ۴ نفره، با اولویت توان ۲ (براکت بدون استراحت) */
function suggestGroups(n) {
  const score = k => Math.abs(n / k - 4) + ((k & (k - 1)) ? 0.6 : 0);
  return groupOptions(n).sort((a, b) => score(a) - score(b))[0];
}
function qualifyOptions(n, k) {
  const out = [];
  for (let q = 1; q <= Math.min(4, Math.floor(n / k) - 1); q++) if (k * q >= 2) out.push(q);
  return out;
}

/* ids به ترتیب سید است. سرگروه‌ها ثابت؛ بقیه گلدان به گلدان (بر اساس سید) تصادفی */
function drawGroups(ids, heads, k, rnd = randInt) {
  if (heads.length !== k || new Set(heads).size !== k) throw new Error('تعداد سرگروه‌ها باید برابر تعداد گروه‌ها باشد.');
  const groups = [...heads].sort((a, b) => a - b).map(h => [h]);
  const rest = ids.filter(i => !heads.includes(i)).sort((a, b) => a - b);
  for (let s = 0; s < rest.length; s += k) {
    const pot = shuffle(rest.slice(s, s + k), rnd);
    // گلدان ناقص آخر: گروه‌ها هم تصادفی انتخاب می‌شوند
    const order = shuffle([...Array(k).keys()], rnd);
    pot.forEach((p, i) => groups[order[i]].push(p));
  }
  return groups;
}

/* برنامه دوره‌ای (circle method): در هر دور هیچ بازیکنی دو بازی ندارد */
function roundRobin(ids) {
  const a = ids.slice(); if (a.length % 2) a.push(null);
  const n = a.length, out = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const x = a[i], y = a[n - 1 - i];
      if (x !== null && y !== null) out.push({ round: r + 1, p1: x, p2: y });
    }
    a.splice(1, 0, a.pop());
  }
  return out;
}
const mkey = (a, b) => Math.min(a, b) + '-' + Math.max(a, b);
function groupMatches(S) {
  const out = [];
  S.groups.forEach((ids, g) => roundRobin(ids).forEach(m => {
    const key = mkey(m.p1, m.p2);
    out.push({ ...m, g, key, r: S.gr[key] || null });
  }));
  return out.sort((a, b) => a.round - b.round || a.g - b.g);
}
/* نتیجه با شناسه کوچک‌تر به‌عنوان نفر اول ذخیره می‌شود؛ این تابع آن را جهت‌دهی می‌کند */
function orient(r, p1, p2) {
  if (!r || p1 < p2) return r;
  return { l1: r.l2, l2: r.l1, a1: r.a2, a2: r.a1, h1: r.h2, h2: r.h1, c1: r.c2, c2: r.c1 };
}

const IMPOSSIBLE_CO = [159, 162, 163, 165, 166, 168, 169];
function validateResult(r, target) {
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!r || !int(r.l1, 0, target) || !int(r.l2, 0, target)) return `تعداد لگ باید بین ۰ تا ${target} باشد.`;
  if ((r.l1 === target) === (r.l2 === target)) return `دقیقاً یک بازیکن باید به ${target} لگ برسد.`;
  for (const s of [1, 2]) {
    const a = r['a' + s], h = r['h' + s], c = r['c' + s];
    if (a != null && !(Number.isFinite(a) && a >= 0 && a <= 167)) return 'میانگین سه دارت باید بین ۰ تا ۱۶۷ باشد.';
    if (h != null && !int(h, 0, 99)) return 'تعداد ۱۸۰ نامعتبر است.';
    if (c != null && !(int(c, 2, 170) && !IMPOSSIBLE_CO.includes(c))) return 'چک‌اوت باید عددی ممکن بین ۲ تا ۱۷۰ باشد.';
  }
  return null;
}
const cleanResult = r => {
  const o = {};
  for (const k of ['l1', 'l2', 'a1', 'a2', 'h1', 'h2', 'c1', 'c2']) o[k] = typeof r[k] === 'number' ? r[k] : null;
  return o;
};

function emptyStat(id) { return { id, p: 0, w: 0, l: 0, lf: 0, la: 0, as: 0, an: 0, h: 0, c: 0 }; }
function addStat(s, lf, la, avg, h, c) {
  s.p++; lf > la ? s.w++ : s.l++; s.lf += lf; s.la += la;
  if (avg != null) { s.as += avg; s.an++; }
  s.h += h || 0; s.c = Math.max(s.c, c || 0);
}
function statsFor(ids, matches) {
  const m = new Map(ids.map(i => [i, emptyStat(i)]));
  for (const x of matches) {
    if (!x.r) continue;
    // نتایج گروهی نسبت به شناسه ذخیره شده‌اند؛ نتایج حذفی از قبل هم‌جهت با p1/p2 هستند
    const r = x.g != null ? orient(x.r, x.p1, x.p2) : x.r;
    if (m.has(x.p1)) addStat(m.get(x.p1), r.l1, r.l2, r.a1, r.h1, r.c1);
    if (m.has(x.p2)) addStat(m.get(x.p2), r.l2, r.l1, r.a2, r.h2, r.c2);
  }
  return m;
}
const avgOf = s => s.an ? s.as / s.an : null;

/* ترتیب تفکیک: برد ← تفاضل لگ ← لگ برده ← رودررو (برد، تفاضل، لگ) ← میانگین ← بول‌آف ← سید (موقت) */
const CRITERIA = ['برد', 'تفاضل لگ', 'لگ برده', 'برد رودررو', 'تفاضل لگ رودررو', 'لگ برده رودررو', 'میانگین سه دارت', 'بول‌آف'];
const H2H = 3;
function standings(ids, matches, bull = {}) {
  const st = statsFor(ids, matches), unresolved = [], decided = {};
  const keys = (set, c) => {
    if (c < 3) return set.map(i => { const s = st.get(i); return [s.w, s.lf - s.la, s.lf][c]; });
    if (c < 6) {
      const mini = statsFor(set, matches.filter(x => set.includes(x.p1) && set.includes(x.p2)));
      return set.map(i => { const s = mini.get(i); return [s.w, s.lf - s.la, s.lf][c - 3]; });
    }
    if (c === 6) return set.every(i => avgOf(st.get(i)) != null) ? set.map(i => avgOf(st.get(i))) : set.map(() => 0);
    return set.every(i => bull[i]) ? set.map(i => -bull[i]) : set.map(() => 0);
  };
  const resolve = (set, c) => {
    if (set.length < 2) return set;
    if (c >= CRITERIA.length) { const s = [...set].sort((a, b) => a - b); unresolved.push(s); return s; }
    const k = keys(set, c), val = new Map(set.map((id, i) => [id, k[i]]));
    const sorted = [...set].sort((a, b) => val.get(b) - val.get(a));
    const parts = [];
    for (const id of sorted) {
      const last = parts[parts.length - 1];
      if (last && Math.abs(val.get(last[0]) - val.get(id)) < 1e-9) last.push(id); else parts.push([id]);
    }
    if (parts.length === 1) return resolve(set, c + 1);
    if (c > 0) parts.forEach(p => p.forEach(id => decided[id] = CRITERIA[c]));
    // پس از جداشدن در رودررو، زیرمجموعهٔ باقی‌مانده دوباره رودررو سنجیده می‌شود
    return parts.flatMap(p => resolve(p, c >= H2H && c < 6 ? H2H : c + 1));
  };
  const order = resolve([...ids], 0);
  return { rows: order.map(id => st.get(id)), unresolved, decided };
}

/* مقایسهٔ بازیکنان گروه‌های مختلف (گروه‌ها ممکن است هم‌اندازه نباشند، پس نسبتی) */
function perfCompare(a, b) {
  const f = s => { const n = s.p || 1; return [s.w / n, (s.lf - s.la) / n, s.lf / n, avgOf(s) || 0]; };
  const x = f(a), y = f(b);
  for (let i = 0; i < 4; i++) if (Math.abs(x[i] - y[i]) > 1e-9) return y[i] - x[i];
  return a.id - b.id;
}
function groupTables(S) {
  const ms = groupMatches(S);
  return S.groups.map((ids, g) => {
    const own = ms.filter(m => m.g === g);
    const t = standings(ids, own, S.bull);
    t.done = own.every(m => m.r);
    // تساوی حل‌نشده‌ای که مرز صعود را قطع می‌کند
    t.blocking = t.done ? t.unresolved.filter(u => {
      const pos = u.map(id => t.rows.findIndex(r => r.id === id));
      return Math.min(...pos) < S.q && Math.max(...pos) >= S.q;
    }) : [];
    return t;
  });
}

function seedOrder(size) {
  let a = [1];
  while (a.length < size) { const n = a.length * 2; a = a.flatMap(x => [x, n + 1 - x]); }
  return a;
}
/* سیدبندی مرحله حذفی + دورکردن هم‌گروه‌ها از یکدیگر */
function buildBracket(S) {
  const tables = groupTables(S);
  if (!tables.every(t => t.done)) throw new Error('هنوز همهٔ بازی‌های گروهی ثبت نشده‌اند.');
  if (tables.some(t => t.blocking.length)) throw new Error('تساوی تعیین‌کننده وجود دارد؛ ابتدا نتیجهٔ بول‌آف را ثبت کنید.');
  const quals = [];
  for (let pos = 0; pos < S.q; pos++)
    quals.push(...tables.map((t, g) => ({ ...t.rows[pos], g, pos })).sort(perfCompare));
  const size = 2 ** Math.ceil(Math.log2(quals.length)), order = seedOrder(size), rounds = Math.log2(size);
  const penalty = list => {
    let sum = 0;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++)
      if (list[i].g === list[j].g) {
        const meet = 32 - Math.clz32(order.indexOf(i + 1) ^ order.indexOf(j + 1));
        sum += 8 ** (rounds - meet);
      }
    return sum;
  };
  let best = penalty(quals), improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < quals.length; i++) for (let j = i + 1; j < quals.length; j++) {
      if (quals[i].pos !== quals[j].pos || quals[i].pos === 0) continue; // سرگروه‌ها جابه‌جا نمی‌شوند
      [quals[i], quals[j]] = [quals[j], quals[i]];
      const p = penalty(quals);
      if (p < best) { best = p; improved = true; } else [quals[i], quals[j]] = [quals[j], quals[i]];
    }
  }
  return { seeds: quals.map(q => q.id), res: {} };
}

/* براکت از روی سیدها و نتایج ساخته می‌شود؛ نتیجه‌ای که بازیکنانش عوض شده نادیده گرفته می‌شود */
function bracketView(S) {
  const seeds = S.ko.seeds, size = 2 ** Math.ceil(Math.log2(seeds.length)), count = Math.log2(size);
  const slots = seedOrder(size).map(n => seeds[n - 1] ?? null);
  const make = (key, p1, p2, target, bye) => {
    const m = { key, p1, p2, target, bye, r: null, winner: null, loser: null };
    if (bye) { m.winner = p1 ?? p2; return m; }
    const x = S.ko.res[key];
    if (p1 != null && p2 != null && x && x.p1 === p1 && x.p2 === p2 && !validateResult(x.r, target)) {
      m.r = x.r; [m.winner, m.loser] = x.r.l1 > x.r.l2 ? [p1, p2] : [p2, p1];
    }
    return m;
  };
  const rounds = [];
  for (let r = 0; r < count; r++) {
    const list = [];
    for (let i = 0; i < size >> (r + 1); i++) {
      const p1 = r ? rounds[r - 1][2 * i].winner : slots[2 * i];
      const p2 = r ? rounds[r - 1][2 * i + 1].winner : slots[2 * i + 1];
      list.push(make(r + '-' + i, p1, p2, r === count - 1 ? FINAL_LEGS : KO_LEGS, r === 0 && (p1 == null || p2 == null)));
    }
    rounds.push(list);
  }
  let third = null;
  if (S.third && count >= 2) {
    const [a, b] = rounds[count - 2];
    third = make('third', a.loser, b.loser, KO_LEGS, a.bye || b.bye);
  }
  const final = rounds[count - 1][0];
  const done = final.winner != null && (!third || third.bye || third.winner != null);
  return { rounds, third, final, done };
}
const roundName = (r, count) => ['فینال', 'نیمه‌نهایی', 'یک‌چهارم نهایی', 'یک‌هشتم نهایی', 'یک‌شانزدهم نهایی'][count - 1 - r];

function allMatches(S) {
  const out = S.groups.length ? groupMatches(S) : [];
  if (S.ko) { const v = bracketView(S); out.push(...v.rounds.flat(), ...(v.third ? [v.third] : [])); }
  return out.filter(m => m.r);
}
function finalRanking(S) {
  if (!S.ko) return null;
  const v = bracketView(S);
  if (!v.done) return null;
  const stats = statsFor(S.players.map((_, i) => i + 1), allMatches(S));
  const out = [], seen = new Set();
  const push = (id, stage) => { if (id != null && !seen.has(id)) { seen.add(id); out.push({ ...stats.get(id), stage }); } };
  const sortPush = (ids, stage) => ids.filter(i => i != null).map(i => stats.get(i)).sort(perfCompare).forEach(s => push(s.id, stage));
  push(v.final.winner, 'قهرمان'); push(v.final.loser, 'نایب‌قهرمان');
  const n = v.rounds.length;
  if (v.third) {
    if (v.third.bye) push(v.third.winner, 'سوم');
    else { push(v.third.winner, 'سوم'); push(v.third.loser, 'چهارم'); }
  }
  for (let r = n - 2; r >= 0; r--) sortPush(v.rounds[r].map(m => m.loser), 'حذف در ' + roundName(r, n));
  const tables = groupTables(S);
  const maxSize = Math.max(...S.groups.map(g => g.length));
  for (let pos = S.q; pos < maxSize; pos++)
    sortPush(tables.map(t => t.rows[pos]?.id ?? null), `رتبه ${pos + 1} گروه`);
  return out.map((x, i) => ({ ...x, rank: i + 1 }));
}

/* داده‌ی واردشده (فایل/حافظه) غیرقابل‌اعتماد است: فقط ساختار معتبر بازسازی می‌شود */
function sanitize(o) {
  const fail = () => { throw new Error('فایل پشتیبان معتبر نیست.'); };
  if (!o || o.v !== 1 || !Array.isArray(o.players) || o.players.length > MAX_PLAYERS) fail();
  const players = o.players.map(p => typeof p === 'string' && p.trim() ? p.trim().slice(0, NAME_MAX) : fail());
  const n = players.length;
  const S = { v: 1, title: String(o.title ?? '').slice(0, 80), players, q: 2, boards: 1, third: o.third !== false, groups: [], gr: {}, bull: {}, ko: null };
  if (Number.isInteger(o.boards) && o.boards >= 1 && o.boards <= 16) S.boards = o.boards;
  if (!Array.isArray(o.groups) || !o.groups.length) return S;
  const flat = o.groups.flat();
  if (n < MIN_PLAYERS || flat.length !== n || new Set(flat).size !== n || !flat.every(i => Number.isInteger(i) && i >= 1 && i <= n)) fail();
  if (!groupOptions(n).includes(o.groups.length) || !o.groups.every(g => Array.isArray(g) && g.length >= 3)) fail();
  S.groups = o.groups.map(g => g.slice());
  if (!qualifyOptions(n, S.groups.length).includes(o.q)) fail();
  S.q = o.q;
  for (const m of groupMatches(S)) {
    const r = o.gr?.[m.key];
    if (r && !validateResult(r, KO_LEGS)) S.gr[m.key] = cleanResult(r);
  }
  for (let i = 1; i <= n; i++) { const b = o.bull?.[i]; if (Number.isInteger(b) && b >= 1 && b <= 8) S.bull[i] = b; }
  if (o.ko) {
    const s = o.ko.seeds;
    if (!Array.isArray(s) || s.length !== S.groups.length * S.q || new Set(s).size !== s.length || !s.every(i => flat.includes(i))) fail();
    S.ko = { seeds: s.slice(), res: {} };
    for (const [k, x] of Object.entries(o.ko.res || {}))
      if (/^(third|\d-\d{1,2})$/.test(k) && x?.r && (!validateResult(x.r, KO_LEGS) || !validateResult(x.r, FINAL_LEGS)))
        S.ko.res[k] = { p1: x.p1, p2: x.p2, r: cleanResult(x.r) };
  }
  return S;
}

'use strict';
/* ===== رابط کاربری ===== */
const KEY = 'irandart-cup-v1';
const framed = window.self !== window.top; // داخل پیش‌نمایش وب: چاپ و دانلود مسدود است
const $ = s => document.querySelector(s);
/* همهٔ متن‌های کاربر پیش از ورود به HTML امن‌سازی می‌شوند (جلوگیری از XSS) */
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fa = v => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const en = v => String(v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.');
const signed = n => n > 0 ? '+' + fa(n) : n < 0 ? '−' + fa(-n) : fa(0);
const fresh = () => ({ v: 1, title: '', players: [], q: 2, boards: 2, third: true, groups: [], gr: {}, bull: {}, ko: null });

let S = fresh(), tab = 'setup', draft = { text: '', k: null, heads: null };
try { const raw = localStorage.getItem(KEY); if (raw) { S = sanitize(JSON.parse(raw)); draft.text = S.players.join('\n'); if (S.groups.length) tab = S.ko ? 'ko' : 'groups'; } } catch { /* ذخیرهٔ خراب یا در دسترس نبودن حافظه */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('ذخیرهٔ خودکار ممکن نیست؛ از پشتیبان‌گیری استفاده کنید.'); } }

const name = id => esc(S.players[id - 1] ?? '');
const who = id => `<span class="seed">${fa(id)}</span> ${name(id)}`;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 4000); }
function modal(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
function ask(text, yes) {
  const d = modal(`<h3>تأیید</h3><p>${esc(text)}</p><div class="row"><button class="primary" id="ok">بله، انجام بده</button><button data-close>انصراف</button></div>`);
  d.querySelector('#ok').onclick = () => { d.close(); yes(); };
}

const names = () => draft.text.split('\n').map(s => s.replace(/^\s*[\d۰-۹]+\s*[.\-)]\s*/, '').trim().slice(0, NAME_MAX)).filter(Boolean);

function setupView() {
  const list = names(), n = list.length, locked = S.groups.length > 0;
  if (locked) return `<section><h2>قرعه‌کشی انجام شده است</h2><p>${fa(S.players.length)} بازیکن در ${fa(S.groups.length)} گروه. برای تغییر اسامی باید مسابقه را از نو شروع کنید.</p><button class="danger" data-act="reset">شروع مسابقهٔ جدید</button></section>`;
  let opts = '';
  const dup = list.filter((x, i) => list.indexOf(x) !== i);
  let problem = n < MIN_PLAYERS ? `حداقل ${fa(MIN_PLAYERS)} نفر لازم است.` : n > MAX_PLAYERS ? `حداکثر ${fa(MAX_PLAYERS)} نفر مجاز است.` : dup.length ? `نام تکراری: ${esc(dup[0])}` : '';
  if (!problem) {
    const ks = groupOptions(n);
    if (!ks.includes(draft.k)) { draft.k = suggestGroups(n); draft.heads = null; }
    const k = draft.k, qs = qualifyOptions(n, k);
    if (!qs.includes(S.q)) S.q = qs.includes(2) ? 2 : qs[0];
    if (!draft.heads) draft.heads = [...Array(k)].map((_, i) => i + 1);
    const lo = Math.floor(n / k), extra = n % k, total = k * S.q, size = 2 ** Math.ceil(Math.log2(total));
    opts = `<div class="grid2">
      <label>تعداد گروه<select data-set="k">${ks.map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${fa(x)} گروه</option>`).join('')}</select></label>
      <label>صعود از هر گروه<select data-set="q">${qs.map(x => `<option value="${x}" ${x === S.q ? 'selected' : ''}>${fa(x)} نفر</option>`).join('')}</select></label>
      <label>تعداد تختهٔ دارت<select data-set="boards">${[...Array(16)].map((_, i) => `<option value="${i + 1}" ${i + 1 === S.boards ? 'selected' : ''}>${fa(i + 1)}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-set="third" ${S.third ? 'checked' : ''}> بازی رده‌بندی (مقام سوم)</label></div>
      <p class="note">${extra ? `${fa(extra)} گروه ${fa(lo + 1)} نفره و ${fa(k - extra)} گروه ${fa(lo)} نفره` : `${fa(k)} گروه ${fa(lo)} نفره`}؛ ${fa(total)} نفر صعود می‌کنند${size > total ? `، ${fa(size - total)} سید برتر دور اول استراحت دارند` : ''}.</p>
      <h3>سرگروه‌ها <small>(${fa(draft.heads.length)} از ${fa(k)})</small></h3>
      <div class="chips">${list.map((p, i) => `<button class="chip" aria-pressed="${draft.heads.includes(i + 1)}" data-head="${i + 1}"><span class="seed">${fa(i + 1)}</span> ${esc(p)}</button>`).join('')}</div>
      <div class="row"><button class="primary" data-act="draw" ${draft.heads.length !== k ? 'disabled' : ''}>قرعه‌کشی گروه‌ها</button><button data-act="topheads">سرگروه = سیدهای برتر</button></div>`;
  }
  return `<section><h2>ثبت‌نام و سیدبندی</h2>
    <label>عنوان مسابقه<input id="title" maxlength="80" value="${esc(S.title)}" placeholder="جام دارت ایستگاه"></label>
    <label>بازیکنان، هر خط یک نفر، به ترتیب سید (خط اول = سید ۱)<textarea id="players" rows="12" placeholder="علی رضایی&#10;محمد کریمی">${esc(draft.text)}</textarea></label>
    <div class="row"><span>${fa(n)} نفر</span><button data-act="sample">پر کردن با ۳۲ نام نمونه</button></div>
    ${problem ? `<p class="note">${problem}</p>` : opts}</section>`;
}

function matchRow(m, board, label) {
  const r = m.r ? orient(m.r, m.p1, m.p2) : null;
  return `<button class="match" data-gm="${m.key}">
    <span class="meta">${label} · تخته ${fa(board)}</span>
    <span class="p ${r && r.l1 > r.l2 ? 'win' : ''}">${who(m.p1)}</span>
    <b class="score">${r ? `<bdi>${fa(r.l1)}</bdi> : <bdi>${fa(r.l2)}</bdi>` : 'ثبت'}</b>
    <span class="p ${r && r.l2 > r.l1 ? 'win' : ''}">${who(m.p2)}</span></button>`;
}
/* هر دور، بازی‌ها بازیکن مشترک ندارند؛ تخته‌ها به‌ترتیب نوبت پخش می‌شوند */
function boardMap(ms) {
  const k = S.groups.length, seen = {}, out = {};
  for (const m of ms) { const id = m.round + '-' + m.g, j = seen[id] = (seen[id] ?? -1) + 1; out[m.key] = (S.boards <= k ? m.g % S.boards : (m.g + j * k) % S.boards) + 1; }
  return out;
}
function groupsView() {
  if (!S.groups.length) return `<section><p>ابتدا در بخش ثبت‌نام قرعه‌کشی کنید.</p></section>`;
  const tables = groupTables(S), ms = groupMatches(S), boards = boardMap(ms);
  const left = ms.filter(m => !m.r).length, blocked = tables.some(t => t.blocking.length);
  return `<section><div class="row between"><h2>مرحلهٔ گروهی <small>اولین نفر با ${fa(KO_LEGS)} لگ برنده است</small></h2>
    <span>${fa(ms.length - left)} از ${fa(ms.length)} بازی</span></div>
    <div class="groups">${tables.map((t, g) => `<article class="card"><h3>گروه ${letter(g)}</h3>
      <div class="scroll"><table><thead><tr><th>#</th><th class="nm">بازیکن</th><th>بازی</th><th>برد</th><th>باخت</th><th>لگ+</th><th>لگ−</th><th>تفاضل</th><th>میانگین</th></tr></thead><tbody>
      ${t.rows.map((s, i) => `<tr class="${i < S.q ? 'q' : ''}"><td>${fa(i + 1)}</td><td class="nm">${who(s.id)}${t.decided[s.id] && s.p ? `<small>تفکیک با ${t.decided[s.id]}</small>` : ''}</td><td>${fa(s.p)}</td><td><b>${fa(s.w)}</b></td><td>${fa(s.l)}</td><td>${fa(s.lf)}</td><td>${fa(s.la)}</td><td><bdi>${signed(s.lf - s.la)}</bdi></td><td>${s.an ? fa(avgOf(s).toFixed(1)) : '–'}</td></tr>`).join('')}
      </tbody></table></div>
      ${t.done ? t.unresolved.map(u => `<div class="warn">تساوی کامل: ${u.map(name).join('، ')}. ${t.blocking.includes(u) ? 'برای تعیین صعود، بول‌آف لازم است.' : 'فعلاً بر اساس سید مرتب شده‌اند.'} <button data-bull="${u.join(',')}">ثبت نتیجهٔ بول‌آف</button></div>`).join('') : ''}
      <details data-g="${g}" ${openGroups.has(g) ? 'open' : ''}><summary>بازی‌ها (${fa(ms.filter(m => m.g === g && m.r).length)}/${fa(ms.filter(m => m.g === g).length)})</summary>
      ${ms.filter(m => m.g === g).map(m => matchRow(m, boards[m.key], 'دور ' + fa(m.round))).join('')}</details></article>`).join('')}</div>
    <p class="note">ترتیب تعیین رتبه: ${CRITERIA.join(' ← ')}.</p>
    <div class="row"><button class="primary" data-act="ko" ${left || blocked || S.ko ? 'disabled' : ''}>${S.ko ? 'براکت ساخته شده است' : 'ساخت براکت حذفی'}</button></div></section>`;
}

function koView() {
  if (!S.ko) return `<section><p>براکت پس از پایان مرحلهٔ گروهی و زدن «ساخت براکت حذفی» ساخته می‌شود.</p></section>`;
  const v = bracketView(S), n = v.rounds.length;
  const card = (m, i, tag) => {
    const side = (id, s) => `<span class="side ${m.winner === id && id != null ? 'win' : ''}"><span>${id == null ? `<i>${m.bye ? 'استراحت' : 'در انتظار'}</i>` : who(id)}</span><b>${m.r ? fa(m.r['l' + s]) : ''}</b></span>`;
    const playable = !m.bye && m.p1 != null && m.p2 != null;
    return `<button class="tie" ${playable ? `data-ko="${m.key}"` : 'disabled'}><span class="meta">${tag}${m.bye ? '' : ` · تخته ${fa(i % S.boards + 1)} · تا ${fa(m.target)} لگ`}</span>${side(m.p1, 1)}${side(m.p2, 2)}</button>`;
  };
  return `<section><h2>مرحلهٔ حذفی</h2><p class="note">سید حذفی از عملکرد گروهی محاسبه می‌شود (عدد کنار نام، سید اولیه است). برای دیدن همهٔ دورها افقی بکشید.</p>
    ${v.final.winner != null ? `<div class="champ">قهرمان: <strong>${name(v.final.winner)}</strong></div>` : ''}
    <div class="scroll"><div class="bracket">${v.rounds.map((list, r) => `<div class="round"><h3>${roundName(r, n)}</h3><div class="col">${list.map((m, i) => `<div class="cell">${card(m, i, 'بازی ' + fa(i + 1))}</div>`).join('')}</div></div>`).join('')}</div></div>
    ${v.third ? `<h3>رده‌بندی (مقام سوم)</h3><div class="thirdbox">${card(v.third, 0, 'مقام سوم')}</div>` : ''}
    <div class="row"><button class="danger" data-act="delko">حذف براکت</button></div></section>`;
}

const HEAD = ['رتبه', 'بازیکن', 'سید', 'نسبت به سید', 'مرحله', 'بازی', 'برد', 'باخت', 'لگ+', 'لگ−', 'تفاضل', 'میانگین', '۱۸۰', 'بهترین چک‌اوت'];
function resultsView() {
  const rank = finalRanking(S);
  if (!rank) return `<section><h2>نتایج نهایی</h2><p>جدول رده‌بندی پس از ثبت فینال${S.third ? ' و بازی مقام سوم' : ''} نمایش داده می‌شود.</p></section>`;
  const delta = x => { const d = x.id - x.rank; return `<bdi class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '▲ ' + fa(d) : d < 0 ? '▼ ' + fa(-d) : '='}</bdi>`; };
  return `<section><h2>${esc(S.title || 'مسابقهٔ دارت')}: رده‌بندی نهایی</h2>
    <ol class="podium">${rank.slice(0, 3).map(x => `<li class="m${x.rank}"><span>${x.stage}</span><strong>${name(x.id)}</strong><small>سید ${fa(x.id)}</small></li>`).join('')}</ol>
    <div class="scroll"><table class="final"><thead><tr>${HEAD.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
    ${rank.map(x => `<tr class="r${x.rank}"><td><b>${fa(x.rank)}</b></td><td class="nm">${name(x.id)}</td><td>${fa(x.id)}</td><td>${delta(x)}</td><td>${x.stage}</td><td>${fa(x.p)}</td><td>${fa(x.w)}</td><td>${fa(x.l)}</td><td>${fa(x.lf)}</td><td>${fa(x.la)}</td><td><bdi>${signed(x.lf - x.la)}</bdi></td><td>${x.an ? fa(avgOf(x).toFixed(1)) : '–'}</td><td>${fa(x.h)}</td><td>${x.c ? fa(x.c) : '–'}</td></tr>`).join('')}
    </tbody></table></div>
    ${framed ? '' : '<div class="row"><button data-act="csv">خروجی اکسل (CSV)</button><button data-act="print">چاپ / PDF</button></div>'}</section>`;
}

const openGroups = new Set([0]);
const VIEWS = { setup: setupView, groups: groupsView, ko: koView, results: resultsView };
function render() {
  const sc = $('.bracket')?.parentElement.scrollLeft;
  $('#view').innerHTML = VIEWS[tab]();
  if (sc && $('.bracket')) $('.bracket').parentElement.scrollLeft = sc;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  $('#cup').textContent = S.title || 'جام دارت';
}

function resultDialog(p1, p2, target, current, onSave, onClear) {
  const field = (k, label, mode = 'numeric') => `<label>${label}<input name="${k}" inputmode="${mode}" maxlength="6" autocomplete="off" value="${current && current[k] != null ? current[k] : ''}"></label>`;
  const side = (id, s) => `<fieldset><legend>${who(id)}</legend>${field('l' + s, 'لگ برده')}<details><summary>آمار اختیاری</summary>${field('a' + s, 'میانگین سه دارت', 'decimal')}${field('h' + s, 'تعداد ۱۸۰')}${field('c' + s, 'بالاترین چک‌اوت')}</details></fieldset>`;
  const quick = [];
  for (let i = 0; i < target; i++) quick.push([target, i]);
  for (let i = target - 1; i >= 0; i--) quick.push([i, target]);
  const d = modal(`<form novalidate><h3>ثبت نتیجه (تا ${fa(target)} لگ)</h3>
    <div class="quick">${quick.map(([a, b]) => `<button type="button" data-q="${a},${b}"><bdi>${fa(a)}</bdi> : <bdi>${fa(b)}</bdi></button>`).join('')}</div>
    <div class="grid2">${side(p1, 1)}${side(p2, 2)}</div><p class="warn" id="err" hidden></p>
    <div class="row"><button class="primary">ذخیره</button><button type="button" data-close>بستن</button>${current ? '<button type="button" class="danger" id="clear">پاک کردن نتیجه</button>' : ''}</div></form>`);
  const f = d.querySelector('form');
  d.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const [a, c] = b.dataset.q.split(','); f.l1.value = a; f.l2.value = c; });
  f.onsubmit = e => {
    e.preventDefault();
    const r = {};
    for (const k of ['l1', 'l2', 'a1', 'a2', 'h1', 'h2', 'c1', 'c2']) { const t = en(f[k].value).trim(); r[k] = t === '' ? null : Number(t); }
    const err = validateResult(r, target);
    if (err) { const p = d.querySelector('#err'); p.textContent = fa(err); p.hidden = false; return; }
    d.close(); onSave(r);
  };
  if (current) d.querySelector('#clear').onclick = () => { d.close(); onClear(); };
}
/* تغییر مرحلهٔ گروهی، براکت ساخته‌شده را نامعتبر می‌کند */
function changeGroups(apply) {
  const go = () => { S.ko = null; apply(); save(); render(); };
  S.ko ? ask('با تغییر نتایج گروهی، براکت حذفی و همهٔ نتایج آن پاک می‌شود. ادامه می‌دهید؟', go) : go();
}
function editGroup(key) {
  const m = groupMatches(S).find(x => x.key === key);
  const flip = r => orient(r, m.p1, m.p2);
  resultDialog(m.p1, m.p2, KO_LEGS, m.r && flip(m.r),
    r => changeGroups(() => { S.gr[key] = flip(r); S.groups.find(g => g.includes(m.p1)).forEach(i => delete S.bull[i]); }),
    () => changeGroups(() => delete S.gr[key]));
}
function editKo(key) {
  const v = bracketView(S), m = [...v.rounds.flat(), v.third].find(x => x && x.key === key);
  const apply = rec => {
    const old = JSON.stringify(S.ko.res);
    if (rec) S.ko.res[key] = rec; else delete S.ko.res[key];
    // نتایج وابسته‌ای که بازیکنانشان تغییر کرده حذف می‌شوند
    const nv = bracketView(S);
    for (const x of [...nv.rounds.flat(), nv.third]) if (x && !x.r) delete S.ko.res[x.key];
    const lost = Object.keys(JSON.parse(old)).filter(k => k !== key && !S.ko.res[k]);
    save(); render(); if (lost.length) toast('نتایج بازی‌های وابسته پاک شد؛ دوباره ثبت کنید.');
  };
  resultDialog(m.p1, m.p2, m.target, m.r, r => apply({ p1: m.p1, p2: m.p2, r }), () => apply(null));
}
function bullDialog(ids) {
  const d = modal(`<form><h3>ترتیب بول‌آف</h3><p>هر کس دارتش به مرکز نزدیک‌تر بود رتبهٔ ۱ می‌گیرد.</p>
    ${ids.map((id, i) => `<label>${who(id)}<select name="b${id}">${ids.map((_, j) => `<option value="${j + 1}" ${i === j ? 'selected' : ''}>${fa(j + 1)}</option>`).join('')}</select></label>`).join('')}
    <p class="warn" id="err" hidden>رتبه‌ها نباید تکراری باشند.</p><div class="row"><button class="primary">ذخیره</button><button type="button" data-close>انصراف</button></div></form>`);
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const val = ids.map(id => Number(e.target['b' + id].value));
    if (new Set(val).size !== val.length) { d.querySelector('#err').hidden = false; return; }
    d.close(); changeGroups(() => ids.forEach((id, i) => S.bull[id] = val[i]));
  };
}
function download(file, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = file; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCsv() {
  // پیشگیری از CSV injection: خانه‌ای که با = + - @ شروع شود خنثی می‌شود
  const cell = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = finalRanking(S).map(x => [x.rank, S.players[x.id - 1], x.id, x.id - x.rank, x.stage, x.p, x.w, x.l, x.lf, x.la, x.lf - x.la, x.an ? Number(avgOf(x).toFixed(2)) : '', x.h, x.c || '']);
  download('darts-results.csv', '﻿' + [HEAD, ...rows].map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}
function backupDialog() {
  const d = modal(`<h3>پشتیبان و بازیابی</h3><p>متن زیر کل مسابقه است. برای بازیابی، متن پشتیبان را جایگزین کنید و «بازیابی» را بزنید.</p>
    <textarea id="bk" rows="8" dir="ltr">${esc(JSON.stringify(S))}</textarea>
    <input type="file" id="file" accept=".json,application/json">
    <div class="row"><button id="copy">کپی</button>${framed ? '' : '<button id="dl">دانلود فایل</button>'}<button class="primary" id="load">بازیابی</button><button data-close>بستن</button></div>`);
  const box = d.querySelector('#bk');
  d.querySelector('#copy').onclick = () => { box.select(); (navigator.clipboard?.writeText(box.value) ?? Promise.reject()).then(() => toast('کپی شد'), () => toast('متن انتخاب شد؛ دستی کپی کنید.')); };
  const dl = d.querySelector('#dl'); if (dl) dl.onclick = () => download('darts-backup.json', box.value, 'application/json');
  d.querySelector('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 200000) return toast('فایل بیش از حد بزرگ است.'); box.value = await f.text(); };
  d.querySelector('#load').onclick = () => {
    let next;
    try { next = sanitize(JSON.parse(box.value)); } catch { return toast('متن پشتیبان معتبر نیست.'); }
    d.close(); ask('مسابقهٔ فعلی با پشتیبان جایگزین شود؟', () => { S = next; draft = { text: S.players.join('\n'), k: null, heads: null }; tab = S.groups.length ? 'groups' : 'setup'; save(); render(); });
  };
}

const ACTIONS = {
  sample() { draft.text = [...Array(32)].map((_, i) => 'بازیکن ' + fa(i + 1)).join('\n'); draft.heads = null; render(); },
  topheads() { draft.heads = null; render(); },
  draw() {
    const list = names();
    try { S.groups = drawGroups(list.map((_, i) => i + 1), draft.heads, draft.k); } catch (e) { return toast(e.message); }
    Object.assign(S, { players: list, gr: {}, bull: {}, ko: null }); tab = 'groups'; save(); render();
  },
  ko() { try { S.ko = buildBracket(S); } catch (e) { return toast(e.message); } tab = 'ko'; save(); render(); },
  delko() { ask('براکت و نتایج حذفی پاک شود؟', () => { S.ko = null; tab = 'groups'; save(); render(); }); },
  reset() { ask('همهٔ گروه‌ها و نتایج پاک می‌شود (اسامی می‌ماند). ادامه می‌دهید؟', () => { S = { ...fresh(), title: S.title, players: S.players, boards: S.boards, third: S.third }; draft = { text: S.players.join('\n'), k: null, heads: null }; tab = 'setup'; save(); render(); }); },
  backup: backupDialog, csv: exportCsv, print() { window.print(); }
};
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if ('close' in d) $('#dlg').close();
  else if (d.tab) { tab = d.tab; render(); }
  else if (d.act) ACTIONS[d.act]();
  else if (d.head) { const id = +d.head; draft.heads = draft.heads.includes(id) ? draft.heads.filter(x => x !== id) : draft.heads.length < draft.k ? [...draft.heads, id] : (toast('ابتدا یکی از سرگروه‌ها را بردارید.'), draft.heads); render(); }
  else if (d.gm) editGroup(d.gm);
  else if (d.ko) editKo(d.ko);
  else if (d.bull) bullDialog(d.bull.split(',').map(Number));
});
document.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g != null) e.target.open ? openGroups.add(+g) : openGroups.delete(+g); }, true);
document.addEventListener('input', e => {
  if (e.target.id === 'players') { draft.text = e.target.value; draft.heads = null; }
  if (e.target.id === 'title') { S.title = e.target.value; $('#cup').textContent = S.title || 'جام دارت'; save(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'players') { S.players = names().slice(0, MAX_PLAYERS); save(); setTimeout(render, 150); } // تأخیر تا کلیک بعدی از دست نرود
  const k = e.target.dataset.set; if (!k) return;
  if (k === 'third') S.third = e.target.checked;
  else if (k === 'k') { draft.k = +e.target.value; draft.heads = null; }
  else S[k] = +e.target.value;
  save(); render();
});
render();
