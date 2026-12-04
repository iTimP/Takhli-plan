'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('th-TH');
const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');
const strip = s => s.replace(/[\u0e48-\u0e4b]/g, '');
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

const MF = ['ตุลาคม', 'พฤศจิกายน', 'ธันวาคม', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน'];
const MN = ['ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.'];
const JSMONTH = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8];
const SN = { 1: ['🏗️', 'โครงสร้างพื้นฐาน'], 2: ['🌄', 'การท่องเที่ยว'], 3: ['👪', 'คุณภาพชีวิตและสังคม'], 4: ['📚', 'การศึกษา ศาสนา วัฒนธรรม'], 5: ['🌳', 'ทรัพยากรธรรมชาติ'], 6: ['🏛️', 'การบริหารจัดการที่ดี'] };
const STATUS = {
  todo: { t: 'ยังไม่ดำเนินการ', c: 'var(--s-todo)' },
  doing: { t: 'กำลังดำเนินการ', c: 'var(--s-doing)' },
  done: { t: 'ดำเนินการแล้ว', c: 'var(--s-done)' },
  hold: { t: 'เลื่อน / ยกเลิก', c: 'var(--s-hold)' }
};
const TYPES = { p: 'โครงการ', e: 'ครุภัณฑ์', c: 'กันเงินไว้แล้ว (งบปีก่อน)', x: 'เกินศักยภาพ / เงินอุดหนุนเฉพาะกิจ' };

const App = {
  cfg: window.APP_CONFIG || {}, sb: null, demo: true,
  years: [], year: null, items: [], prog: {}, user: null, admin: false, routes: {},
  S: { on: false, q: '', st: 0, ty: '', dp: '', mo: '', ps: '', so: 'no', lim: 20 }
};

/* ---------- ผลลัพธ์ที่ใช้ร่วมกัน ---------- */
App.status = it => (App.prog[it.id] && App.prog[it.id].status) || 'todo';
App.overdue = it => !!(it._due && it._due < new Date() && !['done', 'hold'].includes(App.status(it)));
App.today = () => new Date();
App.dueOf = it => {
  const s = it.st || ''; let idx = -1;
  MF.forEach((m, i) => { if (s.includes(m)) idx = Math.max(idx, i); });
  if (idx < 0 && s.includes('ตลอด')) idx = 11;
  if (idx < 0) return null;
  const ym = s.match(/(25\d\d)/);
  const be = ym ? +ym[1] : (idx < 3 ? App.year - 1 : App.year);
  return new Date(be - 543, JSMONTH[idx] + 1, 0, 23, 59, 59); // วันสุดท้ายของเดือนที่กำหนด
};
App.dateTh = d => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });

let toastT;
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 2600);
}

/* ---------- ข้อมูล ---------- */
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }

App.loadYears = async () => {
  let list = [], cur = null;
  try { const j = await getJSON('data/years.json'); list = j.years.map(y => ({ ...y, src: 'file' })); cur = j.current; } catch (e) { console.warn(e); }
  const merge = (y, label, src, isCur) => {
    const o = { year: +y, label, src }, i = list.findIndex(x => x.year === +y);
    if (i < 0) list.push(o); else list[i] = { ...list[i], ...o };
    if (isCur) cur = +y;
  };
  if (App.sb) {
    try { const { data } = await App.sb.from('fiscal_years').select('year,label,is_current'); (data || []).forEach(y => merge(y.year, y.label, 'db', y.is_current)); } catch (e) { console.warn(e); }
  } else {
    Object.entries(lsGet('demo-years', {})).forEach(([y, v]) => merge(y, v.label, 'local', v.is_current));
  }
  list.sort((a, b) => b.year - a.year); App.years = list;
  return cur || (list[0] && list[0].year);
};

App.loadYear = async y => {
  const meta = App.years.find(v => v.year === y) || {}; let items = null;
  if (meta.src === 'db' && App.sb) {
    const { data, error } = await App.sb.from('fiscal_years').select('data').eq('year', y).maybeSingle();
    if (!error && data) items = data.data;
  } else if (meta.src === 'local') items = (lsGet('demo-years', {})[y] || {}).items;
  if (!items) items = await getJSON(meta.file || `data/${y}.json`);
  App.year = y; App.items = items;
  items.forEach((o, i) => {
    if (!o.id) o.id = y + '-' + i;
    o.h = norm([o.n, o.d, o.pl, o.dp, o.dg, o.pn, o.t, o.sn, o.et, o.st, o.sl, o.b, fmt(o.b)].join(' ')); o.hs = strip(o.h);
    o._due = App.dueOf(o);
  });
  await App.loadProg(); lsSet('year', y);
};

App.loadProg = async () => {
  App.prog = {};
  if (App.sb) {
    try {
      const { data } = await App.sb.from('progress').select('item_id,status,done_date,note,updated_at').eq('year', App.year).limit(5000);
      (data || []).forEach(r => App.prog[r.item_id] = r);
    } catch (e) { console.warn(e); }
  } else App.prog = lsGet('demo-prog-' + App.year, {});
};

App.saveProg = async (id, v) => {
  const row = { year: App.year, item_id: id, status: v.status, done_date: v.done_date || null, note: v.note || null, updated_at: new Date().toISOString() };
  if (App.sb) {
    const { error } = await App.sb.from('progress').upsert(row, { onConflict: 'year,item_id' });
    if (error) throw error;
  } else { const p = lsGet('demo-prog-' + App.year, {}); p[id] = row; lsSet('demo-prog-' + App.year, p); }
  App.prog[id] = row;
};

/* ---------- ผู้ดูแลระบบ ---------- */
App.setUser = async u => {
  App.user = u; App.admin = false;
  if (u) { const { data } = await App.sb.from('admins').select('user_id').eq('user_id', u.id).maybeSingle(); App.admin = !!data; }
};
App.initAuth = async () => {
  if (!App.sb) { App.admin = sessionStorage.getItem('demo-admin') === '1'; return; }
  const { data } = await App.sb.auth.getSession(); await App.setUser(data.session ? data.session.user : null);
  App.sb.auth.onAuthStateChange((ev, s) => setTimeout(async () => { await App.setUser(s ? s.user : null); if (location.hash === '#/admin') App.route(); }, 0));
};
App.signIn = async (email, pw) => {
  const { error } = await App.sb.auth.signInWithPassword({ email, password: pw });
  if (error) throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  const { data } = await App.sb.auth.getUser(); await App.setUser(data.user);
  if (!App.admin) { await App.sb.auth.signOut(); throw new Error('บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ'); }
};
App.signOut = async () => {
  if (App.sb) await App.sb.auth.signOut(); else sessionStorage.removeItem('demo-admin');
  App.admin = false; App.user = null; App.route();
};

/* ---------- เริ่มระบบ / เส้นทาง ---------- */
App.route = () => {
  const r = (location.hash.replace(/^#\/?/, '') || 'search').split('?')[0];
  const name = App.routes[r] ? r : 'search';
  $$('.links a').forEach(a => a.classList.toggle('on', a.dataset.r === name));
  $('#app').innerHTML = ''; window.scrollTo(0, 0);
  App.routes[name]();
};

App.start = async () => {
  const c = App.cfg;
  if (c.SUPABASE_URL && c.SUPABASE_ANON_KEY && window.supabase) {
    App.sb = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY); App.demo = false;
  }
  $('#demoBar').hidden = !App.demo;
  $('#foot').textContent = (c.ORG_NAME || '') + ' · ข้อมูลจากเอกสารแผนการดำเนินงานประจำปี ใช้เพื่อการค้นหาและติดตามเบื้องต้น โปรดตรวจสอบกับเอกสารฉบับทางการ';
  // ขนาดตัวอักษร / ธีม
  let fs = lsGet('fs', 18);
  const setFs = d => { fs = Math.min(26, Math.max(15, fs + d)); document.documentElement.style.setProperty('--fs', fs + 'px'); lsSet('fs', fs); };
  setFs(0); $('#fp').onclick = () => setFs(2); $('#fm').onclick = () => setFs(-2);
  $('#th').onclick = () => {
    const d = document.documentElement, dark = d.dataset.theme ? d.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    d.dataset.theme = dark ? 'light' : 'dark';
  };
  try {
    await App.initAuth();
    const cur = await App.loadYears();
    const saved = lsGet('year', null);
    await App.loadYear(App.years.some(y => y.year === saved) ? saved : cur);
  } catch (e) {
    console.error(e); $('#app').innerHTML = '<div class="wrap empty">โหลดข้อมูลไม่สำเร็จ<br>กรุณาเปิดผ่าน GitHub Pages หรือเซิร์ฟเวอร์ (ไม่ใช่การเปิดไฟล์ตรงๆ) แล้วลองใหม่</div>'; return;
  }
  App.renderYears();
  window.addEventListener('hashchange', App.route); App.route();
};

App.renderYears = () => {
  const s = $('#yearSel');
  s.innerHTML = App.years.map(y => `<option value="${y.year}" ${y.year === App.year ? 'selected' : ''}>${esc(y.label || 'ปีงบประมาณ ' + y.year)}</option>`).join('');
  s.onchange = async () => { await App.loadYear(+s.value); App.S = { on: false, q: '', st: 0, ty: '', dp: '', mo: '', ps: '', so: 'no', lim: 20 }; App.route(); };
};
