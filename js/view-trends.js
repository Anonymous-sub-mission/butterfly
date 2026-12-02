/* ============================================================
 * 页面：趋势图表
 * ============================================================ */
(function () {
  'use strict';
  const A = App, U = App.U, ic = App.icon;

  function usTimeline(visits) {
    const list = visits.filter((v) => { const t = v.texts || {}; return t.us_status || t.us_bed || t.us_ln || t.us_conc; }).reverse();
    if (!list.length) return '<div class="card empty sm"><p>还没有颈部彩超记录。在「检查记录」中新增检查时填写“颈部彩超”即可。</p></div>';
    return `<div class="timeline">${list.map((v) => {
      const t = v.texts;
      const good = t.us_status === Store.US_STATUS[0];
      return `<div class="tl-item ${t.us_status ? (good ? 'good' : 'warn') : ''}">
        <div class="tl-dot"></div>
        <div class="card tl-card">
          <div class="tl-head"><b>${U.dot(v.date)}</b>${t.us_status ? `<span class="chip ${good ? 'green' : 'amber'}">${U.esc(t.us_status)}</span>` : ''}<span class="muted sm">${U.esc(v.hospital || '')}</span></div>
          ${t.us_bed ? `<div class="text-row"><span>甲状腺区</span><p>${U.esc(t.us_bed)}</p></div>` : ''}
          ${t.us_ln ? `<div class="text-row"><span>颈部淋巴结</span><p>${U.esc(t.us_ln)}</p></div>` : ''}
          ${t.us_conc ? `<div class="text-row"><span>超声提示</span><p>${U.esc(t.us_conc)}</p></div>` : ''}
        </div></div>`;
    }).join('')}</div>`;
  }
  A.usTimeline = usTimeline;

  function notesList(visits, key, title) {
    const list = visits.filter((v) => v.texts && v.texts[key]).reverse();
    if (!list.length) return '';
    return `<div class="card"><div class="card-head"><h3>${title}</h3></div>${list.map((v) => `<div class="text-row"><span>${U.dot(v.date)}</span><p>${U.esc(v.texts[key])}</p></div>`).join('')}</div>`;
  }
  A.notesList = notesList;

  function doseSeries() {
    return A.doseList().filter((x) => U.num(x.dose) != null).map((x) => ({
      label: x.from, value: U.num(x.dose), level: 'neutral',
      tip: `<div class="tip-date">${x.from} 起</div><div class="tip-val">${U.esc(x.dose)} <small>${U.esc(A.D.settings.doseUnit)}</small></div>${x.tablets != null && x.tablets !== '' ? `<div class="tip-row">每日 ${A.fmtN(x.tablets)} 片</div>` : ''}${x.note ? `<div class="tip-row">${U.esc(x.note)}</div>` : ''}`,
    }));
  }
  A.doseSeries = doseSeries;

  A.views.trends = function (v) {
    const cat = A.ui.trendCat;
    const all = A.visitsAsc();
    const visits = A.filterRange(all);
    const tabs = A.cats.map((c) => ({ id: c.id, name: c.name })).concat([{ id: 'us', name: '彩超' }]);

    let body = '';
    const charts = [];
    if (!all.length) {
      body = `<div class="card empty">${ic.chart}<h3>还没有数据</h3><p>添加检查记录后，这里会自动生成每个指标的折线图 / 柱状图。</p><a class="btn primary" href="#/records">去添加检查</a></div>`;
    } else if (cat === 'us') {
      body = usTimeline(visits);
    } else {
      const inds = A.indsOf(cat);
      const withData = [], noData = [];
      inds.forEach((i) => {
        const s = A.seriesOf(i, visits);
        if (s.length) { withData.push(i); charts.push([i, s]); } else noData.push(i);
      });
      let doseCard = '';
      if (cat === 'thyroid') {
        const ds = doseSeries();
        if (ds.length) {
          doseCard = `<div class="card chart-card dose-card">
            <div class="cc-head"><div class="cc-title"><b>剂量</b><span>${U.esc(A.D.settings.medName)}</span></div></div>
            <div class="cc-latest"><span class="cc-val">${U.esc(ds[ds.length - 1].value)}</span><span class="cc-unit">${U.esc(A.D.settings.doseUnit)}</span></div>
            <div class="cc-meta"><span>共调整 ${ds.length} 次 · 最近 ${U.dot(ds[ds.length - 1].label)} 起</span></div>
            <div class="chart-box" data-dose></div>${A.eventLegend()}</div>`;
        }
      }
      body = withData.length
        ? `<div class="chart-grid">${charts.map(([i, s]) => A.chartCard(i, s)).join('')}${doseCard}</div>`
        : `<div class="card empty sm"><p>所选时间范围内，「${A.cat(cat).full}」还没有数据。</p></div>`;
      if (noData.length && withData.length) {
        body += `<p class="muted sm nodata">暂无数据：${noData.map((i) => U.esc(i.abbr)).join('、')}</p>`;
      }
      if (cat === 'bone') body += notesList(visits, 'bone_note', '骨密度结论');
      if (cat === 'heart') body += notesList(visits, 'heart_note', '心电图 / 心脏彩超结论');
    }

    v.innerHTML = `
      <div class="page-head">
        <div><h2>趋势图表</h2><p class="muted">鼠标移到图上（手机点按）可查看每次的具体数值。绿色区域为参考区间，蓝色为医生目标范围。</p></div>
      </div>
      <div class="toolbar">
        <div class="seg scroll" data-cat>${tabs.map((t) => `<button data-c="${t.id}" class="${t.id === cat ? 'on' : ''}">${t.name}</button>`).join('')}</div>
        <div class="toolbar-right">
          <div class="seg sm" data-type ${cat === 'us' ? 'hidden' : ''}>
            <button data-t="line" class="${A.ui.chartType === 'line' ? 'on' : ''}">折线</button>
            <button data-t="bar" class="${A.ui.chartType === 'bar' ? 'on' : ''}">柱状</button>
          </div>
          <select class="select sm" data-range>
            <option value="all">全部时间</option><option value="3y">近 3 年</option><option value="2y">近 2 年</option><option value="1y">近 1 年</option>
          </select>
        </div>
      </div>
      ${body}`;

    v.querySelector('[data-range]').value = A.ui.range;
    charts.forEach(([i, s]) => A.mountChart(v.querySelector(`[data-chart="${i.id}"]`), i, s));
    const db = v.querySelector('[data-dose]');
    if (db) Charts.render(db, { points: doseSeries(), type: 'line', unit: A.D.settings.doseUnit, dec: 1, height: 210, events: A.treatmentEvents() });

    v.querySelector('[data-cat]').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      A.ui.trendCat = b.dataset.c; A.saveUI(); A.render();
    });
    v.querySelector('[data-type]').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      A.ui.chartType = b.dataset.t; A.saveUI(); A.render();
    });
    v.querySelector('[data-range]').addEventListener('change', (e) => { A.ui.range = e.target.value; A.saveUI(); A.render(); });
    v.addEventListener('click', (e) => {
      const b = e.target.closest('[data-expand]');
      if (b) A.expandChart(b.dataset.expand, visits);
    });
    const seg = v.querySelector('[data-cat]'), on = seg.querySelector('.on');
    if (on) seg.scrollLeft = on.offsetLeft - seg.clientWidth / 2 + on.offsetWidth / 2;
  };
})();
