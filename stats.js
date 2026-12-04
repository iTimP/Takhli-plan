'use strict';
App.routes.stats = () => {
  const root = $('#app');
  const pct = (a, b) => b ? Math.round(a * 1000 / b) / 10 : 0;
  const yl = (App.years.find(y => y.year === App.year) || {}).label || 'ปีงบประมาณ ' + App.year;

  const tally = list => {
    const c = { n: list.length, b: 0, todo: 0, doing: 0, done: 0, hold: 0, late: 0, bs: { todo: 0, doing: 0, done: 0, hold: 0 } };
    list.forEach(o => { const s = App.status(o); c[s]++; c.b += o.b; c.bs[s] += o.b; if (App.overdue(o)) c.late++; });
    return c;
  };
  const stack = (c, byBudget) => {
    const tot = byBudget ? c.b : c.n;
    return '<div class="stack" role="img" aria-label="สัดส่วนสถานะ">' + ['done', 'doing', 'hold'].map(s => {
      const v = byBudget ? c.bs[s] : c[s];
      return v ? `<i style="width:${v * 100 / tot}%;background:${STATUS[s].c}" title="${STATUS[s].t}: ${fmt(v)}${byBudget ? ' บาท' : ' รายการ'}"></i>` : '';
    }).join('') + '</div>';
  };
  const legend = '<div class="legend">' + Object.entries(STATUS).map(([k, v]) => `<span><b style="background:${v.c}"></b>${v.t}</span>`).join('') + '</div>';
  const group = (list, keyFn, labelFn, sortFn) => {
    const m = {}; list.forEach(o => { const k = keyFn(o); (m[k] = m[k] || []).push(o); });
    return Object.entries(m).map(([k, v]) => ({ k, label: labelFn(k), c: tally(v) })).sort(sortFn);
  };
  const rows = gs => gs.map(g => `<div class="brow"><div class="n">${esc(g.label)}</div>${stack(g.c)}<div class="r"><b>${g.c.done}/${g.c.n}</b> (${pct(g.c.done, g.c.n)}%)<br>${fmt(g.c.b)} บ.</div></div>`).join('');

  function render() {
    const scope = App.statScope || '';
    const list = App.items.filter(o => !scope || o.ty === scope);
    const t = tally(list), now = App.today();
    const upd = Object.values(App.prog).map(p => p.updated_at).filter(Boolean).sort().pop();

    const byS = group(list, o => o.s, k => (SN[k] ? SN[k][0] + ' ยุทธศาสตร์ที่ ' + k + ' ' + SN[k][1] : 'ยุทธศาสตร์ ' + k), (a, b) => a.k - b.k);
    const byD = group(list, o => o.dg, k => k, (a, b) => b.c.n - a.c.n);

    const mon = Array.from({ length: 12 }, () => ({ done: 0, late: 0, wait: 0 }));
    let noDue = 0;
    list.forEach(o => {
      if (!o._due) { noDue++; return; }
      const i = JSMONTH.indexOf(o._due.getMonth()), y = o._due.getFullYear() + 543;
      if (i < 0 || y < App.year - 1 || y > App.year) { noDue++; return; }
      const s = App.status(o);
      if (s === 'done') mon[i].done++; else if (App.overdue(o)) mon[i].late++; else mon[i].wait++;
    });
    const mx = Math.max(1, ...mon.map(m => m.done + m.late + m.wait));
    const cols = mon.map((m, i) => {
      const n = m.done + m.late + m.wait, h = n / mx * 140;
      const seg = (v, col) => v ? `<i style="height:${v / n * 100}%;background:${col}"></i>` : '';
      return `<div class="col" title="${MF[i]}: แล้วเสร็จ ${m.done}, เกินกำหนด ${m.late}, ยังไม่ถึงกำหนด ${m.wait}"><div class="c">${n || ''}</div><div class="bar" style="height:${h}px">${seg(m.done, 'var(--s-done)')}${seg(m.late, 'var(--bad)')}${seg(m.wait, 'var(--s-doing)')}</div>${MN[i]}</div>`;
    }).join('');

    const late = list.filter(o => App.overdue(o)).sort((a, b) => a._due - b._due);
    const soon = list.filter(o => o._due && o._due >= now && o._due - now < 45 * 864e5 && !['done', 'hold'].includes(App.status(o))).sort((a, b) => a._due - b._due);
    const tbl = (l, empty) => l.length ? `<table class="tbl"><tr><th>รายการ</th><th>หน่วยงาน</th><th>กำหนด</th><th class="num">งบ (บาท)</th></tr>${l.slice(0, 10).map(o => `<tr><td>${esc(o.n)}</td><td>${esc(o.dg)}</td><td>${esc(o.st)}</td><td class="num">${fmt(o.b)}</td></tr>`).join('')}</table>${l.length > 10 ? `<p class="meta">และอีก ${l.length - 10} รายการ (ดาวน์โหลด CSV เพื่อดูทั้งหมด)</p>` : ''}` : `<p class="meta">${empty}</p>`;

    root.innerHTML = `<div class="wrap">
      <div class="page-h"><div><h1>สรุปผลการดำเนินงาน ${esc(yl)}</h1><p>${esc(App.cfg.ORG_NAME || '')} · ข้อมูล ณ วันที่ ${App.dateTh(now)}${upd ? ' · อัปเดตสถานะล่าสุด ' + App.dateTh(new Date(upd)) : ''}</p></div>
        <div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select id="scope" class="inp" style="width:auto" aria-label="ขอบเขตข้อมูล"><option value="">ทุกประเภท</option>${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === scope ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <button class="btn alt sm" id="csv">⬇ ดาวน์โหลด CSV</button><button class="btn sm" id="prt">🖨 พิมพ์ / บันทึก PDF</button></div></div>
      ${t.n ? `<div class="lead">ดำเนินการแล้ว <b>${t.done}</b> จาก ${t.n} รายการ (<b>${pct(t.done, t.n)}%</b>) คิดเป็นงบประมาณ ${fmt(t.bs.done)} จาก ${fmt(t.b)} บาท (${pct(t.bs.done, t.b)}%) · กำลังดำเนินการ ${t.doing} รายการ · <b style="color:var(--bad)">เกินกำหนด ${t.late} รายการ</b></div>` : '<div class="empty">ไม่มีรายการในขอบเขตที่เลือก</div>'}
      <div class="kpis">
        <div class="kpi"><div class="v">${fmt(t.n)}</div><div class="l">รายการทั้งหมด</div></div>
        <div class="kpi" style="--k:var(--gold)"><div class="v">${fmt(t.b)}</div><div class="l">งบประมาณรวม (บาท)</div></div>
        <div class="kpi"><div class="v">${pct(t.done, t.n)}%</div><div class="l">ดำเนินการแล้ว</div><div class="s">${t.done} รายการ · ${fmt(t.bs.done)} บาท</div></div>
        <div class="kpi" style="--k:var(--gold)"><div class="v">${t.doing}</div><div class="l">กำลังดำเนินการ</div></div>
        <div class="kpi" style="--k:var(--bad)"><div class="v">${t.late}</div><div class="l">เกินกำหนด</div><div class="s">ยังไม่แล้วเสร็จหลังเดือนที่กำหนด</div></div>
      </div>
      <section class="sec"><h2>ภาพรวมความคืบหน้า</h2>
        <div class="meta">ตามจำนวนรายการ</div>${stack(t)}<div class="meta" style="margin-top:10px">ตามงบประมาณ</div>${stack(t, true)}${legend}</section>
      <section class="sec"><h2>แยกตามยุทธศาสตร์</h2>${rows(byS)}${legend}</section>
      <section class="sec"><h2>แยกตามกอง / หน่วยงาน</h2>${rows(byD)}</section>
      <section class="sec"><h2>จำนวนรายการที่ครบกำหนดแล้วเสร็จในแต่ละเดือน</h2>
        <div class="cols">${cols}</div>
        <div class="legend"><span><b style="background:var(--s-done)"></b>แล้วเสร็จ</span><span><b style="background:var(--bad)"></b>เกินกำหนด</span><span><b style="background:var(--s-doing)"></b>ยังไม่ถึงกำหนด</span>${noDue ? `<span>ไม่ระบุกำหนด/นอกปีงบประมาณ ${noDue} รายการ</span>` : ''}</div></section>
      <div class="two"><section class="sec"><h2>⚠️ เกินกำหนด (${late.length})</h2>${tbl(late, 'ไม่มีรายการเกินกำหนด')}</section>
      <section class="sec"><h2>🗓️ ใกล้ถึงกำหนดใน 45 วัน (${soon.length})</h2>${tbl(soon, 'ไม่มีรายการที่ใกล้ถึงกำหนด')}</section></div>
    </div>`;
    $('#scope').onchange = e => { App.statScope = e.target.value; render(); };
    $('#prt').onclick = () => window.print();
    $('#csv').onclick = () => exportCSV(list);
  }

  function exportCSV(list) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const head = ['รหัส', 'รายการ', 'ประเภท', 'ยุทธศาสตร์', 'หน่วยงาน', 'งบประมาณ (บาท)', 'กำหนดแล้วเสร็จ', 'สถานะ', 'เกินกำหนด', 'วันที่ดำเนินการแล้วเสร็จ', 'หมายเหตุ'];
    const body = list.map(o => { const p = App.prog[o.id] || {}; return [o.id, o.n, TYPES[o.ty], o.s, o.dg, o.b, o.st, STATUS[App.status(o)].t, App.overdue(o) ? 'ใช่' : '', p.done_date || '', p.note || ''].map(q).join(','); });
    const blob = new Blob(['\ufeff' + [head.map(q).join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `สถิติแผนดำเนินงาน-${App.year}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }
  render();
};
