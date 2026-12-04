'use strict';
App.routes.admin = () => App.admin ? adminView() : loginView();

function loginView() {
  $('#app').innerHTML = `<div class="login"><h1>🔐 เข้าสู่ระบบผู้ดูแล</h1>
    <p class="meta">สำหรับเจ้าหน้าที่ที่ได้รับสิทธิ์เท่านั้น เพื่ออัปเดตสถานะโครงการและอัปโหลดข้อมูลปีงบประมาณใหม่</p>
    ${App.demo ? `<div class="note">โหมดทดลอง: ยังไม่ได้เชื่อมต่อฐานข้อมูล จึงเข้าได้โดยไม่ต้องใช้รหัสผ่าน และข้อมูลที่บันทึกจะอยู่ในเครื่องนี้เท่านั้น</div><button class="btn" id="demoIn" style="width:100%">เข้าโหมดทดลอง</button>` : `
    <div class="f"><label class="lab" for="em">อีเมล</label><input class="inp" id="em" type="email" autocomplete="username"></div>
    <div class="f"><label class="lab" for="pw">รหัสผ่าน</label><input class="inp" id="pw" type="password" autocomplete="current-password"></div>
    <div class="err" id="err" role="alert"></div><button class="btn" id="login" style="width:100%">เข้าสู่ระบบ</button>`}</div>`;
  if (App.demo) { $('#demoIn').onclick = () => { sessionStorage.setItem('demo-admin', '1'); App.admin = true; App.route(); }; return; }
  const go = async () => {
    const b = $('#login'); b.disabled = true; $('#err').textContent = '';
    try { await App.signIn($('#em').value.trim(), $('#pw').value); App.route(); }
    catch (e) { $('#err').textContent = e.message; b.disabled = false; }
  };
  $('#login').onclick = go; $('#pw').onkeydown = e => { if (e.key === 'Enter') go(); };
}

function adminView() {
  const tab = App.adminTab || 'status';
  $('#app').innerHTML = `<div class="wrap">
    <div class="page-h"><div><h1>ผู้ดูแลระบบ</h1><p>${App.demo ? 'โหมดทดลอง (บันทึกในเครื่องนี้)' : esc(App.user ? App.user.email : '')}</p></div></div>
    <div class="tabs" role="tablist">${[['status', '✅ อัปเดตสถานะโครงการ'], ['upload', '📤 ปีงบประมาณ / อัปโหลดข้อมูลใหม่'], ['account', '👤 บัญชี']].map(([k, t]) => `<button role="tab" data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div id="tabBody"></div></div>`;
  $$('.tabs button').forEach(b => b.onclick = () => { App.adminTab = b.dataset.t; adminView(); });
  ({ status: statusTab, upload: uploadTab, account: accountTab })[tab]($('#tabBody'));
}

/* ---- อัปเดตสถานะ ---- */
function statusTab(box) {
  const F = App.adminF = App.adminF || { q: '', dp: '', ps: '', lim: 25 };
  const dps = [...new Set(App.items.map(o => o.dg))].sort((a, b) => a.localeCompare(b, 'th'));
  box.innerHTML = `<div class="filters">
    <div><label class="lab" for="aq">ค้นหาโครงการ</label><input class="inp" id="aq" type="search" value="${esc(F.q)}" placeholder="พิมพ์ชื่อโครงการ"></div>
    <div><label class="lab" for="ad">กอง / หน่วยงาน</label><select id="ad"><option value="">ทั้งหมด</option>${dps.map(d => `<option ${d === F.dp ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
    <div><label class="lab" for="ap">สถานะ</label><select id="ap"><option value="">ทั้งหมด</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === F.ps ? 'selected' : ''}>${v.t}</option>`).join('')}<option value="late" ${F.ps === 'late' ? 'selected' : ''}>เกินกำหนด</option></select></div></div>
    <div class="meta" id="acnt"></div><div id="alist"></div><button class="more" id="amore" hidden></button>`;
  const draw = () => {
    const nt = norm(F.q);
    const r = App.items.filter(o => (!nt || o.h.includes(nt) || o.hs.includes(strip(nt))) && (!F.dp || o.dg === F.dp) && (!F.ps || (F.ps === 'late' ? App.overdue(o) : App.status(o) === F.ps)));
    $('#acnt').textContent = `${r.length} รายการ`;
    $('#alist').innerHTML = r.slice(0, F.lim).map(o => {
      const p = App.prog[o.id] || {}, s = App.status(o);
      return `<div class="arow" data-id="${esc(o.id)}">
        <div class="t">${esc(o.n)}<small>${esc(o.dg)} · ${fmt(o.b)} บาท${o.st ? ' · กำหนด ' + esc(o.st) : ''}${App.overdue(o) ? ' · <b style="color:var(--bad)">เกินกำหนด</b>' : ''}</small></div>
        <select class="s" aria-label="สถานะ">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${v.t}</option>`).join('')}</select>
        <input class="d" type="date" value="${esc(p.done_date || '')}" aria-label="วันที่ดำเนินการแล้วเสร็จ" title="วันที่ดำเนินการแล้วเสร็จ">
        <input class="n" type="text" value="${esc(p.note || '')}" placeholder="หมายเหตุ" aria-label="หมายเหตุ">
        <button class="btn sm sv">บันทึก</button></div>`;
    }).join('') || '<div class="empty">ไม่พบรายการ</div>';
    $('#amore').hidden = r.length <= F.lim; $('#amore').textContent = `แสดงเพิ่มเติม (เหลืออีก ${r.length - F.lim} รายการ)`;
  };
  $('#aq').oninput = e => { F.q = e.target.value; F.lim = 25; draw(); };
  $('#ad').onchange = e => { F.dp = e.target.value; F.lim = 25; draw(); };
  $('#ap').onchange = e => { F.ps = e.target.value; F.lim = 25; draw(); };
  $('#amore').onclick = () => { F.lim += 25; draw(); };
  $('#alist').onclick = async e => {
    const b = e.target.closest('.sv'); if (!b) return;
    const row = b.closest('.arow'), id = row.dataset.id, status = $('.s', row).value;
    let date = $('.d', row).value;
    if (status === 'done' && !date) { const n = new Date(); date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; $('.d', row).value = date; }
    if (status !== 'done') date = '';
    b.disabled = true;
    try { await App.saveProg(id, { status, done_date: date, note: $('.n', row).value.trim() }); toast('บันทึกแล้ว'); }
    catch (err) { console.error(err); toast('บันทึกไม่สำเร็จ: ' + (err.message || 'ไม่มีสิทธิ์หรือเชื่อมต่อไม่ได้'), true); }
    b.disabled = false;
  };
  draw();
}

/* ---- อัปโหลดข้อมูลปีใหม่ ---- */
function validateItems(arr) {
  if (!Array.isArray(arr) || !arr.length) return { err: 'ไฟล์ต้องเป็นรายการ (JSON array) ที่มีข้อมูลอย่างน้อย 1 รายการ' };
  const need = ['n', 'b', 'dg', 'k', 'ty', 'm'], errs = [], ids = new Set();
  arr.forEach((o, i) => {
    need.forEach(k => { if (o[k] === undefined && errs.length < 5) errs.push(`รายการที่ ${i + 1} ขาดฟิลด์ "${k}"`); });
    if (o.id) { if (ids.has(o.id) && errs.length < 5) errs.push(`รหัสซ้ำ: ${o.id}`); ids.add(o.id); }
  });
  if (errs.length) return { err: errs.join(' · ') };
  return { ok: true };
}

function uploadTab(box) {
  const nextYear = (App.years[0] ? App.years[0].year : 2569) + 1;
  box.innerHTML = `
    <section class="sec"><h2>อัปโหลดข้อมูลปีงบประมาณใหม่</h2>
      <div class="note">ขั้นตอน: (1) แปลงไฟล์ PDF เป็น JSON ด้วย <code>tools/pdf_to_json.py</code> (ดู README) (2) เลือกไฟล์ JSON ด้านล่าง (3) ตรวจสรุปแล้วกดเผยแพร่ — ผู้ใช้ทั่วไปจะเห็นปีใหม่ในช่องเลือกปีงบประมาณทันที สถานะโครงการของแต่ละปีแยกกัน</div>
      <div class="filters">
        <div><label class="lab" for="uy">ปีงบประมาณ (พ.ศ.)</label><input class="inp" id="uy" type="number" value="${nextYear}"></div>
        <div><label class="lab" for="ul">ชื่อที่แสดง</label><input class="inp" id="ul" type="text" value="ปีงบประมาณ ${nextYear}"></div>
        <div><label class="lab" for="uf">ไฟล์ JSON</label><input class="inp" id="uf" type="file" accept=".json,application/json"></div></div>
      <label><input type="checkbox" id="uc" checked> ตั้งเป็นปีปัจจุบัน (หน้าแรกจะเปิดปีนี้ให้ผู้ใช้ทั่วไป)</label>
      <div class="err" id="uerr" role="alert"></div><div id="uprev" class="meta"></div>
      <button class="btn" id="upub" disabled style="margin-top:8px">เผยแพร่ข้อมูลปีนี้</button></section>
    <section class="sec"><h2>ปีงบประมาณในระบบ</h2><div id="ylist"></div></section>`;
  let parsed = null;
  $('#uy').oninput = () => { $('#ul').value = 'ปีงบประมาณ ' + $('#uy').value; };
  $('#uf').onchange = async e => {
    parsed = null; $('#upub').disabled = true; $('#uerr').textContent = ''; $('#uprev').textContent = '';
    const f = e.target.files[0]; if (!f) return;
    try {
      const arr = JSON.parse(await f.text()), v = validateItems(arr);
      if (v.err) { $('#uerr').textContent = v.err; return; }
      const y = +$('#uy').value;
      arr.forEach((o, i) => { if (!o.id) o.id = y + '-' + i; ['d', 'pl', 'st', 'sn', 't', 'pn', 'et', 'sl', 'dp'].forEach(k => o[k] = o[k] || ''); o.s = o.s || 0; o.p = o.p || 0; o.no = o.no || ''; });
      parsed = arr;
      const c = {}; arr.forEach(o => c[o.ty] = (c[o.ty] || 0) + 1);
      $('#uprev').innerHTML = `พบ <b>${arr.length}</b> รายการ (${Object.entries(c).map(([k, n]) => `${TYPES[k] || k} ${n}`).join(', ')}) · งบรวม <b>${fmt(arr.reduce((a, o) => a + o.b, 0))}</b> บาท — กรุณาเทียบกับ “บัญชีสรุป” ในเอกสารก่อนเผยแพร่`;
      $('#upub').disabled = false;
    } catch (err) { $('#uerr').textContent = 'อ่านไฟล์ไม่ได้: ไม่ใช่ไฟล์ JSON ที่ถูกต้อง'; }
  };
  $('#upub').onclick = async () => {
    const y = +$('#uy').value; if (!parsed || !y) return;
    if (App.years.some(v => v.year === y && v.src !== 'file') && !confirm(`ปี ${y} มีข้อมูลอยู่แล้ว ต้องการแทนที่ด้วยไฟล์นี้หรือไม่ (สถานะที่บันทึกไว้จะยังอยู่)`)) return;
    $('#upub').disabled = true;
    try {
      const label = $('#ul').value.trim() || 'ปีงบประมาณ ' + y, cur = $('#uc').checked;
      if (App.sb) {
        if (cur) await App.sb.from('fiscal_years').update({ is_current: false }).eq('is_current', true);
        const { error } = await App.sb.from('fiscal_years').upsert({ year: y, label, data: parsed, is_current: cur, uploaded_at: new Date().toISOString() });
        if (error) throw error;
      } else {
        const d = lsGet('demo-years', {}); if (cur) Object.values(d).forEach(v => v.is_current = false);
        d[y] = { label, items: parsed, is_current: cur }; lsSet('demo-years', d);
      }
      await reloadYears(y); toast('เผยแพร่ข้อมูลแล้ว');
    } catch (err) { console.error(err); toast('เผยแพร่ไม่สำเร็จ: ' + (err.message || err), true); $('#upub').disabled = false; }
  };
  const ylist = () => {
    $('#ylist').innerHTML = App.years.map(y => `<div class="arow" style="grid-template-columns:1fr auto auto" data-y="${y.year}">
      <div class="t">${esc(y.label)}<small>${y.src === 'file' ? 'มาจากไฟล์ในเว็บ (แก้ไขผ่าน GitHub)' : 'อัปโหลดผ่านหน้านี้'}${y.year === App.year ? ' · กำลังเปิดอยู่' : ''}</small></div>
      <button class="btn alt sm cur" ${y.src === 'file' ? 'disabled' : ''}>ตั้งเป็นปีปัจจุบัน</button>
      <button class="btn alt sm del" ${y.src === 'file' ? 'disabled' : ''}>ลบ</button></div>`).join('');
  };
  $('#ylist').onclick = async e => {
    const row = e.target.closest('[data-y]'); if (!row) return; const y = +row.dataset.y;
    try {
      if (e.target.closest('.cur')) {
        if (App.sb) { await App.sb.from('fiscal_years').update({ is_current: false }).eq('is_current', true); const { error } = await App.sb.from('fiscal_years').update({ is_current: true }).eq('year', y); if (error) throw error; }
        else { const d = lsGet('demo-years', {}); Object.values(d).forEach(v => v.is_current = false); if (d[y]) d[y].is_current = true; lsSet('demo-years', d); }
        toast('ตั้งเป็นปีปัจจุบันแล้ว');
      } else if (e.target.closest('.del')) {
        if (!confirm(`ลบข้อมูลปี ${y} และสถานะโครงการที่บันทึกไว้ทั้งหมด? การลบกู้คืนไม่ได้`)) return;
        if (App.sb) { await App.sb.from('progress').delete().eq('year', y); const { error } = await App.sb.from('fiscal_years').delete().eq('year', y); if (error) throw error; }
        else { const d = lsGet('demo-years', {}); delete d[y]; lsSet('demo-years', d); localStorage.removeItem('demo-prog-' + y); }
        toast('ลบข้อมูลแล้ว');
        if (y === App.year) { await reloadYears(null); return; }
      }
      await reloadYears(App.year);
    } catch (err) { console.error(err); toast('ทำรายการไม่สำเร็จ: ' + (err.message || err), true); }
  };
  ylist();
}

async function reloadYears(target) {
  const cur = await App.loadYears();
  await App.loadYear(App.years.some(v => v.year === target) ? target : cur);
  App.S = { on: false, q: '', st: 0, ty: '', dp: '', mo: '', ps: '', so: 'no', lim: 20 }; App.adminF = null;
  App.renderYears(); App.route();
}

function accountTab(box) {
  box.innerHTML = `<section class="sec"><h2>บัญชีผู้ดูแล</h2>
    <p>${App.demo ? 'โหมดทดลอง — ยังไม่ได้เชื่อมต่อฐานข้อมูล' : 'เข้าสู่ระบบในชื่อ <b>' + esc(App.user ? App.user.email : '') + '</b>'}</p>
    <p class="meta">การเพิ่มหรือลบผู้ดูแลทำที่หน้า Supabase (ดู README ข้อ 3) เพื่อความปลอดภัย ไม่สามารถทำผ่านหน้าเว็บนี้ได้</p>
    <button class="btn" id="lo">ออกจากระบบ</button></section>`;
  $('#lo').onclick = () => App.signOut();
}
