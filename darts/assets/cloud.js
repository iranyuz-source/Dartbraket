'use strict';
/* ===== اتصال به سرور: ورود، لیگ‌ها، ذخیرهٔ خودکار مراحل ===== */
const LINK_KEY = 'irandart-link-v1';
const srv = { status: null, leagues: [], ranking: null, error: '' };
let link = null, timer = null, pushing = null, changes = 0;
try { link = JSON.parse(localStorage.getItem(LINK_KEY)); } catch { link = null; }
const saveLink = () => { try { localStorage.setItem(LINK_KEY, JSON.stringify(link)); } catch { /* بدون حافظه */ } };

async function api(action, body, query = '') {
  let res, data;
  try {
    res = await fetch('api.php?a=' + action + query, body === undefined ? { credentials: 'same-origin' } :
      { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': srv.status?.csrf || '' }, body: JSON.stringify(body) });
    data = await res.json();
  } catch { throw Object.assign(new Error('ارتباط با سرور برقرار نشد.'), { status: 0 }); }
  if (!data.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}
function indicator(text) {
  const el = $('#sync');
  el.textContent = link ? `${link.label}: ${text || (link.dirty ? 'ذخیره نشده' : 'ذخیره شد')}` : 'فقط روی این دستگاه';
}
const resultsPayload = () => finalRanking(S)?.map(x => ({ name: S.players[x.id - 1], rank: x.rank, seed: x.id, played: x.p, won: x.w, lost: x.l, lf: x.lf, la: x.la, h180: x.h, best_co: x.c })) ?? null;

/* فقط یک ذخیره در هر لحظه؛ تغییرات حین ارسال دوباره فرستاده می‌شوند */
function push() {
  if (pushing) return pushing;
  if (!link?.dirty) return Promise.resolve(true);
  const target = link, sent = changes;
  indicator('در حال ذخیره…');
  pushing = (async () => {
    try {
      const r = await api('stage_save', { league: target.league, no: target.no, version: target.version, state: S, results: resultsPayload() });
      target.version = r.version; target.dirty = changes !== sent; saveLink(); indicator();
      return true;
    } catch (e) {
      indicator('ذخیره نشده');
      if (e.status === 409) conflict(); else toast(e.message);
      return false;
    }
  })().then(ok => { pushing = null; if (ok && link?.dirty) return push(); return ok; });
  return pushing;
}
const localSave = save;
save = function () {
  localSave();
  if (!link) return;
  changes++; link.dirty = true; saveLink(); indicator();
  clearTimeout(timer); timer = setTimeout(push, 800);
};
function conflict() {
  const d = modal(`<h3>تداخل نسخه‌ها</h3><p>این مرحله از دستگاه یا پنجرهٔ دیگری تغییر کرده است. کدام نسخه بماند؟</p><div class="row"><button class="primary" id="theirs">نسخهٔ سرور</button><button class="danger" id="mine">نسخهٔ این دستگاه</button><button data-close>بعداً</button></div>`);
  d.querySelector('#theirs').onclick = () => { d.close(); run(() => load(link.league, link.no, link.label)); };
  d.querySelector('#mine').onclick = () => { d.close(); run(async () => { const r = await api('stage', undefined, `&league=${link.league}&no=${link.no}`); link.version = r.version; link.dirty = true; await push(); }); };
}
function adopt(state, next) {
  clearTimeout(timer);
  S = state; link = next; draft = { text: S.players.join('\n'), k: null, heads: null };
  localSave(); saveLink(); indicator();
  tab = S.ko ? 'ko' : S.groups.length ? 'groups' : 'setup'; render();
}
async function load(league, no, label) {
  const r = await api('stage', undefined, `&league=${league}&no=${no}`);
  const next = { league, no, label, version: r.version, dirty: false };
  if (r.state) return adopt(sanitize(r.state), next);
  // مرحلهٔ خالی: بازیکنان از رده‌بندی مجموع مراحل قبل، به ترتیب سید
  const rank = (await api('ranking', undefined, '&league=' + league)).ranking;
  const blank = () => { adopt({ ...fresh(), title: label, players: rank.slice(0, MAX_PLAYERS).map(p => p.name) }, next); save(); if (rank.length) toast('بازیکنان بر اساس رده‌بندی مجموع سیدبندی شدند؛ لیست را بررسی کنید.'); };
  if (link || !S.players.length) return blank();
  const d = modal(`<h3>مرحله خالی است</h3><p>مسابقه‌ای که الان روی این دستگاه است در این مرحله ذخیره شود، یا مرحله از نو شروع شود؟ (شروع از نو مسابقهٔ فعلی دستگاه را پاک می‌کند.)</p><div class="row"><button class="primary" id="up">ذخیرهٔ مسابقهٔ فعلی</button><button class="danger" id="new">شروع از نو</button><button data-close>انصراف</button></div>`);
  d.querySelector('#up').onclick = () => { d.close(); adopt(S, next); save(); };
  d.querySelector('#new').onclick = () => { d.close(); blank(); };
}
async function openStage(league, no) {
  if (link?.dirty && !(await push())) return; // تغییرات ذخیره‌نشده از بین نرود
  const l = srv.leagues.find(x => +x.id === league), label = `${l.name} - مرحله ${fa(no)}`.slice(0, 80);
  const go = () => run(() => load(league, no, label));
  if (!link && S.groups.length) {
    const s = await api('stage', undefined, `&league=${league}&no=${no}`);
    if (s.state) return ask('مسابقهٔ ذخیره‌نشدهٔ این دستگاه جایگزین می‌شود. اگر لازم است اول پشتیبان بگیرید. ادامه؟', go);
  }
  await go();
}
async function refresh() {
  const before = VIEWS.server();
  try {
    srv.error = ''; srv.status = await api('status');
    srv.leagues = srv.status.auth ? (await api('leagues')).leagues : [];
  } catch (e) { srv.error = e.message; }
  // اگر چیزی عوض نشده، دوباره رندر نمی‌کنیم تا متن تایپ‌شده در فرم پاک نشود
  if (tab === 'server' && VIEWS.server() !== before) render();
}
async function run(fn) { try { await fn(); } catch (e) { toast(e.message); } }

const field = (n, label, value = '', type = 'text', extra = '') => `<label>${label}<input name="${n}" type="${type}" value="${esc(value)}" required ${extra}></label>`;
function leagueForm(l) {
  return `<form data-form="${l ? 'league_update' : 'league_create'}" ${l ? `data-id="${+l.id}"` : ''}><div class="grid2">
  ${field('name', 'نام لیگ', l?.name ?? '', 'text', 'maxlength="100"')}
  ${field('stage_count', 'تعداد مراحل', l?.stage_count ?? 3, 'number', 'min="1" max="12"')}
  ${field('best_of', 'بهترین چند مرحله؟ (۰ = همه)', l?.best_of ?? 0, 'number', 'min="0" max="12"')}
  ${field('points', 'امتیاز هر رتبه', l?.points ?? srv.status.defaultPoints, 'text', 'dir="ltr" maxlength="500"')}
  <label class="check"><input type="checkbox" name="is_public" ${!l || +l.is_public ? 'checked' : ''}> نمایش عمومی</label></div>
  <button class="primary">${l ? 'ذخیرهٔ تنظیمات' : 'ساخت لیگ'}</button></form>`;
}
VIEWS.server = () => {
  const st = srv.status;
  if (srv.error) return `<section><p class="warn">${esc(srv.error)}</p><button data-sv="retry">تلاش دوباره</button></section>`;
  if (!st) return '<section><p>در حال اتصال…</p></section>';
  if (!st.auth) return `<section><h2>${st.needsSetup ? 'ساخت مدیر' : 'ورود مدیر'}</h2><form data-form="${st.needsSetup ? 'setup' : 'login'}">
    ${st.needsSetup ? field('setup_key', 'کلید راه‌اندازی (از config.php)', '', 'password') : ''}${field('username', 'نام کاربری', '', 'text', 'autocomplete="username"')}${field('password', st.needsSetup ? 'رمز (حداقل ۱۰ کاراکتر)' : 'رمز', '', 'password', st.needsSetup ? 'minlength="10" autocomplete="new-password"' : 'autocomplete="current-password"')}
    <button class="primary">${st.needsSetup ? 'ساخت مدیر' : 'ورود'}</button></form><p><a href="standings.php">رده‌بندی عمومی</a></p></section>`;
  return `<section><div class="row between"><h2>لیگ‌ها و مراحل</h2><button data-sv="logout">خروج</button></div>
    ${link ? `<p class="note">مرحلهٔ باز: ${esc(link.label)} <button data-sv="sync">ذخیره الان</button> <button data-sv="unlink">بستن مرحله</button></p>` : ''}
    ${srv.leagues.map(l => `<article class="card"><h3>${esc(l.name)}</h3><div class="row">
      ${[...Array(+l.stage_count)].map((_, i) => { const s = l.stages.find(x => +x.stage_no === i + 1); const on = link && link.league === +l.id && link.no === i + 1; return `<button class="${on ? 'primary' : ''}" data-sv="open" data-l="${+l.id}" data-n="${i + 1}">مرحله ${fa(i + 1)} <small>${s ? (+s.finalized ? 'پایان‌یافته' : 'در جریان') : 'خالی'}</small></button>`; }).join('')}</div>
      <div class="row"><button data-sv="ranking" data-l="${+l.id}">رده‌بندی مجموع</button>${+l.is_public ? `<a href="standings.php?league=${+l.id}" target="_blank" rel="noopener">صفحهٔ عمومی</a>` : ''}</div>
      <details><summary>تنظیمات</summary>${leagueForm(l)}<button class="danger" data-sv="delete" data-l="${+l.id}">حذف لیگ</button></details></article>`).join('')}
    <h3>لیگ جدید</h3>${leagueForm()}</section>`;
};
function showRanking(list) {
  modal(`<h3>رده‌بندی مجموع</h3><div class="scroll"><table><thead><tr><th>رتبه</th><th class="nm">بازیکن</th><th>امتیاز</th><th>برد</th><th>تفاضل</th><th>لگ برده</th></tr></thead><tbody>${list.map(p => `<tr><td>${fa(p.rank)}</td><td class="nm">${esc(p.name)}</td><td><b>${fa(p.points)}</b></td><td>${fa(p.won)}</td><td><bdi>${signed(p.diff)}</bdi></td><td>${fa(p.lf)}</td></tr>`).join('')}</tbody></table></div>${list.length ? '' : '<p>هنوز مرحله‌ای تمام نشده است.</p>'}<div class="row"><button data-close>بستن</button></div>`);
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-tab="server"]')) return refresh();
  const b = e.target.closest('[data-sv]'); if (!b) return;
  const { sv, l, n } = b.dataset;
  if (sv === 'retry') refresh();
  else if (sv === 'open') run(() => openStage(+l, +n));
  else if (sv === 'sync') run(push);
  else if (sv === 'unlink') run(async () => { if (await push()) { link = null; saveLink(); indicator(); render(); } });
  else if (sv === 'ranking') run(async () => showRanking((await api('ranking', undefined, '&league=' + +l)).ranking));
  else if (sv === 'logout') run(async () => { if (link?.dirty && !(await push())) return; await api('logout', {}); await refresh(); });
  else if (sv === 'delete') ask('لیگ و همهٔ مراحل و نتایجش برای همیشه حذف شود؟', () => run(async () => { await api('league_delete', { id: +l }); if (link?.league === +l) { link = null; saveLink(); indicator(); } await refresh(); }));
});
document.addEventListener('submit', e => {
  const f = e.target, kind = f.dataset.form; if (!kind) return;
  e.preventDefault();
  const body = Object.fromEntries(new FormData(f));
  if (kind.startsWith('league')) {
    for (const k of ['stage_count', 'best_of']) body[k] = Number(body[k]);
    body.is_public = f.is_public.checked;
    if (f.dataset.id) body.id = Number(f.dataset.id);
  }
  run(async () => { await api(kind, body); await refresh(); if (kind === 'login') { toast('وارد شدید'); push(); } });
});
/* «مسابقهٔ جدید» نباید مرحلهٔ ذخیره‌شده روی سرور را پاک کند */
const localReset = ACTIONS.reset;
ACTIONS.reset = () => {
  if (!link) return localReset();
  ask('این مرحله از دستگاه جدا می‌شود (نسخهٔ سرور می‌ماند) و مسابقهٔ جدید شروع می‌شود. ادامه؟', () => run(async () => { if (!(await push())) return; adopt({ ...fresh(), players: S.players }, null); }));
};
window.addEventListener('beforeunload', e => { if (link?.dirty) e.preventDefault(); });
indicator();
run(async () => {
  await refresh();
  if (!link || !srv.status?.auth) return;
  if (link.dirty) await push(); else await load(link.league, link.no, link.label); // آخرین نسخهٔ سرور
});
