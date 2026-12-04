'use strict';
App.routes.search = () => {
  const S = App.S, items = App.items;
  const yl = (App.years.find(y => y.year === App.year) || {}).label || 'ปีงบประมาณ ' + App.year;
  $('#app').innerHTML = `
  <section id="hero" class="hero home">
    <div class="org">${esc(App.cfg.ORG_NAME || '')}</div>
    <h1>ค้นหาแผนดำเนินงาน ${esc(yl)}</h1>
    <div class="sbar"><input id="q" type="search" placeholder="พิมพ์คำค้นหา เช่น ถนน ผู้สูงอายุ วันเด็ก" autocomplete="off" aria-label="ช่องค้นหา"><button class="go" id="go">ค้นหา</button></div>
    <div class="optt">ตัวเลือกการค้นหา · เลือกอย่างเดียวหรือใช้ร่วมกับคำค้นก็ได้</div>
    <div class="opts">
      <div><label for="mo">📅 เดือน</label><select id="mo"></select></div>
      <div><label for="dp">🏢 กอง / หน่วยงาน</label><select id="dp"></select></div>
      <div><label for="sg">🎯 ยุทธศาสตร์</label><select id="sg"></select></div>
      <div><label for="tp">📂 ประเภท</label><select id="tp"></select></div>
      <div><label for="ps">📌 สถานะการดำเนินงาน</label><select id="ps"></select></div>
    </div>
  </section>
  <div class="wrap" id="out" hidden>
    <div class="sum"><div id="cnt"></div>
      <div class="sr"><select id="so" aria-label="เรียงลำดับ"><option value="no">เรียงตามเอกสาร</option><option value="bd">งบประมาณ มาก → น้อย</option><option value="ba">งบประมาณ น้อย → มาก</option><option value="due">ใกล้ถึงกำหนดก่อน</option></select>
      <button class="chip" id="rs">เริ่มค้นหาใหม่</button></div></div>
    <div id="res"></div><button class="more" id="more" hidden></button>
  </div>`;

  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const dps = [...new Set(items.map(o => o.dg))].sort((a, b) => a.localeCompare(b, 'th'));
  const sgs = [...new Set(items.map(o => o.s).filter(Boolean))].sort();
  $('#mo').innerHTML = opt('', 'ทุกเดือน') + MF.map((m, i) => opt(i, `${m} ${i < 3 ? App.year - 1 : App.year}`)).join('');
  $('#dp').innerHTML = opt('', 'ทุกกอง/หน่วยงาน') + dps.map(d => opt(d, d)).join('');
  $('#sg').innerHTML = opt(0, 'ทุกยุทธศาสตร์') + sgs.map(s => opt(s, `${(SN[s] || ['', ''])[0]} ${(SN[s] || ['', ''])[1]}`)).join('');
  $('#tp').innerHTML = opt('', 'ทุกประเภท') + Object.entries(TYPES).map(([k, v]) => opt(k, v)).join('');
  $('#ps').innerHTML = opt('', 'ทุกสถานะ') + Object.entries(STATUS).map(([k, v]) => opt(k, v.t)).join('') + opt('late', '⚠️ เกินกำหนด');
  $('#q').value = S.q; $('#mo').value = S.mo; $('#dp').value = S.dp; $('#sg').value = S.st; $('#tp').value = S.ty; $('#ps').value = S.ps; $('#so').value = S.so;

  const act = () => !!(S.q.trim() || S.st || S.ty || S.dp || S.mo !== '' || S.ps);
  const hl = (t, toks) => {
    let s = esc(t);
    toks.forEach(k => { if (!k) return; const r = new RegExp('(' + esc(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); s = s.replace(r, '<mark>$1</mark>'); });
    return s;
  };
  const pick = (key, conv) => e => { S[key] = conv ? conv(e.target.value) : e.target.value; S.q = $('#q').value; S.lim = 20; S.on = act(); draw(); };
  $('#mo').onchange = pick('mo'); $('#dp').onchange = pick('dp'); $('#sg').onchange = pick('st', Number); $('#tp').onchange = pick('ty'); $('#ps').onchange = pick('ps');
  $('#so').onchange = e => { S.so = e.target.value; S.lim = 20; draw(); };
  $('#go').onclick = () => { S.q = $('#q').value; S.on = act(); S.lim = 20; draw(); };
  $('#q').oninput = e => { S.q = e.target.value; if (S.on) { S.on = act(); S.lim = 20; draw(); } };
  $('#q').onkeydown = e => { if (e.key === 'Enter') $('#go').click(); };
  $('#more').onclick = () => { S.lim += 20; draw(); };
  $('#rs').onclick = () => { Object.assign(S, { on: false, q: '', st: 0, ty: '', dp: '', mo: '', ps: '', so: 'no', lim: 20 }); App.routes.search(); $('#q').focus(); };

  function badge(o) {
    const p = App.prog[o.id] || {}, s = App.status(o); let h = '';
    if (s === 'done') h += `<span class="badge done">✅ ดำเนินการแล้ว${p.done_date ? ' · ' + App.dateTh(new Date(p.done_date)) : ''}</span>`;
    else if (s === 'doing') h += '<span class="badge doing">🟡 กำลังดำเนินการ</span>';
    else if (s === 'hold') h += '<span class="badge">⏸️ เลื่อน / ยกเลิก</span>';
    else h += '<span class="badge">⚪ ยังไม่ดำเนินการ</span>';
    if (App.overdue(o)) h += '<span class="badge late">⚠️ เกินกำหนด</span>';
    return h;
  }

  function draw() {
    const hero = $('#hero'), out = $('#out');
    if (!S.on) { hero.className = 'hero home'; out.hidden = true; return; }
    hero.className = 'hero'; out.hidden = false;
    const nt = S.q.trim().split(/\s+/).filter(Boolean).map(norm);
    let r = items.filter(o => (!S.st || o.s === S.st) && (!S.ty || o.ty === S.ty) && (!S.dp || o.dg === S.dp) &&
      (S.mo === '' || o.m.includes(+S.mo)) &&
      (!S.ps || (S.ps === 'late' ? App.overdue(o) : App.status(o) === S.ps)) &&
      nt.every(t => o.h.includes(t) || o.hs.includes(strip(t))));
    if (S.so === 'bd') r.sort((a, b) => b.b - a.b); else if (S.so === 'ba') r.sort((a, b) => a.b - b.b);
    else if (S.so === 'due') r.sort((a, b) => (a._due || 9e15) - (b._due || 9e15));
    const tot = r.reduce((a, o) => a + o.b, 0);
    $('#cnt').innerHTML = r.length ? `พบ <b>${r.length}</b> รายการ · งบรวม <b>${fmt(tot)}</b> บาท` : '';
    if (!r.length) { $('#res').innerHTML = '<div class="empty"><div style="font-size:2.4em">🤔</div><p>ไม่พบรายการที่ตรงกับคำค้น<br>ลองใช้คำที่สั้นลง หรือกด “เริ่มค้นหาใหม่”</p></div>'; $('#more').hidden = true; return; }
    $('#res').innerHTML = r.slice(0, S.lim).map(o => {
      const c = 'var(--c' + (o.k === 'e' ? 'e' : o.s) + ')';
      const sn = o.k === 'e' ? '🖥️ ครุภัณฑ์' : (SN[o.s] ? SN[o.s][0] + ' ' + SN[o.s][1] : '');
      const p = App.prog[o.id] || {};
      return `<article class="card" style="--cc:${c}">
        <div class="top"><div><span class="tag">${sn}</span>${o.sl ? `<span class="tag" style="--cc:var(--gold)">🔖 ${esc(o.sl)}</span>` : ''}<h3>${hl(o.n, nt)}</h3></div>
        <div class="money">${fmt(o.b)}<small>บาท</small></div></div>
        <div class="meta"><span>🏢 ${hl(o.dg, nt)}</span><span>📍 ${hl(o.pl || '-', nt)}</span></div>
        ${o.m.length ? `<div class="mon" title="เดือนที่ดำเนินการ">${MN.map((m, i) => `<i class="${o.m.includes(i) ? 'on' : ''}">${m}</i>`).join('')}</div>` : ''}
        <div>${badge(o)}${o.st ? `<span class="badge doing">🗓️ กำหนดแล้วเสร็จ: ${esc(o.st)}</span>` : ''}</div>
        <details><summary>ดูรายละเอียด</summary><p>${hl(o.d, nt)}</p>
        ${p.note ? `<p><b>หมายเหตุจากผู้ดูแล:</b> ${esc(p.note)}</p>` : ''}
        <p class="meta">แผนงาน: ${esc(o.pn)}<br>กลยุทธ์: ${esc(o.t || o.et)}<br>หน่วยงานตามเอกสาร: ${esc(o.dp)}<br>อยู่ในไฟล์ PDF หน้า ${o.p}</p></details></article>`;
    }).join('');
    $('#more').hidden = r.length <= S.lim; $('#more').textContent = `แสดงเพิ่มเติม (เหลืออีก ${r.length - S.lim} รายการ)`;
  }
  draw();
  if (!S.on) $('#q').focus();
};
